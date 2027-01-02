// Pure rules of the student card: homework review (derived flags, freshest verdicts, the card head, placement
// of the cards), the assign board (selection across topics, request body), the lessons segment (set editing,
// plan state) and «Об ученике» (how the facts read).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getMobileDictionary } from "../src/i18n/mobile";
import { getDictionary } from "../src/i18n/get-dictionary";
import { fixedOffsetZone } from "../src/domain/time-zone";

import type {
  AssignBoardTopic,
  HomeworkNumberStatus,
  LessonBoardItem,
  SolutionVerdict,
  TeacherHomeworkAssignment,
  TeacherHomeworkCheck,
  TeacherStudentLesson,
} from "../src/api/types";
import {
  assignRows,
  topicRoom,
  unsolvedRowIndex,
  buildIssueRequest,
  canAssign,
  issuedDeadline,
  liveSelection,
  openingTopicId,
  pickTopic,
  selectedByTopic,
  toggleSelection,
  unfinishedHomeworkNumbers,
  unmarkedLessonNumbers,
  unsolvedCount,
  withConditions,
  EMPTY_ASSIGN_FORM,
  isAssignForm,
  isAssignFormEmpty,
  liveDeadline,
} from "../src/screens/teacher/card/assign-logic";
import * as store from "../src/screens/teacher/card/kept-reports";
import {
  bankPickerTopics,
  buildLessonRows,
  lessonCardTexts,
  otherTeacherLessonAt,
  isOtherTeachersLesson,
  lessonSetInOrder,
  lessonsForSummary,
  lessonGroup,
  lessonPlanState,
  planRequestDeviceAnchor,
  syncPendingSince,
  lessonSetIds,
  markLessonPending,
  patchLessonItems,
  planSettled,
  setWithNumbers,
  setWithoutNumber,
  showsItemResult,
} from "../src/screens/teacher/card/lessons-logic";
import {
  applyStatuses,
  attachedPhotos,
  buildReviewRows,
  countVerdicts,
  doubtCandidates,
  doubtKey,
  doubtsAnswered,
  freshestVerdicts,
  hasDiagnostics,
  homeworkWaits,
  waitsWhole,
  injectionResults,
  isCorrection,
  isDoubtOpen,
  isAssignmentCompleted,
  latestDoneCheck,
  checkedNumbers,
  contestedMarks,
  galleryPhotos,
  orderedGallery,
  sentEarlierCount,
  waitingHomework,
  missingWord,
  nextCardVisit,
  NOTHING_SEEN,
  nextToMark,
  numberPhotos,
  numberWord,
  orderRange,
  portionWith,
  renumberWords,
  renumberedByCancel,
  numbersGroups,
  rowNumberIds,
  patchHomeworkStatuses,
  markSeenOf,
  photoGalleryGroups,
  photosWait,
  sameMark,
  rememberHomeworks,
  reviewAssignmentGroup,
  reviewOrder,
  reviewRowIndex,
  unfoundNumbers,
  unmarkedCount,
  checkMoments,
  lostHere,
  lostMarkKey,
  lostMarkOf,
} from "../src/screens/teacher/card/review-logic";
import { issuedText, noPhotosText, reviewSummary } from "../src/screens/teacher/card/review-summary";
import { handWaiting, peekWaiting, takeWaiting, waitingPlace } from "../src/screens/teacher/card/waiting-homework";
import { keepFirstSeenGroup, rememberGroups } from "../src/domain/stable-list";
import { joinFacts, keepTail, unbrokenFacts } from "../src/screens/teacher/facts-line";
import {
  aiNoteValue,
  daysAgoText,
  overviewHomeworkChip,
  overviewLessonResult,
  markedCounts,
  offsetToShow,
  overviewMistakes,
  speedOptions,
  weekBarHeights,
  profileFieldState,
} from "../src/screens/teacher/card/about-logic";

// ───────────────────────────── builders ─────────────────────────────

function check(id: string, status: TeacherHomeworkCheck["status"], verdicts: Record<string, SolutionVerdict> = {}): TeacherHomeworkCheck {
  return {
    id,
    status,
    error: null,
    createdAt: "2026-11-10T09:00:00.000Z",
    checkedAt: status === "DONE" ? "2026-11-10T09:00:08.000Z" : null,
    photos: [],
    results: Object.entries(verdicts).map(([number, verdict]) => ({
      number,
      verdict,
      recognizedAnswer: null,
      comment: null,
      copySuspected: false,
      copyReason: null,
      injectionSuspected: false,
      injectionNote: null,
    })),
  };
}

function assignment(
  id: string,
  statuses: Record<string, HomeworkNumberStatus | null>,
  extra: Partial<TeacherHomeworkAssignment> = {},
): TeacherHomeworkAssignment {
  const base: TeacherHomeworkAssignment = {
    id,
    title: null,
    orderInTopic: 1,
    topicId: "top",
    mainTopicTitle: "Topic",
    topicTitle: "Topic",
    deadlineAt: null,
    createdAt: "2026-11-01T09:00:00.000Z",
    numbers: Object.keys(statuses).map((number) => ({
      homeworkNumberId: `n${number}`,
      number,
      topicId: "top",
      topicTitle: "Topic",
      conditionLatex: null,
      answerLatex: null,
      status: null,
      note: "",
    })),
    photos: [],
    photoGallery: { pending: [], newestAt: null, reviewedAt: null, checked: [], total: 0 },
    canCancel: true,
    issuedByName: null,
    issuedByViewer: false,
    aiEdit: null,
    checks: [],
    latestCheck: null,
    handedIn: false,
    greenCount: 0,
    yellowCount: 0,
    redCount: 0,
    markedCount: 0,
    totalNumbers: Object.keys(statuses).length,
    progressPercent: 0,
    solvedCount: 0,
    solvedPercent: 0,
    ...extra,
  };
  const byId: Record<string, HomeworkNumberStatus | null> = {};
  for (const [number, status] of Object.entries(statuses)) byId[`n${number}`] = status;
  return applyStatuses(base, byId);
}

function gallery({ pending = [], reviewedAt = null, checked = {} }: { pending?: string[]; reviewedAt?: string | null; checked?: Record<string, string[]> }): TeacherHomeworkAssignment["photoGallery"] {
  const photo = (fileId: string) => ({ fileId, originalName: `${fileId}.jpg` });
  const batches = Object.entries(checked).map(([checkId, ids]) => ({ checkId, sentAt: "2026-11-10T09:00:00.000Z", status: "DONE" as const, photos: ids.map(photo) }));
  return {
    pending: pending.map(photo),
    newestAt: pending.length > 0 ? "2026-11-15T09:00:00.000Z" : null,
    reviewedAt,
    checked: batches,
    total: pending.length + batches.reduce((sum, batch) => sum + batch.photos.length, 0),
  };
}

// ───────────────────────────── review ─────────────────────────────

describe("review: derived flags of a homework", () => {
  it("is completed only when it has numbers and all of them are green or yellow", () => {
    assert.equal(isAssignmentCompleted(assignment("a", { "1": "GREEN", "2": "YELLOW" })), true);
    assert.equal(isAssignmentCompleted(assignment("a", { "1": "GREEN", "2": "RED" })), false);
    assert.equal(isAssignmentCompleted(assignment("a", {})), false);
  });

  it("counts unmarked numbers and recomputes the counters when colours change", () => {
    const hw = assignment("a", { "1": "GREEN", "2": "RED", "3": null, "4": "YELLOW" });
    assert.equal(unmarkedCount(hw), 1);
    assert.deepEqual(
      { g: hw.greenCount, y: hw.yellowCount, r: hw.redCount, marked: hw.markedCount, solved: hw.solvedCount, sp: hw.solvedPercent, pp: hw.progressPercent },
      { g: 1, y: 1, r: 1, marked: 3, solved: 2, sp: 50, pp: 75 },
    );
    assert.equal(applyStatuses(hw, { other: "GREEN" }), hw, "an unrelated number leaves the object untouched");
  });

  it("takes the newest finished check, not the newest check", () => {
    const checks = [check("c3", "FAILED"), check("c2", "DONE", { "1": "CORRECT" }), check("c1", "DONE")];
    assert.equal(latestDoneCheck(checks)?.id, "c2");
    assert.equal(latestDoneCheck([check("c", "CHECKING")]), null);
  });

  it("takes each number's verdict from the freshest check that judged it (photos come in batches)", () => {
    const checks = [check("c3", "DONE", { "2": "INCORRECT" }), check("c2", "CHECKING"), check("c1", "DONE", { "1": "CORRECT", "2": "CORRECT" })];
    const verdicts = freshestVerdicts(checks);
    assert.equal(verdicts.get("1")?.verdict, "CORRECT", "the first batch keeps its verdict");
    assert.equal(verdicts.get("2")?.verdict, "INCORRECT", "the newer check wins");
    assert.equal(freshestVerdicts([check("x", "FAILED", { "1": "CORRECT" })]).size, 0);
  });

  it("puts every unsolved number into a row once there is a photo to mark by, in the order of the homework", () => {
    const statuses = { "1": "RED", "2": null, "3": "GREEN", "4": null, "5": "YELLOW" } as const;
    const sent = assignment("a", statuses, { photoGallery: gallery({ pending: ["p1"] }) });
    assert.deepEqual(rowNumberIds(sent), ["n1", "n2", "n4"]);
    // Nothing was sent: there is nothing to mark by, every number is a tile.
    assert.deepEqual(rowNumberIds(assignment("a", statuses)), []);
    // A doubt of the AI and a question of the student stand as rows with no photo left, too; a solved number is settled.
    const asked = assignment("a", statuses, { checks: [check("c", "DONE", { "4": "UNCERTAIN" })] });
    asked.numbers[0].note = "что решать?";
    asked.numbers[2].note = "спасибо";
    assert.deepEqual(rowNumberIds(asked), ["n1", "n4"]);
    assert.deepEqual(rowNumberIds(asked, new Set(["n5"])), ["n1", "n4", "n5"]);
  });

  const edit = (extra: Partial<NonNullable<TeacherHomeworkAssignment["aiEdit"]>> = {}) =>
    ({ status: "done" as const, requestedAt: "2026-11-12T09:00:00.000Z", instruction: "добавь 118", error: null, summary: null, removed: 0, added: 1, canRetry: false, ...extra });
  const OVER = { deadlineAt: "2026-11-11T17:00:00.000Z" };
  const LATER = Date.parse("2026-11-13T09:00:00.000Z");

  it("names the numbers no check has found, and only after a check has ended", () => {
    const hw = (checks: TeacherHomeworkCheck[]) => assignment("a", { "1": "RED", "2": null, "3": "GREEN", "4": null }, { checks, ...OVER });
    const unfound = (entry: TeacherHomeworkAssignment) => unfoundNumbers(entry, checkedNumbers(undefined, entry), LATER);
    assert.deepEqual(unfound(hw([check("c", "CHECKING")])), { notSent: [], notOnPhoto: [], ofCheck: [] });
    assert.deepEqual(unfound(hw([check("new", "DONE", { "2": "UNCERTAIN" }), check("old", "DONE", { "1": "INCORRECT" })])), { notSent: [], notOnPhoto: ["4"], ofCheck: ["4"] });
  });

  // Игорь added № 118 to a homework that had been checked, and read «118 на фото не нашли» at once; a round later it said nothing at all and was
  // counted «без отметки · 1 номер».
  it("a number added after the check was in no photo of it: «ещё не сдано», before the deadline and after", () => {
    const checks = [check("c", "DONE", { "1": "INCORRECT" })];
    const before = assignment("a", { "1": "RED", "2": null }, { checks });
    const kept = checkedNumbers(undefined, before);
    assert.deepEqual(kept, { checkId: "c", numbers: ["1", "2"] });
    const after = assignment("a", { "1": "RED", "2": null, "118": null }, { checks, aiEdit: edit() });
    assert.equal(checkedNumbers(kept!, after), kept, "what was known when the check ended stays");
    assert.deepEqual(unfoundNumbers(after, kept, LATER), { notSent: ["2", "118"], notOnPhoto: [], ofCheck: [] });
    assert.deepEqual(unfoundNumbers({ ...after, ...OVER }, kept, LATER), { notSent: ["118"], notOnPhoto: ["2"], ofCheck: ["2"] });
    // Seen for the first time after the edit: its line names what was added — the removed one is not in the homework any more.
    const named = { ...after, ...OVER, aiEdit: edit({ summary: "Убран № 162006, добавлен № 118", removed: 1 }) };
    assert.deepEqual(unfoundNumbers(named, checkedNumbers(undefined, named), LATER), { notSent: ["118"], notOnPhoto: ["2"], ofCheck: ["2"] });
    // Without it which of them is new is not known: nobody is told that the AI has looked for it in vain.
    assert.deepEqual(unfoundNumbers({ ...after, ...OVER }, checkedNumbers(undefined, after), LATER).notOnPhoto, []);
    // The next check may have found it: it is asked about all of them.
    const next = { ...after, ...OVER, checks: [{ ...check("d", "DONE", { "1": "CORRECT" }), createdAt: "2026-11-13T09:00:00.000Z" }, ...checks] };
    assert.deepEqual(unfoundNumbers(next, checkedNumbers(kept!, next), LATER).notOnPhoto, ["2", "118"]);
  });

  it("the numbers that are not handed in yet are no rows, unless something of them waits", () => {
    const hw = assignment("a", { "1": "RED", "2": null, "3": "GREEN", "4": "RED" }, { checks: [check("c", "DONE", { "1": "INCORRECT" })], photoGallery: gallery({ checked: { c: ["f1"] } }) });
    const { notSent } = unfoundNumbers(hw, checkedNumbers(undefined, hw), LATER);
    assert.deepEqual(notSent, ["2", "4"]);
    // A red one of an older work is a row (Анна: «сдал или решил неверно?» of a red tile under «Ещё не сдано»).
    assert.deepEqual(rowNumberIds(hw, undefined, notSent), ["n1", "n4"]);
    assert.deepEqual(rowNumberIds({ ...hw, numbers: hw.numbers.map((number) => (number.number === "4" ? { ...number, status: null } : number)) }, undefined, notSent), ["n1"]);
    hw.numbers[1].note = "как это решать?";
    assert.deepEqual(rowNumberIds(hw, undefined, notSent), ["n1", "n2", "n4"]);
    // … after the others, wherever it stands in the homework: of a long one the first rows alone are shown.
    assert.deepEqual(rowNumberIds({ ...hw, numbers: [...hw.numbers].reverse() }, undefined, notSent), ["n2", "n1", "n4"]);
    // A row that was on the screen stays one until he leaves.
    const open = (sent: readonly string[]) => [{ assignment: hw, doubts: new Set<string>(), notSent: sent, touched: false }];
    const first = rememberHomeworks(NOTHING_SEEN, open([]));
    assert.equal(rememberHomeworks(first, open(notSent)), first);
  });

  // Игорь, round 9: «Ещё не сдано · 28» on the page, «Не отмечено · 30» one press on, the number that waits for him among them.
  it("«Все номера» calls the numbers that are not handed in yet what the page calls them", () => {
    const entry = (id: string, status: HomeworkNumberStatus | null, notSent = false) => ({ id, number: id, status, notSent });
    const groups = (numbers: ReturnType<typeof entry>[]) => numbersGroups(numbers).map(({ key, numbers: shown }) => [key, shown.map(({ id }) => id)]);
    assert.deepEqual(groups([entry("1", "GREEN"), entry("2", null, true), entry("3", null), entry("4", "RED", true), entry("5", null, true)]), [
      ["RED", ["4"]],
      ["none", ["3"]],
      ["notSent", ["2", "5"]],
      ["GREEN", ["1"]],
    ]);
    assert.deepEqual(groups([entry("2", null, true)]), [["notSent", ["2"]]]);
    assert.deepEqual(groups([entry("3", null)]), [["none", ["3"]]]);
  });

  it("goes on to the next number without a mark or with an open doubt, round the end; nowhere without photos", () => {
    const photos = { photoGallery: gallery({ pending: ["p1"] }) };
    const hw = assignment("a", { "1": null, "2": "GREEN", "3": "RED", "4": null }, photos);
    assert.equal(nextToMark(hw, "n1")?.number, "4");
    assert.equal(nextToMark(hw, "n1", new Set(["n3"]))?.number, "3");
    assert.equal(nextToMark(hw, "n4")?.number, "1");
    assert.equal(nextToMark(assignment("a", { "1": null, "2": "GREEN" }, photos), "n1"), null, "the last one leads nowhere");
    assert.equal(nextToMark(assignment("a", { "1": null, "2": null }), "n1"), null);
  });

  // Глеб had sent one page of three two days before the deadline (round 8).
  it("a number that may still be sent is «ещё не сдано», and nothing leads to it", () => {
    const now = Date.parse("2026-11-12T09:00:00.000Z");
    const hw = (extra: Partial<TeacherHomeworkAssignment> = {}) =>
      assignment("a", { "118": "GREEN", "121": null, "127": "RED" }, { deadlineAt: "2026-11-14T17:00:00.000Z", checks: [check("c", "DONE", { "118": "CORRECT" })], photoGallery: gallery({ checked: { c: ["f1"] } }), ...extra });
    const unfound = (extra: Partial<TeacherHomeworkAssignment> = {}) => unfoundNumbers(hw(extra), checkedNumbers(undefined, hw(extra)), now);
    const missing = ["121", "127"];
    assert.deepEqual(unfound(), { notSent: missing, notOnPhoto: [], ofCheck: [] });
    assert.deepEqual(unfound({ deadlineAt: null }).notSent, missing);
    // The deadline is over, or a newer photo may hold them.
    const over = { deadlineAt: "2026-11-12T08:00:00.000Z" };
    const newer = { photoGallery: gallery({ pending: ["f2"], checked: { c: ["f1"] } }) };
    assert.deepEqual(unfound(over), { notSent: [], notOnPhoto: missing, ofCheck: missing });
    assert.deepEqual(unfound(newer), { notSent: [], notOnPhoto: [], ofCheck: [] });
    assert.deepEqual(unfound({ ...over, ...newer }), { notSent: [], notOnPhoto: [], ofCheck: missing }, "the row of the check that has ended keeps its word");

    const [, open, red] = hw().numbers;
    const word = (number: typeof red | undefined, of: ReturnType<typeof unfound>, marked: readonly string[] = []) => missingWord(number!, of, new Set(marked));
    assert.equal(word(open, unfound()), "notSentYet");
    assert.equal(word(red, unfound()), "notSentYet");
    assert.equal(word(open, unfound(over)), "notOnPhoto");
    assert.equal(word(red, unfound(), ["n127"]), null, "marked just now: his word");

    assert.equal(nextToMark(hw(), "n118", undefined, { notSent: missing }), null);
    assert.equal(nextToMark(hw(), "n118", undefined, { notSent: missing, unseen: true }), null);
    assert.equal(nextToMark(hw(), "n118", new Set(["n127"]), { notSent: missing })?.number, "127", "a doubt of the AI is open there");
    assert.equal(nextToMark(hw(), "n118")?.number, "121");
  });

  it("the chip counts what waits for a mark, not what has not been sent", () => {
    const now = Date.parse("2026-11-10T12:00:00.000Z");
    const zone = fixedOffsetZone(180);
    const aside = (deadlineAt: string, notSent: readonly string[], statuses: Record<string, HomeworkNumberStatus | null> = { "118": "GREEN", "121": null, "127": null }) =>
      reviewSummary(assignment("a", statuses, { deadlineAt, checks: [check("c", "DONE", { "118": "CORRECT" })], photoGallery: gallery({ checked: { c: ["f1"] } }) }), now, "ru", getDictionary("ru"), getMobileDictionary("ru"), zone, { notSent }).aside;
    const ahead = "2026-11-14T17:00:00.000Z";
    assert.deepEqual(aside(ahead, ["121", "127"]), { kind: "photos", text: "фото сегодня, 12:00" });
    // The deadline is over: they were looked for in vain, and only he can say what of them.
    assert.deepEqual(aside("2026-11-10T08:00:00.000Z", []), { kind: "unmarked", text: "без отметки · 2 номера" });
    assert.deepEqual(aside(ahead, []), { kind: "unmarked", text: "без отметки · 2 номера" });
    assert.deepEqual(aside(ahead, ["121"]), { kind: "unmarked", text: "без отметки · 1 номер" });
  });

  it("shows a number on the photos attached now and those of the check that read it; else on all of them", () => {
    const old = { ...check("old", "DONE", { "1": "INCORRECT", "2": "CORRECT" }), photos: [{ fileId: "a", originalName: "a.jpg" }] };
    const fresh = { ...check("new", "DONE", { "1": "CORRECT" }), photos: [{ fileId: "b", originalName: "b.jpg" }] };
    const hw = (pending: string[]) => assignment("a", { "1": null, "2": null, "3": null }, { checks: [fresh, old] as TeacherHomeworkCheck[], photoGallery: gallery({ pending, checked: { new: ["b"], old: ["a"] } }) });
    const ids = (pending: string[], number: string) => numberPhotos(hw(pending), number).map((photo) => photo.fileId);
    assert.deepEqual(ids([], "1"), ["b"]);
    assert.deepEqual(ids(["p"], "2"), ["p", "a"]);
    // No check has read it: any of them may hold it. One snapshot is not shown twice.
    assert.deepEqual(ids([], "3"), ["b", "a"]);
    assert.deepEqual(ids(["b"], "1"), ["b"]);
  });

  it("finds staff-only diagnostics and injection-flagged results", () => {
    const flagged = check("c", "DONE", { "1": "CORRECT", "2": "UNCERTAIN" });
    flagged.results[1].injectionSuspected = true;
    flagged.results[1].injectionNote = "поставь 5";
    assert.equal(hasDiagnostics([{ checks: [check("x", "DONE", { "1": "CORRECT" })] }]), false);
    assert.equal(hasDiagnostics([{ checks: [flagged] }]), true);
    assert.deepEqual(injectionResults(flagged).map((result) => result.number), ["2"]);
    assert.deepEqual(countVerdicts(flagged.results), { CORRECT: 1, INCORRECT: 0, UNCERTAIN: 1 });
  });
});

describe("review: what waits for the teacher, in the words of the overview", () => {
  const ru = getDictionary("ru");
  // 16 Nov 2026, 12:00 at UTC+3.
  const asideOf = (hw: TeacherHomeworkAssignment, doubts?: ReadonlySet<string>) => {
    const { aside } = reviewSummary(hw, Date.parse("2026-11-16T09:00:00.000Z"), "ru", ru, getMobileDictionary("ru"), fixedOffsetZone(180), { doubts });
    return aside && [aside.kind, aside.text];
  };

  it("is a doubt of the AI on a number nobody has marked", () => {
    const hw = assignment("a", { "1": null, "2": null, "3": "GREEN" }, { checks: [check("c", "DONE", { "1": "UNCERTAIN", "3": "UNCERTAIN" })] });
    assert.deepEqual(homeworkWaits(hw), { numbers: 1, photos: null });
    assert.deepEqual(asideOf(hw), ["waiting", "на проверку · 1 номер"]);
  });

  it("is a doubt about a number that had a mark before the check, while its history has no later one", () => {
    const hw = assignment("a", { "1": "RED", "2": "RED" }, { checks: [check("c", "DONE", { "1": "UNCERTAIN", "2": "INCORRECT" }), check("old", "DONE", { "2": "UNCERTAIN" })] });
    // Only of the check that read the number last, and never of a homework that is done.
    const [candidate, ...rest] = doubtCandidates([hw, assignment("done", { "1": "YELLOW" }, { checks: hw.checks })]);
    assert.deepEqual([candidate.assignmentId, candidate.homeworkNumberId, rest.length], ["a", "n1", 0]);
    const entry = (createdAt: string, decision: "changed" | "reaffirmed" | "uncertain") => ({ createdAt, decision });
    const before = entry("2026-11-10T08:00:00.000Z", "changed");
    assert.equal(isDoubtOpen(candidate.checkedAt, []), true);
    assert.equal(isDoubtOpen(candidate.checkedAt, [entry("2026-11-10T09:00:09.000Z", "uncertain"), before]), true, "the check itself has written its doubt down");
    assert.equal(isDoubtOpen(candidate.checkedAt, [entry("2026-11-10T10:00:00.000Z", "reaffirmed"), before]), false, "the same mark once more is an answer");

    assert.deepEqual(homeworkWaits(hw, new Set(["n1"])), { numbers: 1, photos: null });
    assert.deepEqual(asideOf(hw, new Set(["n1"])), ["waiting", "на проверку · 1 номер"]);
  });

  // № 112005 was doubted on Friday, the check of today read another page: the bell said «на проверку — 1», the card nothing (Игорь, round 9).
  it("a doubt outlives the check of the next page, until something newer is said of the same number", () => {
    const old = { ...check("old", "DONE", { "1": "UNCERTAIN" }), createdAt: "2026-11-09T09:00:00.000Z", checkedAt: "2026-11-09T09:00:08.000Z" };
    const hw = assignment("a", { "1": "RED", "2": "GREEN", "3": null }, { checks: [check("new", "DONE", { "2": "CORRECT" }), old] });
    assert.deepEqual(doubtCandidates([hw]), [{ assignmentId: "a", homeworkNumberId: "n1", checkId: "old", checkedAt: old.checkedAt }]);
    // His mark answers the check that had doubted, not the last one.
    assert.deepEqual(doubtsAnswered([hw], "n1"), [doubtKey({ checkId: "old", homeworkNumberId: "n1" })]);
    assert.deepEqual(doubtsAnswered([hw], "n3"), []);
    const judged = { ...hw, checks: [check("new", "DONE", { "1": "INCORRECT", "2": "CORRECT" }), old] };
    assert.deepEqual(doubtCandidates([judged]), []);
  });

  it("is not a red number: the student is at work on it", () => {
    const hw = assignment("a", { "1": "RED", "2": "RED" }, { checks: [check("c", "DONE", { "1": "INCORRECT", "2": "UNCERTAIN" })] });
    assert.deepEqual(homeworkWaits(hw), { numbers: 0, photos: null });
    assert.deepEqual(asideOf(hw), ["photos", "фото нет"]);
  });

  it("is photos nobody has looked at; one mark does not make the other numbers done", () => {
    const sent = (statuses: Parameters<typeof assignment>[1], reviewedAt: string | null) => assignment("a", statuses, { photoGallery: gallery({ pending: ["f1"], reviewedAt }) });
    assert.deepEqual(asideOf(sent({ "1": null, "2": null }, null)), ["waiting", "ИИ не проверил · фото вчера"]);
    assert.deepEqual(asideOf(sent({ "1": "GREEN", "2": null }, "2026-11-15T10:00:00.000Z")), ["unmarked", "без отметки · 1 номер"]);
    // He has begun on these photos and not finished: the chip is yellow. Of a homework the AI alone went through it stays grey.
    const begun = (hw: TeacherHomeworkAssignment) => reviewSummary(hw, Date.parse("2026-11-16T09:00:00.000Z"), "ru", ru, getMobileDictionary("ru"), fixedOffsetZone(180)).aside?.begun;
    assert.equal(begun(sent({ "1": "GREEN", "2": null }, "2026-11-15T10:00:00.000Z")), true);
    assert.equal(begun(assignment("a", { "1": "GREEN", "2": null }, { photoGallery: gallery({ checked: { c: ["f1"] } }) })), undefined);
    assert.equal(asideOf(sent({ "1": "GREEN", "2": "YELLOW" }, "2026-11-15T10:00:00.000Z")), null, "done: nothing to say");
  });

  it("else says when the last photos came, or that there are none", () => {
    const red = (at: string) => assignment("a", { "1": "RED" }, { photoGallery: { ...gallery({ checked: { c: ["f1"] } }), checked: [{ checkId: "c", sentAt: at, status: "DONE", photos: [{ fileId: "f1", originalName: "1.jpg" }] }] } });
    assert.deepEqual(asideOf(red("2026-11-16T06:39:00.000Z")), ["photos", "фото сегодня, 09:39"]);
    assert.deepEqual(asideOf(red("2026-11-15T13:39:00.000Z")), ["photos", "фото вчера, 16:39"]);
    assert.deepEqual(asideOf(red("2026-11-10T13:39:00.000Z")), ["photos", "фото 10 нояб., 16:39"]);
    // An unmarked number of a homework nothing was sent for is no news.
    assert.deepEqual(asideOf(assignment("a", { "1": "RED", "2": null })), ["photos", "фото нет"]);
  });

  it("names the student's questions under numbers that are still to be solved, and under solved ones until they are read", () => {
    const questionOf = (notes: Record<string, string>, statuses: Parameters<typeof assignment>[1], view: { marked?: ReadonlySet<string>; read?: Record<string, string>; now?: number } = {}) => {
      const hw = assignment("a", statuses);
      for (const number of hw.numbers) number.note = notes[number.number] ?? "";
      const { now = Date.parse(hw.createdAt), ...seen } = view;
      return reviewSummary(hw, now, "ru", ru, getMobileDictionary("ru"), fixedOffsetZone(180), seen).question;
    };
    const unsolved = { "1": null, "2": "RED", "3": null, "4": null, "5": null } as const;
    assert.equal(questionOf({ "1": "  " }, unsolved), null);
    assert.deepEqual(questionOf({ "2": "что решать?" }, unsolved), { text: "Вопрос к № 2", numberId: "n2" });
    assert.equal(questionOf({ "1": "а", "2": "б" }, unsolved)?.text, "Вопросы: № 1, 2");
    assert.equal(questionOf({ "1": "а", "2": "б", "3": "в", "4": "г", "5": "д" }, unsolved)?.text, "Вопросы: № 1, 2, 3 и ещё 2");
    // The AI has made it green the moment it was handed in: nobody has seen the question yet.
    const asked = { "1": "куда девать ОДЗ?" };
    assert.deepEqual(questionOf(asked, { "1": "YELLOW" }), { text: "Вопрос к № 1", numberId: "n1" });
    assert.equal(questionOf(asked, { "1": "YELLOW" }, { read: { n1: "куда девать ОДЗ?" } }), null);
    // Written anew it is unread again.
    assert.equal(questionOf(asked, { "1": "YELLOW" }, { read: { n1: "куда девать?" } })?.text, "Вопрос к № 1");
    // An unsolved number is asked about also after the question was read.
    assert.equal(questionOf(asked, { "1": "RED" }, { read: { n1: "куда девать ОДЗ?" } })?.text, "Вопрос к № 1");
    // Marked a moment ago: the line stays, or the buttons under it leave the finger.
    assert.equal(questionOf(asked, { "1": "YELLOW" }, { marked: new Set(["n1"]), read: { n1: "куда девать ОДЗ?" } })?.text, "Вопрос к № 1");
    // A solved number of a homework of last month is history.
    const later = Date.parse(assignment("a", unsolved).createdAt) + 31 * 24 * 60 * 60_000;
    assert.equal(questionOf(asked, { "1": "GREEN" }, { now: later }), null);
    assert.equal(questionOf(asked, { "1": "RED" }, { now: later })?.text, "Вопрос к № 1");
  });
});

describe("review: whose word stands beside a number", () => {
  it("the AI's while its verdict is all there is, the teacher's once he has decided otherwise", () => {
    assert.equal(numberWord(null, "UNCERTAIN"), "ai");
    assert.equal(numberWord("RED", "INCORRECT"), "ai");
    assert.equal(numberWord("GREEN", "CORRECT"), "ai");
    assert.equal(numberWord("YELLOW", "INCORRECT"), "teacher");
    assert.equal(numberWord("RED", "UNCERTAIN"), "teacher");
    assert.equal(numberWord("RED", null), "teacher", "marked by hand, no check at all");
    assert.equal(numberWord(null, null), null);
  });
});

describe("review: status writes", () => {
  it("patches every homework that contains the number", () => {
    const data = { assignmentsEnabled: true, notesEnabled: true, aiEditAvailable: true, aiConsent: true, assignments: [assignment("a", { "1": null }), assignment("b", { "1": null, "2": null }), assignment("c", { "7": null })] };
    const next = patchHomeworkStatuses(data, [{ homeworkNumberId: "n1", status: "GREEN" }]);
    assert.equal(next.assignments[0].solvedCount, 1);
    assert.equal(next.assignments[1].solvedPercent, 50);
    assert.equal(next.assignments[2], data.assignments[2]);
    assert.equal(patchHomeworkStatuses(data, []), data);
    assert.equal(patchHomeworkStatuses(data, [{ homeworkNumberId: "nope", status: "RED" }]), data);
  });
});

describe("review: placement of the cards", () => {
  const active = assignment("active", { "1": null });
  const done = assignment("done", { "1": "GREEN" });

  const key = (entry: TeacherHomeworkAssignment) => entry.id;
  /** The order of a first look: nothing remembered, the server's order and the natural groups. */
  const natural = (assignments: TeacherHomeworkAssignment[]) => reviewOrder(keepFirstSeenGroup(assignments, new Map(), key, reviewAssignmentGroup));

  it("keeps the server order and folds completed homework under the disclosure", () => {
    const completed = natural([active, done]);
    assert.deepEqual(completed, { active: ["active"], done: ["done"] });
    const rows = buildReviewRows([active, done], completed, false);
    assert.deepEqual(rows.map((row) => row.key), ["active", "completed-toggle"]);
    assert.equal(reviewRowIndex(rows, "done"), -1);
    const open = buildReviewRows([active, done], completed, true);
    assert.deepEqual(open.map((row) => row.key), ["active", "completed-toggle", "done"]);
    assert.equal(reviewRowIndex(open, "done"), 2);
    const toggle = open[1];
    assert.ok(toggle.kind === "completedToggle" && toggle.count === 1 && toggle.open);
  });

  // After a year the fold held the oldest homework first, and last week's was the thirty-second (round 9).
  it("what is done goes back from the newest day, in portions; a link finds its homework under the first thirty", () => {
    const day = (id: string, deadlineAt: string | null, createdAt = "2026-01-10T09:00:00.000Z") => assignment(id, { "1": "GREEN" }, { deadlineAt, createdAt });
    const order = natural([day("june", "2026-06-02T17:00:00.000Z"), day("december", "2026-12-14T17:00:00.000Z"), active, day("october", null, "2026-10-13T09:00:00.000Z")]);
    assert.deepEqual(order, { active: ["active"], done: ["december", "october", "june"] });

    const many = Array.from({ length: 45 }, (_, index) => day(`d${index}`, new Date(Date.parse("2026-12-14T17:00:00.000Z") - index * 86_400_000).toISOString()));
    const all = natural(many);
    const rows = buildReviewRows(many, all, true);
    assert.equal(rows.length, 32, "the fold, thirty homeworks and the way to more");
    assert.deepEqual(rows.at(-1), { kind: "completedMore", key: "completed-more", next: 60 });
    assert.equal(buildReviewRows(many, all, true, 60).at(-1)?.kind, "assignment");
    assert.equal(buildReviewRows(many, all, false).length, 1);
    assert.equal(portionWith(all.done, 30, ["d40", null, "elsewhere"]), 41);
    assert.equal(portionWith(all.done, 30, ["d3"]), 30);
  });

  it("a cancelled homework takes one off the later ones of its topic that have no name of their own", () => {
    const of = (id: string, orderInTopic: number, extra: Partial<TeacherHomeworkAssignment> = {}) => assignment(id, { "1": null }, { orderInTopic, ...extra });
    const all = [of("1", 1), of("3", 3), of("2", 2), of("4", 4, { title: "К зачёту" }), of("5", 5), of("x", 9, { topicId: "other" })];
    assert.deepEqual(renumberedByCancel(all, all[0]), [2, 3, 5]);
    assert.deepEqual(renumberedByCancel(all, all[4]), []);
    // 102 · 1.10: «ДЗ 2» that becomes the first one has no number any more; «ДЗ 1» is the name of nothing.
    assert.deepEqual([[], [3], [3, 4], [2], [2, 3, 5]].map(renumberWords), [null, "renumberOne", "renumberMany", "renumberFirst", "renumberFromFirst"]);
    assert.deepEqual([orderRange([3]), orderRange([3, 4]), orderRange([3, 4, 5]), orderRange([2, 3, 5])], ["3", "3, 4", "3–5", "2, 3, 5"]);
  });

  it("does not move a card while its mark is only optimistic", () => {
    // The server still says "not completed"; the displayed homework already carries the in-flight colour.
    const optimistic = applyStatuses(active, { n1: "GREEN" });
    const rows = buildReviewRows([optimistic, done], natural([active, done]), false);
    assert.deepEqual(rows.map((row) => row.key), ["active", "completed-toggle"]);
    assert.ok(rows[0].kind === "assignment" && rows[0].assignment.solvedCount === 1);
  });

  it("regroups and re-sorts as soon as the server's answer changes", () => {
    const completedNow = assignment("active", { "1": "GREEN" });
    const added = assignment("new", { "1": null });
    // The settled write is in the cache: the card leaves the active block, the counter grows.
    const settled = buildReviewRows([completedNow, done], natural([completedNow, done]), false);
    assert.deepEqual(settled.map((row) => row.key), ["completed-toggle"]);
    assert.ok(settled[0].kind === "completedToggle" && settled[0].count === 2);
    // A refetch brings a new homework first (attention order) and drops a cancelled one.
    const refetched = buildReviewRows([added, completedNow], natural([added, completedNow]), true);
    assert.deepEqual(refetched.map((row) => row.key), ["new", "completed-toggle", "active"]);
  });

  it("shows no disclosure without completed homework", () => {
    assert.deepEqual(buildReviewRows([active], natural([active]), true).map((row) => row.kind), ["assignment"]);
  });

  // The wiring of `useStableGroups` in the review tab (93 §2.8.3, §3.7.1): the hook keeps `rememberGroups`
  // across renders and groups with `keepFirstSeenGroup`; the tab reads the «done» group.
  it("keeps a homework that became done among the current ones until the screen is left", () => {
    const seen = rememberGroups(new Map<string, "done" | "active">(), [active, done], key, reviewAssignmentGroup);
    const completedNow = assignment("active", { "1": "GREEN" });
    const later = assignment("later", { "1": "GREEN" });
    const remembered = rememberGroups(seen, [completedNow, done, later], key, reviewAssignmentGroup);
    const groups = keepFirstSeenGroup([completedNow, done, later], remembered, key, reviewAssignmentGroup);
    // The one solved while the tab is open stays active; a homework first seen done goes under the disclosure.
    assert.deepEqual(reviewOrder(groups).done, ["done", "later"]);
    const rows = buildReviewRows([completedNow, done, later], reviewOrder(groups), false);
    assert.deepEqual(rows.map((row) => row.key), ["active", "completed-toggle"]);
    assert.ok(rows[0].kind === "assignment" && isAssignmentCompleted(rows[0].assignment), "it carries the «Выполнено» badge");
    // A new visit (focus lost, then regained) starts a fresh memory: the natural groups.
    const fresh = keepFirstSeenGroup([completedNow, done, later], new Map(), key, reviewAssignmentGroup);
    assert.deepEqual(reviewOrder(fresh).done, ["active", "done", "later"]);
  });

  it("keeps the place of a homework finished on the screen, although the server now sends it last (95 §2.7)", () => {
    const second = assignment("second", { "2": null });
    const third = assignment("third", { "3": null });
    const seen = rememberGroups(new Map<string, "done" | "active">(), [active, second, third], key, reviewAssignmentGroup);
    const finished = assignment("active", { "1": "GREEN" });
    const fresh = assignment("fresh", { "4": null });
    // The server: the finished one last, a homework issued meanwhile first.
    const answer = [fresh, second, third, finished];
    const remembered = rememberGroups(seen, answer, key, reviewAssignmentGroup);
    const order = reviewOrder(keepFirstSeenGroup(answer, remembered, key, reviewAssignmentGroup));
    assert.deepEqual(order, { active: ["active", "second", "third", "fresh"], done: [] });
    assert.deepEqual(buildReviewRows(answer, order, false).map((row) => row.key), ["active", "second", "third", "fresh"]);
    // A cancelled homework leaves no hole.
    assert.deepEqual(buildReviewRows([second, finished], order, false).map((row) => row.key), ["active", "second"]);
  });

  // A visit ends when the teacher leaves the card (93 §3.7.1); the file viewer is the site's new tab or download.
  it("starts a new visit on a return from another screen, not from the file viewer", () => {
    const start = { focused: true, n: 0, toViewer: false };
    assert.equal(nextCardVisit(start, true, false), start, "no focus change, the same visit");
    // Left for another screen and back: a new visit.
    const away = nextCardVisit(start, false, false);
    assert.deepEqual(away, { focused: false, n: 0, toViewer: false });
    assert.equal(nextCardVisit(away, true, false).n, 1);
    // A photo opened: the blur goes to the viewer, the return keeps the visit.
    const inViewer = nextCardVisit(start, false, true);
    assert.deepEqual(inViewer, { focused: false, n: 0, toViewer: true });
    const back = nextCardVisit(inViewer, true, false);
    assert.deepEqual(back, { focused: true, n: 0, toViewer: false });
    // The next real leave counts again.
    assert.equal(nextCardVisit(nextCardVisit(back, false, false), true, false).n, 1);
    // A viewer asked for while the card is already away (a PDF built meanwhile) does not save the visit.
    assert.equal(nextCardVisit(away, true, true).n, 1);
  });

  it("puts a homework without numbers among the current ones", () => {
    assert.equal(reviewAssignmentGroup({ totalNumbers: 0, solvedCount: 0 }), "active");
    assert.equal(reviewAssignmentGroup({ totalNumbers: 2, solvedCount: 2 }), "done");
  });
});

// ───────────────────────────── assign ─────────────────────────────

describe("assign board", () => {
  const topic = (id: string, conditionsLoaded: boolean): AssignBoardTopic => ({
    id,
    title: id,
    totalNumbers: 2,
    conditionsLoaded,
    numbers: [
      { id: `${id}-1`, number: "1", status: null, conditionLatex: conditionsLoaded ? "$x$" : null, inHomeworkUntil: null },
      { id: `${id}-2`, number: "2", status: "RED", conditionLatex: null, inHomeworkUntil: "2026-11-20T20:59:00.000Z" },
    ],
  });
  const topics = [topic("a", true), topic("b", false)];

  it("defaults to the first topic", () => {
    assert.equal(pickTopic(topics, null)?.id, "a");
    assert.equal(pickTopic(topics, "b")?.id, "b");
    assert.equal(pickTopic(topics, "gone")?.id, "a");
    assert.equal(pickTopic([], null), null);
  });

  it("opens on the topic the student works on now, else on that of his newest homework, else on the first", () => {
    const topic = (id: string, title: string, statuses: (HomeworkNumberStatus | null)[]) =>
      ({ id, title, conditionsLoaded: true, numbers: statuses.map((status, index) => ({ id: `${id}${index}`, number: `${index}`, status, conditionLatex: null, inHomeworkUntil: null })) }) as unknown as AssignBoardTopic;
    const topics = [topic("first", "Линейные уравнения", [null]), topic("done", "Квадратные функции", ["GREEN", "YELLOW"]), topic("now", "Производная", ["GREEN", "RED"])];
    const current = (ids: string[], newest: string | null = null) => ({ topics: ids.map((id) => ({ id })), homeworks: newest ? [{ topic: newest }] : [] });
    assert.equal(openingTopicId(topics, current(["done", "now"])), "now", "a topic without a number to give is passed over");
    assert.equal(openingTopicId(topics, current(["gone"], "Производная")), "now");
    assert.equal(openingTopicId(topics, current(["done"], "Квадратные функции")), "first");
    assert.equal(openingTopicId(topics, null), "first", "the overview was not read");
    assert.equal(openingTopicId([], null), null);
  });

  it("knows the numbers a lesson of the last week, or one ahead, still holds without a result", () => {
    const now = Date.parse("2026-11-16T12:00:00.000Z");
    const lesson = (startsAt: string | null, items: Record<string, string | null>) =>
      ({ startsAt, items: Object.entries(items).map(([homeworkNumberId, result]) => ({ homeworkNumberId, result })) }) as unknown as TeacherStudentLesson;
    const found = unmarkedLessonNumbers(
      [
        lesson("2026-11-16T10:00:00.000Z", { n1: null, n2: "SOLVED" }),
        lesson("2026-11-14T10:00:00.000Z", { n1: null, n3: null }),
        lesson("2026-11-16T15:00:00.000Z", { n4: null }),
        lesson("2026-11-01T10:00:00.000Z", { n5: null }),
        lesson(null, { n6: null }),
      ],
      now,
    );
    // n4 — of the lesson that is still ahead (round 8).
    assert.deepEqual([...found], [["n1", "2026-11-16T10:00:00.000Z"], ["n3", "2026-11-14T10:00:00.000Z"], ["n4", "2026-11-16T15:00:00.000Z"]]);
  });

  it("toggles a number and keeps the tap order", () => {
    assert.deepEqual(toggleSelection(toggleSelection(toggleSelection([], "b-2"), "b-1"), "b-2"), ["b-1"]);
    // The selection spans topics; a number that left the board drops out.
    assert.deepEqual(liveSelection(topics, ["b-2", "a-1", "gone", "b-1"]), ["b-2", "a-1", "b-1"]);
    assert.deepEqual(liveSelection(null, ["a-1"]), []);
    // One that has been solved meanwhile, cleanly or with mistakes, counts as done: it is not issued again (98 O4).
    const solved = [{ ...topics[0], numbers: [{ ...topics[0].numbers[0], status: "GREEN" as const }, { ...topics[0].numbers[1], status: "YELLOW" as const }] }, topics[1]];
    assert.deepEqual(liveSelection(solved, ["b-2", "a-1", "a-2"]), ["b-2"]);
    assert.deepEqual([...selectedByTopic(topics, ["b-2", "a-1", "b-1"])], [["a", 1], ["b", 2]]);
  });

  it("merges statements fetched for a topic that came without them", () => {
    assert.equal(withConditions(topics[0], { "a-2": "$y$" }), topics[0].numbers, "the first topic already carries them");
    assert.equal(withConditions(topics[1], undefined), topics[1].numbers);
    assert.deepEqual(
      withConditions(topics[1], { "b-1": "$z$", "b-2": null }).map((number) => number.conditionLatex),
      ["$z$", null],
    );
  });

  it("needs a number and a deadline", () => {
    assert.equal(canAssign(0, "2026-11-20T23:59"), false);
    assert.equal(canAssign(2, ""), false);
    assert.equal(canAssign(2, "2026-11-20T23:59"), true);
  });

  it("builds the request with a device-zone deadline and an optional title, without a topic", () => {
    const msk = fixedOffsetZone(180);
    const draft = { studentId: "s", selected: ["a-2", "b-1"], deadline: "2026-11-20T23:59", title: "  Повторение  " };
    assert.deepEqual(buildIssueRequest(draft, msk), {
      studentId: "s",
      homeworkNumberIds: ["a-2", "b-1"],
      // 23:59 at UTC+3 is 20:59 UTC.
      deadlineAt: "2026-11-20T20:59:00.000Z",
      title: "Повторение",
    });
    // The same wall clock in Vladivostok (UTC+10) is another instant.
    assert.equal(buildIssueRequest(draft, fixedOffsetZone(600))?.deadlineAt, "2026-11-20T13:59:00.000Z");
    assert.equal("title" in (buildIssueRequest({ ...draft, title: "   " }, msk) ?? {}), false);
    assert.equal(buildIssueRequest({ ...draft, selected: [] }, msk), null);
    assert.equal(buildIssueRequest({ ...draft, deadline: "tomorrow" }, msk), null);
    assert.equal(buildIssueRequest({ ...draft, title: "x".repeat(300) }, msk)?.title?.length, 200);
  });
});

// ───────────────────────────── lessons ─────────────────────────────

describe("assign: what can be issued comes first", () => {
  const number = (id: string, status: HomeworkNumberStatus | null = null) => ({ id, number: id, status, conditionLatex: null, inHomeworkUntil: null });
  const view = (rows: ReturnType<typeof assignRows>) =>
    rows.map((row) => (row.kind === "number" ? `${row.number.id}:${row.column}` : row.kind === "countedToggle" ? `counted ${row.count}` : row.kind === "givenToggle" ? `given ${row.count}` : row.kind));
  const topic = [number("1", "GREEN"), number("2"), number("3", "YELLOW"), number("4", "RED"), number("5")];
  const rowsOf = (numbers: typeof topic, { given = [], selected = [], open = {} }: { given?: string[]; selected?: string[]; open?: Partial<Record<"given" | "counted", boolean>> } = {}, columns = 1) =>
    assignRows(numbers, { isGiven: (id) => given.includes(id), selected, open: { given: false, counted: false, ...open } }, columns);

  it("folds the counted numbers after the others, each part in the order of the bank", () => {
    assert.deepEqual(view(rowsOf(topic)), ["2:0", "4:0", "5:0", "counted 2"]);
    assert.deepEqual(view(rowsOf(topic, { open: { counted: true } })), ["2:0", "4:0", "5:0", "counted 2", "1:0", "3:0"]);
  });

  it("counts the columns of a tablet anew in each part", () => {
    assert.deepEqual(view(rowsOf(topic, { open: { counted: true } }, 2)), ["2:0", "4:1", "5:0", "counted 2", "1:0", "3:1"]);
    assert.deepEqual(view(rowsOf(topic, { given: ["2"], open: { given: true, counted: true } }, 2)), ["4:0", "5:1", "given 1", "2:0", "counted 2", "1:0", "3:1"]);
  });

  // A number of tomorrow's lesson stood among the free ones with a line under its statement, and was given for home (round 9).
  it("folds what he has been given already before them; chosen, it stands where it can be taken out", () => {
    assert.deepEqual(view(rowsOf(topic, { given: ["4", "5"] })), ["2:0", "given 2", "counted 2"]);
    assert.deepEqual(view(rowsOf(topic, { given: ["4", "5"], selected: ["5"] })), ["2:0", "5:0", "given 1", "counted 2"]);
    // Not from under the finger while the fold is open.
    assert.deepEqual(view(rowsOf(topic, { given: ["4", "5"], selected: ["5"], open: { given: true } })), ["2:0", "given 2", "4:0", "5:0", "counted 2"]);
  });

  it("has no fold without counted numbers, and says so when there is nothing to choose", () => {
    assert.deepEqual(view(rowsOf([number("2"), number("5")])), ["2:0", "5:0"]);
    assert.deepEqual(view(rowsOf([number("1", "GREEN")])), ["allCounted", "counted 1"]);
    assert.deepEqual(rowsOf([]), []);
  });

  it("knows what a topic has to give: free numbers, only those he has already, or nothing at all (round 10)", () => {
    const room = (numbers: typeof topic, given: string[] = []) => topicRoom(numbers, (id) => given.includes(id));
    assert.equal(room(topic), "free");
    assert.equal(room(topic, ["2", "4"]), "free");
    assert.equal(room(topic, ["2", "4", "5"]), "given");
    assert.equal(room([number("1", "GREEN"), number("3", "YELLOW")], ["1"]), "nothing");
    assert.equal(room([]), "nothing");
  });

  it("pressed in «Не решено», it stands at the first number that is not solved, under the head of its fold (round 10)", () => {
    const many = [...Array.from({ length: 40 }, (_, index) => number(String(index + 100))), number("200", "RED"), number("201", "RED")];
    const at = (given: string[], open: boolean) => unsolvedRowIndex(rowsOf(many, { given, open: { given: open } }));
    // Both are in his homeworks: «Уже заданы (2)» after the forty.
    assert.equal(at(["200", "201"], true), 40);
    // Free ones — at the number itself; folded there is nothing to stand at.
    assert.equal(at([], false), 40);
    assert.equal(at(["200", "201"], false), 0);
    // In sight already: the page does not move.
    assert.equal(unsolvedRowIndex(rowsOf([number("4", "RED"), number("5")])), 0);
    assert.equal(unsolvedRowIndex(rowsOf([number("2"), number("4", "RED")])), 0);
  });

  it("names the deadline that was sent by its day, never «завтра»", () => {
    const zone = fixedOffsetZone(180);
    const now = Date.parse("2026-12-27T09:00:00.000Z");
    assert.equal(issuedDeadline("2026-12-28T17:00:00.000Z", now, "ru", zone), "пн, 28 декабря, 20:00");
    assert.equal(issuedDeadline("2027-01-01T20:59:00.000Z", now, "ru", zone), "пт, 1 января, 23:59");
  });
});

describe("lessons segment", () => {
  const key = (entry: TeacherStudentLesson) => entry.id;
  const item = (id: string, isExtra: boolean): TeacherStudentLesson["items"][number] => ({
    id: `item-${id}`,
    homeworkNumberId: id,
    number: id,
    topicTitle: "Topic",
    isExtra,
    result: null,
  });
  const lesson = (extra: Partial<TeacherStudentLesson> = {}): TeacherStudentLesson => ({
    id: "les",
    participantId: "part",
    title: "Lesson",
    autoTitle: false,
    nameNearTime: "Lesson",
    status: "PLANNED",
    durationMinutes: 60,
    createdAt: "2026-11-16T09:00:00.000Z",
    startsAt: null,
    planPending: false,
    planError: null,
    items: [item("1", false), item("2", true), item("3", false)],
    ...extra,
  });

  it("hides what is over under «Прошедшие занятия (N)», each part in the server's order (95 §2.9)", () => {
    const answer = [
      lesson({ id: "planned" }),
      lesson({ id: "over-1", status: "FINISHED" }),
      lesson({ id: "running", status: "ACTIVE" }),
      lesson({ id: "over-2", status: "FINISHED" }),
    ];
    const groups = keepFirstSeenGroup(answer, new Map(), key, lessonGroup);
    assert.deepEqual(buildLessonRows(groups, false).map((row) => row.key), ["planned", "running", "past"]);
    const open = buildLessonRows(groups, true);
    assert.deepEqual(open.flatMap((row) => (row.kind === "lesson" ? [row.folded] : [])), [false, false, true, true]);
    assert.deepEqual(open.map((row) => row.key), ["planned", "running", "past", "over-1", "over-2"]);
    const toggle = open[2];
    assert.ok(toggle?.kind === "pastToggle" && toggle.count === 2 && toggle.open);
    // Nothing over — no fold; nothing at all — no rows (the segment says why it is empty).
    assert.deepEqual(buildLessonRows(keepFirstSeenGroup([lesson()], new Map(), key, lessonGroup), true).map((row) => row.kind), ["lesson"]);
    assert.deepEqual(buildLessonRows(new Map(), true), []);
    // Only past lessons: the fold is the first row.
    assert.deepEqual(buildLessonRows(keepFirstSeenGroup([answer[1]!], new Map(), key, lessonGroup), false).map((row) => row.kind), ["pastToggle"]);
  });

  it("the past lessons come in portions, and the line about other teachers waits for the last one (test people, round 9)", () => {
    const past = Array.from({ length: 35 }, (_, index) => lesson({ id: `over-${index}`, status: "FINISHED", startsAt: new Date(Date.UTC(2026, 9, 1 + index)).toISOString() }));
    const groups = keepFirstSeenGroup(past, new Map(), key, lessonGroup);
    const first = buildLessonRows(groups, true, null, true, 30);
    assert.deepEqual([first.length, first[1]?.key, first.at(-1)], [32, "over-34", { kind: "pastMore", key: "pastMore", next: 60 }]);
    const all = buildLessonRows(groups, true, null, true, 60);
    assert.deepEqual([all.length, all.at(-1)?.kind], [37, "othersPast"]);
  });

  it("a lesson with another teacher is a line under the lessons ahead, over the fold; an empty list says it itself (test people, round 4)", () => {
    const groups = keepFirstSeenGroup([lesson({ id: "planned" }), lesson({ id: "over", status: "FINISHED" })], new Map(), key, lessonGroup);
    assert.deepEqual(buildLessonRows(groups, true, "inPlace").map((row) => row.key), ["planned", "other", "past", "over"]);
    assert.deepEqual(buildLessonRows(keepFirstSeenGroup([lesson({ status: "FINISHED" })], new Map(), key, lessonGroup), false, "inPlace").map((row) => row.key), ["other", "past"]);
    // It came after the list was on the screen: nothing above it moves.
    assert.deepEqual(buildLessonRows(groups, false, "last").map((row) => row.key), ["planned", "past", "other"]);
    assert.deepEqual(buildLessonRows(groups, true, "last").map((row) => row.key), ["planned", "past", "over", "other"]);
    assert.deepEqual(buildLessonRows(new Map(), false, "inPlace"), []);

    const now = Date.parse("2026-11-16T09:00:00.000Z");
    const at = "2026-11-16T14:40:00.000Z";
    const open = (startsAt: string, hasTeacher: boolean) => ({ startsAt, hasTeacher, isOpen: true });
    assert.equal(otherTeacherLessonAt(at, [lesson({ startsAt: "2026-11-20T15:00:00.000Z" }), lesson()], [], now), at);
    // His own one begins then: the list of students and the card agree.
    assert.equal(otherTeacherLessonAt(at, [lesson({ startsAt: "2026-11-16T14:40:00Z" })], [], now), null);
    assert.equal(otherTeacherLessonAt(null, [], [], now), null);
    // It has begun: an old answer of the list.
    assert.equal(otherTeacherLessonAt("2026-11-16T09:00:00.000Z", [], [], now), null);
    // An open lesson of that hour that nobody leads may be the one: «с другим учителем» could be untrue.
    assert.equal(otherTeacherLessonAt(at, [], [open(at, false)], now), null);
    assert.equal(otherTeacherLessonAt(at, [], [open(at, true), open("2026-11-16T15:00:00.000Z", false)], now), at);
  });

  // «Илья Смирнов — занятие завтра в 16:00»: Ольга went to look for it among her own (round 8).
  it("a row of the list says «не у вас» only of a lesson that is surely somebody else's", () => {
    const now = Date.parse("2026-11-16T09:00:00.000Z");
    const at = "2026-11-17T13:00:00.000Z";
    const row = { name: "Илья Смирнов", nextLessonAt: at };
    const entry = (patch: Partial<Parameters<typeof isOtherTeachersLesson>[1] extends readonly (infer L)[] | undefined ? L : never> = {}) => ({ startsAt: at, isOpen: false, hasTeacher: true, canOpenBoard: true, studentNames: ["Глеб Орлов"], ...patch });
    assert.equal(isOtherTeachersLesson(row, [], now), true);
    // His own lesson of that hour is with another pupil, or an open one is a colleague's.
    assert.equal(isOtherTeachersLesson(row, [entry()], now), true);
    assert.equal(isOtherTeachersLesson(row, [entry({ isOpen: true, canOpenBoard: false, studentNames: [] })], now), true);
    // It is his own — also written in another way —, or he may be signed up for his open one.
    assert.equal(isOtherTeachersLesson(row, [entry({ startsAt: "2026-11-17T13:00:00Z", studentNames: ["Глеб Орлов", "Илья Смирнов"] })], now), false);
    assert.equal(isOtherTeachersLesson(row, [entry({ isOpen: true, studentNames: [] })], now), false);
    // Nobody leads the open lesson of that hour; the schedule is not read; it has begun; there is none.
    assert.equal(isOtherTeachersLesson(row, [entry({ isOpen: true, hasTeacher: false, canOpenBoard: false, studentNames: [] })], now), false);
    assert.equal(isOtherTeachersLesson(row, undefined, now), false);
    assert.equal(isOtherTeachersLesson(row, [], Date.parse(at)), false);
    assert.equal(isOtherTeachersLesson({ ...row, nextLessonAt: null }, [], now), false);
  });

  it("stands in order of time: without a time first, then the nearest; what is over goes back from the latest", () => {
    const at = (id: string, startsAt: string | null, status: TeacherStudentLesson["status"] = "PLANNED") => lesson({ id, startsAt, status });
    // The server answers in the order the lessons were created.
    const answer = [
      at("friday", "2026-11-20T15:00:00.000Z"),
      at("over-old", "2026-11-02T15:00:00.000Z", "FINISHED"),
      at("tomorrow", "2026-11-17T15:00:00.000Z"),
      at("untimed", null),
      at("over-new", "2026-11-12T15:00:00.000Z", "FINISHED"),
    ];
    const rows = buildLessonRows(keepFirstSeenGroup(answer, new Map(), key, lessonGroup), true);
    assert.deepEqual(rows.map((row) => row.key), ["untimed", "tomorrow", "friday", "past", "over-new", "over-old"]);
  });

  it("a lesson that ends while the segment is open stays where it is", () => {
    const seen = rememberGroups(new Map<string, "current" | "past">(), [lesson({ id: "a", status: "ACTIVE" }), lesson({ id: "b" })], key, lessonGroup);
    const answer = [lesson({ id: "a", status: "FINISHED" }), lesson({ id: "b" }), lesson({ id: "c", status: "FINISHED" })];
    const remembered = rememberGroups(seen, answer, key, lessonGroup);
    const rows = buildLessonRows(keepFirstSeenGroup(answer, remembered, key, lessonGroup), false);
    assert.deepEqual(rows.map((row) => row.key), ["a", "b", "past"]);
    assert.ok(rows[2]?.kind === "pastToggle" && rows[2].count === 1);
  });

  it("puts the extra numbers after the main ones in one list (98 §3.7)", () => {
    assert.deepEqual(lessonSetInOrder(lesson().items).map((entry) => entry.number), ["1", "3", "2"]);
  });

  describe("how a lesson is named (98 §3.5)", () => {
    const ru = getDictionary("ru");
    const msk = fixedOffsetZone(180);
    // Monday 16 Nov 2026, 12:00 at UTC+3.
    const now = Date.parse("2026-11-16T09:00:00.000Z");
    const UNTIL = getMobileDictionary("ru").common.schedule.until;
    const auto = (extra: Partial<TeacherStudentLesson> = {}) =>
      lesson({ title: "Математика, пятница 18:30", autoTitle: true, nameNearTime: "Математика", startsAt: "2026-11-20T15:30:00.000Z", ...extra });
    const own = (extra: Partial<TeacherStudentLesson> = {}) => lesson({ title: "Разбор пробника", nameNearTime: "Разбор пробника", startsAt: "2026-11-20T15:30:00.000Z", ...extra });
    const read = (entry: TeacherStudentLesson, folded = false) => {
      const { title, caption, tone, alert } = lessonCardTexts(entry, folded, now, "ru", ru, UNTIL, msk);
      return [title, caption, alert === null ? tone : `red: ${alert}`];
    };

    it("calls a lesson without a title of its own by its day and time, and says until when it is under it (102 · 3.3)", () => {
      assert.deepEqual(read(auto()), ["Пт, 20 ноября, 18:30", "до 19:30", "muted"]);
      assert.deepEqual(read(auto({ startsAt: "2026-11-17T14:00:00.000Z" })), ["Завтра, 17:00", "до 18:00", "muted"]);
    });

    it("keeps the teacher's own title and puts the time under it", () => {
      assert.deepEqual(read(own()), ["Разбор пробника", "пт, 20 ноября, 18:30", "muted"]);
    });

    it("says that a lesson has no time, in the colour of attention while it is still ahead", () => {
      assert.deepEqual(read(auto({ startsAt: null })), ["Математика", "время не назначено", "red: время не назначено"]);
      assert.deepEqual(read(own({ startsAt: null, status: "FINISHED" }), true), ["Разбор пробника", "время не назначено", "muted"]);
    });

    it("says «Идёт» first, «Завершено» only above the fold", () => {
      assert.deepEqual(read(auto({ status: "ACTIVE", startsAt: "2026-11-16T08:30:00.000Z" })), ["Сегодня, 11:30", "Идёт", "live"]);
      assert.deepEqual(read(own({ status: "FINISHED", startsAt: "2026-11-16T06:00:00.000Z" })), ["Разбор пробника", "Завершено", "muted"]);
      assert.deepEqual(read(own({ status: "FINISHED", startsAt: "2026-11-15T06:00:00.000Z" }), true), ["Разбор пробника", "вчера, 09:00", "muted"]);
      assert.deepEqual(read(auto({ status: "FINISHED", startsAt: "2026-11-15T06:00:00.000Z" }), true), ["Вчера, 09:00", "до 10:00", "muted"]);
    });

    it("goes by the timetable, not by the doors: open five minutes before, taking solutions twenty minutes after", () => {
      // 12:04 – 13:04, now 12:00: the student may enter already.
      const soon = { status: "ACTIVE" as const, startsAt: "2026-11-16T09:04:00.000Z" };
      assert.deepEqual(read(own(soon)), ["Разбор пробника", "сегодня, 12:04", "muted"]);
      assert.deepEqual(read(auto(soon)), ["Сегодня, 12:04", "до 13:04", "muted"]);
      assert.equal(lessonCardTexts(own(soon), false, now, "ru", ru, UNTIL, msk).spoken, "сегодня, 12:04 · до 13:04");
      // 10:50 – 11:50: over, the last solutions are still taken.
      const late = { status: "ACTIVE" as const, startsAt: "2026-11-16T07:50:00.000Z" };
      assert.deepEqual(read(own(late)), ["Разбор пробника", "Завершено", "muted"]);
      // The same minute it begins.
      assert.deepEqual(read(own({ status: "ACTIVE", startsAt: "2026-11-16T09:00:00.000Z" })), ["Разбор пробника", "Идёт", "live"]);
    });

    it("says of a lesson with several students how many, once the schedule is read (test people, round 4)", () => {
      const withStudents = (entry: TeacherStudentLesson, students: number | null, folded = false) => lessonCardTexts(entry, folded, now, "ru", ru, UNTIL, msk, students);
      assert.equal(withStudents(auto(), 5).caption, "до 19:30 · 5 учеников");
      assert.equal(withStudents(auto(), 2).caption, "до 19:30 · 2 ученика");
      assert.equal(withStudents(own(), 5).caption, "пт, 20 ноября, 18:30 · 5 учеников");
      assert.equal(withStudents(auto(), 5).spoken, "пт, 20 ноября, 18:30 · до 19:30 · 5 учеников");
      // With him alone, or not known.
      assert.equal(withStudents(auto(), 1).caption, "до 19:30");
      assert.equal(withStudents(auto(), null).caption, "до 19:30");
      // It is on or over: that is the fact.
      assert.equal(withStudents(auto({ status: "ACTIVE", startsAt: "2026-11-16T08:30:00.000Z" }), 5).caption, "Идёт");
      assert.equal(withStudents(own({ status: "FINISHED", startsAt: "2026-11-16T06:00:00.000Z" }), 5).caption, "Завершено");
      assert.equal(withStudents(auto({ status: "FINISHED", startsAt: "2026-11-15T06:00:00.000Z" }), 5, true).caption, "до 10:00");
    });

    it("says under the fold how a lesson has ended; until when it was is only spoken then (test people, round 7)", () => {
      const ended = (entry: TeacherStudentLesson, outcome: { text: string; toMark: boolean } | null) => lessonCardTexts(entry, true, now, "ru", ru, UNTIL, msk, null, outcome);
      const yesterday = { status: "FINISHED" as const, startsAt: "2026-11-15T14:00:00.000Z" };
      const absent = { text: "не был", toMark: false };
      assert.deepEqual([ended(auto(yesterday), absent).title, ended(auto(yesterday), absent).caption, ended(auto(yesterday), absent).tone], ["Вчера, 17:00", "не был", "muted"]);
      assert.equal(ended(own(yesterday), absent).caption, "вчера, 17:00 · не был");
      assert.equal(ended(auto(yesterday), absent).spoken, "вчера, 17:00 · до 18:00 · Завершено · не был");
      // That the attendance was never marked is for the teacher to mend.
      assert.equal(ended(auto(yesterday), { text: "посещаемость не отмечена", toMark: true }).alert, "посещаемость не отмечена");
      // … and the day beside it is not red.
      assert.equal(ended(own(yesterday), { text: "посещаемость не отмечена", toMark: true }).caption, "вчера, 17:00 · посещаемость не отмечена");
      // Not known yet: the caption stands as it was.
      assert.equal(ended(auto(yesterday), null).caption, "до 18:00");
      // Above the fold the lesson is «Завершено».
      assert.equal(lessonCardTexts(auto(yesterday), false, now, "ru", ru, UNTIL, msk, null, absent).caption, "Завершено");
    });

    it("speaks everything the eye does not get", () => {
      assert.equal(lessonCardTexts(own({ status: "FINISHED", startsAt: "2026-11-15T15:30:00.000Z" }), true, now, "ru", ru, UNTIL, msk).spoken, "вчера, 18:30 · до 19:30 · Завершено");
      assert.equal(lessonCardTexts(auto({ startsAt: null }), false, now, "ru", ru, UNTIL, msk).spoken, "время не назначено");
    });

    it("says no end that is not true: finished before its time, a lesson has none while that end is ahead", () => {
      // 11:30 – 12:30, finished by the teacher at noon; the card does not know when, only that it is over.
      const early = { status: "FINISHED" as const, startsAt: "2026-11-16T08:30:00.000Z" };
      assert.deepEqual(read(auto(early), true), ["Сегодня, 11:30", "", "muted"]);
      assert.equal(lessonCardTexts(auto(early), true, now, "ru", ru, UNTIL, msk).spoken, "сегодня, 11:30 · Завершено");
      // At 12:30 nothing tells it from the others any more.
      assert.equal(lessonCardTexts(auto(early), true, Date.parse("2026-11-16T09:30:00.000Z"), "ru", ru, UNTIL, msk).caption, "до 12:30");
    });
  });

  it("builds the complete set for a save", () => {
    const ids = lessonSetIds(lesson().items);
    assert.deepEqual(ids, { mainIds: ["1", "3"], extraIds: ["2"] });
    assert.deepEqual(setWithoutNumber(ids, "2"), { mainIds: ["1", "3"], extraIds: [] });
    assert.deepEqual(setWithNumbers(ids, ["9"], false), { mainIds: ["1", "3", "9"], extraIds: ["2"] });
    assert.deepEqual(setWithNumbers(ids, ["9"], true), { mainIds: ["1", "3"], extraIds: ["2", "9"] });
  });

  it("adds several picked numbers to one part in one write, in the order they were picked (93 §2.13.4)", () => {
    const ids = lessonSetIds(lesson().items);
    assert.deepEqual(setWithNumbers(ids, ["9", "7"], false), { mainIds: ["1", "3", "9", "7"], extraIds: ["2"] });
    assert.deepEqual(setWithNumbers(ids, ["9", "7"], true), { mainIds: ["1", "3"], extraIds: ["2", "9", "7"] });
    assert.deepEqual(setWithNumbers(ids, [], true), ids);
  });

  it("offers in the number grid only numbers that are not in the set; a topic left empty is dropped", () => {
    const bank = [
      { topicId: "t", topicTitle: "T", numbers: [{ id: "1", number: "1" }, { id: "4", number: "4" }] },
      { topicId: "e", topicTitle: "E", numbers: [] },
      { topicId: "f", topicTitle: "F", numbers: [{ id: "2", number: "2" }] },
    ];
    assert.deepEqual(bankPickerTopics(bank, ["1", "2"]), [
      { id: "t", title: "T", totalNumbers: 1, conditionsLoaded: false, numbers: [{ id: "4", number: "4" }] },
    ]);
    assert.deepEqual(bankPickerTopics(bank, []).map((topic) => topic.id), ["t", "f"]);
    assert.deepEqual(bankPickerTopics([], []), []);
  });

  it("says on the cards what is known of the student; a counted number can be picked and is folded (test people, round 7)", () => {
    const bank = [{ topicId: "t", topicTitle: "T", numbers: [{ id: "a", number: "308" }, { id: "b", number: "312" }, { id: "c", number: "319" }] }];
    const [topic] = bankPickerTopics(bank, [], {
      statusOf: (id) => (id === "a" ? "GREEN" : id === "b" ? "RED" : undefined),
      inHomeworkUntil: (id) => (id === "b" ? null : "2026-12-31T20:59:00.000Z"),
      noteOf: (id) => (id === "c" ? null : "На занятии сегодня, ещё без отметки"),
    });
    assert.deepEqual(
      topic!.numbers.map(({ number, status, counted, inHomeworkUntil, note }) => [number, status, counted, inHomeworkUntil, note]),
      [
        ["308", "GREEN", true, null, null],
        ["312", "RED", false, null, "На занятии сегодня, ещё без отметки"],
        ["319", undefined, false, "2026-12-31T20:59:00.000Z", null],
      ],
    );
  });

  it("hides the result marks of a not-started lesson until the item has a result (93 §2.13.3)", () => {
    assert.equal(showsItemResult({ status: "PLANNED" }, { result: null }), false);
    assert.equal(showsItemResult({ status: "PLANNED" }, { result: "SOLVED" }), true);
    assert.equal(showsItemResult({ status: "ACTIVE" }, { result: null }), true);
    assert.equal(showsItemResult({ status: "FINISHED" }, { result: null }), true);
  });

  it("patches the cached list", () => {
    const data = { lessons: [lesson(), lesson({ id: "other" })] };
    const saved: LessonBoardItem[] = [
      { id: "item-9", homeworkNumberId: "9", number: "9", conditionLatex: "$x$", answerLatex: null, reason: "NEW", minutes: null, comment: null, isExtra: false, result: null, createdAt: "2026-11-16T09:00:00.000Z", markedAt: null, topicTitle: "Topic", studentStatus: "RED", submission: null, inHomeworkUntil: null },
    ];
    assert.deepEqual(patchLessonItems(data, "les", saved).lessons[0].items, [
      { id: "item-9", homeworkNumberId: "9", number: "9", topicTitle: "Topic", isExtra: false, result: null },
    ]);

    const failed = { lessons: [lesson({ planError: "plan-error:failed" })] };
    const pending = markLessonPending(failed, "les").lessons[0];
    assert.equal(pending.planPending, true);
    assert.equal(pending.planError, null);
    assert.equal(pending.items.length, 3, "the previous set stays until the new plan arrives");
  });

  it("derives the plan state", () => {
    const created = Date.parse("2026-11-16T09:00:00.000Z");
    assert.equal(lessonPlanState(lesson(), created, undefined), "ready");
    assert.equal(lessonPlanState(lesson({ planError: "plan-error:failed" }), created, undefined), "failed");
    // The 15 minutes run from when this client first saw the plan pending, not from lesson.createdAt.
    const seen = created + 60 * 60_000;
    assert.equal(lessonPlanState(lesson({ planPending: true }), seen, undefined), "pending", "not stamped yet: pending");
    assert.equal(lessonPlanState(lesson({ planPending: true }), seen + 60_000, seen), "pending", "an old lesson seen pending a minute ago");
    assert.equal(lessonPlanState(lesson({ planPending: true }), seen + 16 * 60_000, seen), "stale");
    // A retry accepted a minute ago restarts the 15 minutes.
    const retried = seen + 15 * 60_000;
    assert.equal(lessonPlanState(lesson({ planPending: true }), seen + 16 * 60_000, seen, retried), "pending");
    assert.equal(lessonPlanState(lesson({ planPending: true }), seen + 31 * 60_000, seen, retried), "stale");
  });

  it("keeps one clock: a Retry is compared on device time, so the card and the board turn stale together", () => {
    const MIN = 60_000;
    const server = Date.parse("2026-11-17T10:00:00Z");
    const raw = new Date(server).toISOString();
    for (const skew of [0, -30 * MIN, -120 * MIN, 30 * MIN]) {
      // skew = device minus server; the board's offset is server minus device.
      const deviceAtRetry = server + skew;
      const seen = deviceAtRetry - 60 * MIN;
      const fromBoard = planRequestDeviceAnchor(undefined, raw, -skew, deviceAtRetry + 5 * MIN);
      assert.equal(fromBoard?.deviceMs, deviceAtRetry, `skew ${skew / MIN}: the board's offset converts exactly`);
      for (const [elapsed, expected] of [
        [14 * MIN, "pending"],
        [16 * MIN, "stale"],
        [40 * MIN, "stale"],
      ] as const) {
        assert.equal(
          lessonPlanState(lesson({ planPending: true }), deviceAtRetry + elapsed, seen, fromBoard?.deviceMs),
          expected,
          `skew ${skew / MIN} min, ${elapsed / MIN} min after the Retry`,
        );
      }
    }
  });

  it("converts a Retry to device time once, falling back to when the card first saw it", () => {
    const raw = "2026-11-17T10:00:00.000Z";
    const observed = Date.parse("2026-11-17T08:05:00Z");
    assert.equal(planRequestDeviceAnchor(undefined, null, 0, observed), undefined);
    assert.equal(planRequestDeviceAnchor(undefined, "not a date", 0, observed), undefined);
    const first = planRequestDeviceAnchor(undefined, raw, null, observed);
    assert.deepEqual(first, { raw, deviceMs: observed }, "no server offset known: never earlier than the card saw it");
    assert.equal(planRequestDeviceAnchor(first, raw, 0, observed + 60_000), first, "the same Retry keeps its stamp");
    const own = { raw, deviceMs: 42 };
    assert.equal(planRequestDeviceAnchor(own, raw, 7_200_000, observed), own, "a Retry made on the card keeps its device time");
    const next = "2026-11-17T10:20:00.000Z";
    assert.deepEqual(planRequestDeviceAnchor(first, next, 7_200_000, observed), { raw: next, deviceMs: Date.parse(next) - 7_200_000 });
  });

  it("stamps the first time a lesson is seen pending and forgets it once it leaves", () => {
    const since = new Map<string, number>();
    syncPendingSince(since, ["a", "b"], 1_000);
    syncPendingSince(since, ["a", "b", "c"], 5_000);
    assert.deepEqual([...since.entries()], [["a", 1_000], ["b", 1_000], ["c", 5_000]], "an existing stamp is kept");
    syncPendingSince(since, ["c"], 9_000);
    assert.deepEqual([...since.entries()], [["c", 5_000]]);
    syncPendingSince(since, ["a", "c"], 12_000);
    assert.equal(since.get("a"), 12_000, "pending again: a fresh stamp");
  });

  it("reads this student's participant from the status poll", () => {
    const status = (planGeneratedAt: string | null, planError: string | null) => ({
      participants: [
        { participantId: "other", studentId: "x", name: "X", planGeneratedAt: "2026-11-16T09:00:05.000Z", planError: null, itemsCount: 3 },
        { participantId: "part", studentId: "s", name: "S", planGeneratedAt, planError, itemsCount: 0 },
      ],
    });
    assert.equal(planSettled(status(null, null), "part"), false);
    assert.equal(planSettled(status("2026-11-16T09:00:06.000Z", null), "part"), true);
    assert.equal(planSettled(status(null, "plan-error:failed"), "part"), true);
    assert.equal(planSettled(undefined, "part"), false);
    assert.equal(planSettled(status(null, null), "missing"), false);
  });
});

describe("student report viewer titles", () => {
  it("names the report for every period, in both languages", () => {
    // The site's period buttons read «Отчёт: 7 дней» · «30 дней» · «Учебный год»: only the first one alone
    // says it is a report, so the file viewer has its own titles.
    const ru = getMobileDictionary("ru").teacher.report;
    const en = getMobileDictionary("en").teacher.report;
    assert.deepEqual([ru.title7d, ru.title30d, ru.titleYear], ["Отчёт: 7 дней", "Отчёт: 30 дней", "Отчёт: учебный год"]);
    for (const title of [en.title7d, en.title30d, en.titleYear]) assert.match(title, /^Report: /);
  });
});

describe("review: which second press says what has just been saved (101 §10.1)", () => {
  const press = (status: "GREEN" | "RED" | null, assignmentId = "hw1", photosSeenAt: string | null = "2026-12-24T10:00:00.000Z") => ({ status, seen: { assignmentId, photosSeenAt } });

  it("the same colour over the same photos of the same homework is not sent again", () => {
    assert.equal(sameMark(press("GREEN"), press("GREEN")), true);
    assert.equal(sameMark(press(null), press(null)), true);
    assert.equal(sameMark(press("GREEN"), press("RED")), false);
    assert.equal(sameMark(press("RED"), press(null)), false);
  });

  it("… but it is once a newer photo has been seen, or when it was pressed in another homework", () => {
    assert.equal(sameMark(press("GREEN"), press("GREEN", "hw1", "2026-12-24T10:05:00.000Z")), false);
    assert.equal(sameMark(press("GREEN", "hw1", null), press("GREEN")), false);
    assert.equal(sameMark(press("GREEN"), press("GREEN", "hw2")), false);
  });
});

describe("student card: a finished report outlives the card (#324)", () => {
  const report = { period: "7d" as const, file: { uri: "file:///cache/r.pdf", fileName: "r.pdf" } };

  it("is kept by student and offered until it is opened or dismissed", () => {
    let calls = 0;
    const unsubscribe = store.subscribeKeptReports(() => {
      calls += 1;
    });
    store.keepReport("usr_ilya", 3, report);
    assert.equal(calls, 1);
    assert.deepEqual(store.keptReportOf("usr_ilya", 3), { ...report, generation: 3 });
    // The snapshot keeps its identity while nothing changes (useSyncExternalStore).
    assert.equal(store.keptReportOf("usr_ilya", 3), store.keptReportOf("usr_ilya", 3));
    assert.equal(store.keptReportOf("usr_maria", 3), null);
    store.forgetReport("usr_ilya");
    assert.equal(calls, 2);
    assert.equal(store.keptReportOf("usr_ilya", 3), null);
    store.forgetReport("usr_ilya");
    assert.equal(calls, 2);
    unsubscribe();
  });

  it("is never offered in another session (sign-out, another account)", () => {
    store.keepReport("usr_ilya", 3, report);
    assert.equal(store.keptReportOf("usr_ilya", 4), null);
  });
});

// ───────────────────────────── homework card head ─────────────────────────────

describe("review: the head of a homework card", () => {
  const ru = getDictionary("ru");
  const mru = getMobileDictionary("ru");
  const msk = fixedOffsetZone(180);
  // 16 Nov 2026, 12:00 at UTC+3.
  const now = Date.parse("2026-11-16T09:00:00.000Z");

  it("reads the label, the topics with the issue date, the deadline and the status boxes", () => {
    const hw = assignment(
      "a",
      { "1": "GREEN", "2": "RED", "3": null },
      { orderInTopic: 2, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы, Проценты", deadlineAt: "2026-11-18T20:59:00.000Z" },
    );
    const summary = reviewSummary(hw, now, "ru", ru, mru, msk);
    assert.equal(summary.title, "ДЗ 2 · Логарифмы");
    assert.ok(summary.meta.startsWith("Логарифмы, Проценты · выдано "));
    assert.equal(summary.deadline?.tone, "soon", "two days or fewer is close");
    assert.equal(summary.deadline?.relative, "через 2 дня");
    // The date in words, without the word «Срок» (98 §3.5).
    assert.equal(summary.deadline?.date, "18 ноября, 23:59");
    assert.equal(summary.caption, "до 18 ноября, 23:59 · через 2 дня");
    assert.deepEqual(summary.stats, { solved: 1, total: 3, green: 1, yellow: 0, red: 1, unmarked: 1 });
    assert.equal(summary.attention, false);
  });

  it("names who issued the homework, by the issuer's name (93 §2.8.1)", () => {
    const t = ru.students.review;
    const date = "3 дек.";
    assert.equal(issuedText({ issuedByViewer: true, issuedByName: "Анна Петрова" }, date, t), "выдали вы 3 дек.");
    assert.equal(issuedText({ issuedByViewer: false, issuedByName: "Анна Петрова" }, date, t), "выдала Анна Петрова 3 дек.");
    assert.equal(issuedText({ issuedByViewer: false, issuedByName: "Игорь Соколов" }, date, t), "выдал Игорь Соколов 3 дек.");
    assert.equal(issuedText({ issuedByViewer: false, issuedByName: "Саша" }, date, t), "выдано 3 дек., Саша");
    assert.equal(issuedText({ issuedByViewer: false, issuedByName: null }, date, t), "выдано 3 дек.");
    const hw = assignment("i", { "1": null }, { topicTitle: "Логарифмы", issuedByName: "Анна Петрова", createdAt: "2026-12-03T09:00:00.000Z" });
    assert.equal(reviewSummary(hw, now, "ru", ru, mru, msk).meta, "Логарифмы · выдала Анна Петрова 3 дек.");
  });

  it("does not repeat in the meta line the topic the title already names (the site's `homeworkLabelTopics`)", () => {
    const issued = { issuedByViewer: true, createdAt: "2026-12-03T09:00:00.000Z" };
    const one = assignment("o", { "1": null }, { ...issued, orderInTopic: 2, mainTopicTitle: "Квадратные функции", topicTitle: "Квадратные функции" });
    const oneSummary = reviewSummary(one, now, "ru", ru, mru, msk);
    assert.equal(oneSummary.title, "ДЗ 2 · Квадратные функции");
    assert.equal(oneSummary.meta, "выдали вы 3 дек.");
    // Several topics, or a title of the teacher's own: the topics line adds something.
    const several = assignment("s", { "1": null }, { ...issued, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы, Проценты" });
    assert.equal(reviewSummary(several, now, "ru", ru, mru, msk).meta, "Логарифмы, Проценты · выдали вы 3 дек.");
    const own = assignment("t", { "1": null }, { ...issued, title: "Повторение", mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы" });
    assert.equal(reviewSummary(own, now, "ru", ru, mru, msk).meta, "Логарифмы · выдали вы 3 дек.");
  });

  it("marks a checked photo batch sent after the deadline (93 §2.8.4)", () => {
    const g = { ...ru.student.photos.gallery, ...mru.teacher.review };
    const photo = (id: string) => ({ fileId: id, originalName: `${id}.jpg` });
    const groups = photoGalleryGroups(
      {
        pending: [photo("p1")],
        newestAt: "2026-11-20T10:00:00.000Z",
        reviewedAt: null,
        checked: [
          { checkId: "late", sentAt: "2026-11-19T10:00:00.000Z", status: "DONE", photos: [photo("l1"), photo("l2")] },
          { checkId: "ok", sentAt: "2026-11-17T10:00:00.000Z", status: "FAILED", photos: [photo("o1")] },
        ],
        total: 4,
      },
      "2026-11-18T20:59:00.000Z",
      g,
      () => "D",
    );
    assert.deepEqual(
      groups.map((group) => [group.key, group.label, group.start]),
      [
        ["pending", g.pending, 0],
        ["late", `Проверил ИИ · отправлены D · ${g.late}`, 1],
        ["ok", "Проверка не удалась · отправлены D", 3],
      ],
    );
    // No deadline — nothing is late.
    const noDeadline = photoGalleryGroups({ pending: [], newestAt: null, reviewedAt: null, checked: [{ checkId: "x", sentAt: "2026-11-19T10:00:00.000Z", status: "CHECKING", photos: [photo("x")] }], total: 1 }, null, g, () => "D");
    assert.deepEqual(noDeadline.map((group) => group.label), ["Проверяются · отправлены D"]);
  });

  it("attached photos a teacher has marked after are «Проверены учителем» (99 §7.4)", () => {
    const g = { ...ru.student.photos.gallery, ...mru.teacher.review };
    const gallery = { pending: [{ fileId: "p1", originalName: "p1.jpg" }], newestAt: "2026-11-20T10:00:00.000Z", reviewedAt: "2026-11-20T11:00:00.000Z", checked: [], total: 1 };
    assert.deepEqual(
      photoGalleryGroups(gallery, null, g, (iso) => iso).map((group) => group.label),
      ["Проверены учителем · 2026-11-20T11:00:00.000Z"],
    );
    // One mark makes them so: while a number is left, it says how far he has got.
    assert.deepEqual(photoGalleryGroups(gallery, null, g, () => "D", { marked: "отмечено 1 из 2" }).map((group) => group.label), ["Проверены учителем · D · отмечено 1 из 2"]);
    assert.equal(photosWait(gallery), false);
    assert.equal(photosWait({ ...gallery, reviewedAt: null }), true);
    assert.equal(photosWait({ pending: [], reviewedAt: null }), false);
  });

  it("a mark carries the homework of its card and the time of the newest photo shown there", () => {
    const shown = assignment("a", { "1": null }, { photoGallery: { pending: [], newestAt: "2026-11-20T10:00:00.000Z", reviewedAt: null, checked: [], total: 0 } });
    // The colours of writes in flight do not touch it.
    assert.deepEqual(markSeenOf(applyStatuses(shown, { n1: "GREEN" })), { assignmentId: "a", photosSeenAt: "2026-11-20T10:00:00.000Z" });
    assert.deepEqual(markSeenOf(assignment("b", { "1": null })), { assignmentId: "b", photosSeenAt: null });
  });

  it("marks an overdue homework; a completed one has no countdown", () => {
    const overdue = reviewSummary(assignment("a", { "1": null }, { deadlineAt: "2026-11-14T20:59:00.000Z" }), now, "ru", ru, mru, msk);
    assert.equal(overdue.deadline?.tone, "overdue");
    assert.equal(overdue.attention, true);
    const done = reviewSummary(assignment("b", { "1": "GREEN" }, { deadlineAt: "2026-11-14T20:59:00.000Z" }), now, "ru", ru, mru, msk);
    assert.equal(done.deadline?.relative, null);
    assert.equal(done.completed, true);
    assert.equal(reviewSummary(assignment("c", { "1": null }), now, "ru", ru, mru, msk).caption, mru.common.deadline.none);
  });
});

// ───────────────────────────── «Об ученике» ─────────────────────────────

describe("about: how the facts read", () => {
  const t = getDictionary("ru").students.about;
  const msk = fixedOffsetZone(180);
  const vvo = fixedOffsetZone(600);
  const now = Date.parse("2026-11-16T09:00:00.000Z");

  it("says «сегодня / вчера / N дней назад» in calendar days of the zone", () => {
    assert.equal(daysAgoText("2026-11-16T06:00:00.000Z", now, msk, t, "ru"), "сегодня");
    assert.equal(daysAgoText("2026-11-15T06:00:00.000Z", now, msk, t, "ru"), "вчера");
    assert.equal(daysAgoText("2026-11-12T06:00:00.000Z", now, msk, t, "ru"), "4 дня назад");
    // 23:30 UTC on the 15th is still the 15th in Moscow, already the 16th in Vladivostok.
    assert.equal(daysAgoText("2026-11-15T20:30:00.000Z", now, msk, t, "ru"), "вчера");
    assert.equal(daysAgoText("2026-11-15T20:30:00.000Z", now, vvo, t, "ru"), "сегодня");
  });

  it("names mistakes plainly and skips a kind without a label", () => {
    const mistakes = overviewMistakes(
      [
        { kind: "SIGN", count: 3 },
        { kind: "CROPPED" as never, count: 9 },
      ],
      t,
    );
    assert.deepEqual(mistakes, [{ label: t.weak.kinds.SIGN, n: 3 }]);
  });

  it("colours a recent homework: overdue wins over its state", () => {
    assert.deepEqual(overviewHomeworkChip({ state: "done", overdue: true }, t), { label: t.current.state.overdue, tone: "red" });
    assert.equal(overviewHomeworkChip({ state: "done", overdue: false }, t).tone, "green");
    assert.equal(overviewHomeworkChip({ state: "partial", overdue: false }, t).tone, "yellow");
    assert.equal(overviewHomeworkChip({ state: "untouched", overdue: false }, t).tone, "muted");
  });

  it("shows a lesson's results once any is marked", () => {
    const lesson = { total: 4, solved: 2, partial: 1, notSolved: 0, skipped: 0, unmarked: 1 };
    // Some numbers have no mark yet: they are not «не решено», the line says how many (95 §2.6 item 3).
    assert.equal(overviewLessonResult(lesson, t), "решено 2, с ошибками 1 из 4 · без отметки 1");
    assert.equal(overviewLessonResult({ ...lesson, notSolved: 1, unmarked: 0 }, t), "решено 2, с ошибками 1, не решено 1 из 4");
    assert.equal(overviewLessonResult({ ...lesson, unmarked: 4 }, t), "итоги ещё не отмечены · номеров: 4");
    // He was there and got no numbers (99 §7.5).
    assert.equal(overviewLessonResult({ ...lesson, total: 0, solved: 0, partial: 0, unmarked: 0 }, t), "без номеров");
    // He was there and had no time for some: the word is the caller's, who knows the student.
    assert.equal(overviewLessonResult({ ...lesson, skipped: 1, unmarked: 0 }, t, "не успела {n}"), "решено 2, с ошибками 1, не успела 1 из 4");
  });

  it("lets a line of facts wrap between the facts only; a phrase may wrap inside", () => {
    assert.equal(unbrokenFacts("решено 2, с ошибками 1, не решено 0 из 4 · без отметки 1"), "решено\u00a02, с\u00a0ошибками\u00a01, не\u00a0решено\u00a00\u00a0из\u00a04\u00a0· без\u00a0отметки\u00a01");
    assert.equal(joinFacts(["1 номер на проверку", "5 красных номеров"]), "1\u00a0номер\u00a0на\u00a0проверку\u00a0· 5\u00a0красных\u00a0номеров");
    const phrase = "Кирилл, Софья, Артём и ещё пятнадцать";
    assert.equal(joinFacts([phrase]), "Кирилл, Софья, Артём и ещё\u00a0пятнадцать", "its last word is not left alone");
    assert.equal(keepTail("останутся, часы учителей не изменятся"), "останутся, часы учителей\u00a0не\u00a0изменятся");
    assert.equal(keepTail("сотрутся"), "сотрутся");
    const counted = "«Линейные уравнения»: решено\u00a00\u00a0из\u00a03";
    assert.equal(joinFacts([counted]), counted, "a tail that is held already is not tied to the word before it");
  });

  it("says under the bar of a topic what its colours are, without zeros", () => {
    const { countsOf } = getMobileDictionary("ru").teacher.card;
    const about = getDictionary("ru").students.about;
    assert.equal(markedCounts({ green: 1, yellow: 3, red: 2, total: 8 }, about, countsOf), "решено 1, с ошибками 3, не решено 2 · из 8");
    assert.equal(markedCounts({ green: 0, yellow: 3, red: 0, total: 8 }, about, countsOf), "с ошибками 3 · из 8");
    assert.equal(markedCounts({ green: 0, yellow: 0, red: 0, total: 8 }, about, countsOf), "решено 0 из 8");
  });

  it("scales the week bars to the busiest week, never below 3 px", () => {
    assert.deepEqual(weekBarHeights([0, 5, 10, 2], 40), [3, 20, 40, 8]);
    assert.deepEqual(weekBarHeights([0, 0, 0, 0], 40), [3, 3, 3, 3]);
  });

  it("offers speed 1..10 and «не указана», and sends a blank note as null", () => {
    const words = getMobileDictionary("ru").planner.lessonNew;
    const options = speedOptions(getDictionary("ru").students.aiProfile, { slow: words.speedSlow, fast: words.speedFast });
    assert.equal(options.length, 11);
    assert.deepEqual(options[0], { value: "", label: "Не указана" });
    // The ends of the open list say which one is fast; the closed field always says of how many.
    assert.deepEqual(options[1], { value: "1", label: "1 — медленно", shortLabel: "1 из 10" });
    assert.deepEqual(options[8], { value: "8", label: "8 из 10" });
    assert.deepEqual(options[10], { value: "10", label: "10 — быстро", shortLabel: "10 из 10" });
    assert.equal(aiNoteValue("   "), null);
    assert.equal(aiNoteValue("  медленно читает  "), "медленно читает");
  });
});

describe("review: a mark that was not saved (test people, round 5)", () => {
  const lost = [
    { key: lostMarkKey("a", "n1"), value: "RED" },
    { key: lostMarkKey("b", "n1"), value: null },
    { key: lostMarkKey("a", "n2"), value: "GREEN" },
  ];

  it("belongs to the homework it was made in", () => {
    assert.deepEqual([...lostHere(lost, "a")], [["n1", "RED"], ["n2", "GREEN"]]);
    assert.deepEqual([...lostHere(lost, "b")], [["n1", null]]);
    assert.equal(lostHere(lost, "c").size, 0);
    assert.deepEqual(lostMarkOf({ key: lostMarkKey("a", "n2") }), { assignmentId: "a", homeworkNumberId: "n2" });
  });

  it("goes before everything else beside the figures, on a finished homework too", () => {
    const aside = (statuses: Parameters<typeof assignment>[1], count: number) =>
      reviewSummary(assignment("a", statuses), 0, "ru", getDictionary("ru"), getMobileDictionary("ru"), fixedOffsetZone(180), { lost: count }).aside;
    assert.deepEqual(aside({ "1": null }, 2), { kind: "lost", text: "не сохранилось: 2" });
    assert.deepEqual(aside({ "1": "GREEN" }, 1), { kind: "lost", text: "не сохранилось: 1" });
    assert.equal(aside({ "1": "GREEN" }, 0), null);
  });
});

describe("review: the time of a check in the history", () => {
  const run = { id: "c1", createdAt: "2026-12-27T14:03:00.000Z", checkedAt: "2026-12-27T14:04:00.000Z" };
  const gallery = { checked: [{ checkId: "c1", sentAt: "2026-12-27T14:02:00.000Z" }] };

  it("is that of the hand-in, the same as over the photos", () => {
    assert.deepEqual(checkMoments(run, gallery), { sentAt: "2026-12-27T14:02:00.000Z", checkedAt: null });
    // The photos have been deleted: the run was asked for at about that time.
    assert.equal(checkMoments(run, { checked: [] }).sentAt, run.createdAt);
    assert.equal(checkMoments({ ...run, checkedAt: null }, gallery).checkedAt, null);
  });

  it("names the answer too when it came long after", () => {
    const late = "2026-12-27T14:32:00.000Z";
    assert.deepEqual(checkMoments({ ...run, checkedAt: late }, gallery), { sentAt: "2026-12-27T14:02:00.000Z", checkedAt: late });
  });
});

describe("assign: a homework that was begun", () => {
  const begun = { topicId: "t1", selected: ["n1", "n2"], deadline: "2026-12-30T20:00", title: "Логарифмы к среде" };

  it("is kept once something is chosen, not for a topic that was looked at", () => {
    assert.equal(isAssignFormEmpty(EMPTY_ASSIGN_FORM), true);
    assert.equal(isAssignFormEmpty({ ...EMPTY_ASSIGN_FORM, topicId: "t2", title: "  " }), true);
    assert.equal(isAssignFormEmpty({ ...EMPTY_ASSIGN_FORM, selected: ["n1"] }), false);
    assert.equal(isAssignFormEmpty({ ...EMPTY_ASSIGN_FORM, deadline: begun.deadline }), false);
  });

  it("is read back only in its own shape", () => {
    assert.equal(isAssignForm(begun), true);
    assert.equal(isAssignForm({ ...begun, selected: "n1" }), false);
    assert.equal(isAssignForm({ ...begun, selected: [1] }), false);
    assert.equal(isAssignForm({ topicId: null }), false);
    assert.equal(isAssignForm(null), false);
  });

  it("loses a deadline that is over, and only that", () => {
    const msk = fixedOffsetZone(180);
    assert.equal(liveDeadline(begun.deadline, Date.parse("2026-12-29T10:00:00.000Z"), msk), begun.deadline);
    assert.equal(liveDeadline(begun.deadline, Date.parse("2026-12-30T17:00:00.000Z"), msk), "");
    assert.equal(liveDeadline("", 0, msk), "");
  });
});

describe("about: what stands beside the note while it saves itself", () => {
  const field = { touched: true, refused: false, waiting: false, settled: false, sending: false, online: true };

  it("says nothing before the first letter, between two letters and beside a refusal", () => {
    assert.equal(profileFieldState({ ...field, touched: false, settled: true }), null);
    assert.equal(profileFieldState(field), null);
    assert.equal(profileFieldState({ ...field, refused: true, waiting: true }), null);
  });

  it("follows the draft to the server", () => {
    assert.equal(profileFieldState({ ...field, waiting: true, sending: true }), "saving");
    assert.equal(profileFieldState({ ...field, waiting: true, online: false }), "queued");
    assert.equal(profileFieldState({ ...field, waiting: true, sending: true, online: false }), "queued");
    assert.equal(profileFieldState({ ...field, waiting: true }), "retrying");
    assert.equal(profileFieldState({ ...field, settled: true }), "saved");
    // A speed that waits does not make the note unsaved.
    assert.equal(profileFieldState({ ...field, settled: true, sending: true }), "saved");
  });
});

// ───────────────────────────── the sixth walk of the test people (docs/qa/round-06.md) ─────────────────────────────

describe("review: whose turn it is with the attached photos", () => {
  const ru = getDictionary("ru");
  const mru = getMobileDictionary("ru");
  const en = getMobileDictionary("en");
  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const msk = fixedOffsetZone(180);
  const photo = (fileId: string) => ({ fileId, originalName: `${fileId}.jpg` });
  const run = (status: TeacherHomeworkCheck["status"], ids: string[]): TeacherHomeworkCheck => ({ ...check("c", status), createdAt: "2026-11-16T08:37:00.000Z", photos: ids.map((id) => ({ ...photo(id), deleted: false })) as TeacherHomeworkCheck["photos"] });
  const sent = (checks: TeacherHomeworkCheck[], reviewedAt: string | null = null) => assignment("a", { "1": null, "2": null }, { checks, photoGallery: gallery({ pending: ["f1", "f2"], reviewedAt }) });
  const asideOf = (hw: TeacherHomeworkAssignment, at = now) => reviewSummary(hw, at, "ru", ru, mru, msk).aside;

  it("the AI reads them: a quiet word, nothing is asked of the teacher", () => {
    for (const status of ["PENDING", "CHECKING"] as const) {
      const hw = sent([run(status, ["f1", "f2"])]);
      assert.deepEqual(attachedPhotos(hw), { state: "running", at: "2026-11-16T08:37:00.000Z" });
      assert.deepEqual(asideOf(hw), { kind: "checking", text: "ИИ проверяет" });
    }
    // A check of photos that are not attached any more says nothing of these.
    assert.equal(attachedPhotos(sent([run("CHECKING", ["other"])]))?.state, "waits");
  });

  it("nobody does — the check broke off, or was never asked for: the chip says how old they are", () => {
    for (const checks of [[], [run("FAILED", ["f1", "f2"])]]) {
      const hw = sent(checks);
      assert.deepEqual(attachedPhotos(hw), { state: "waits", at: "2026-11-15T09:00:00.000Z" });
      assert.deepEqual(asideOf(hw), { kind: "waiting", text: "ИИ не проверил · фото вчера" });
      assert.equal(asideOf(hw, now - 24 * 3_600_000)?.text, "ИИ не проверил · фото сегодня");
      assert.equal(asideOf(hw, now + 6 * 24 * 3_600_000)?.text, "ИИ не проверил · фото 15 нояб.");
    }
  });

  it("the AI may not look at his work: they wait, and nobody has failed to check them (100 §2.2)", () => {
    const hw = sent([]);
    const without = (at = now) => reviewSummary(hw, at, "ru", ru, mru, msk, { aiConsent: false }).aside;
    assert.deepEqual(without(), { kind: "waiting", text: "ждут проверки · фото вчера" });
    assert.equal(reviewSummary(hw, now, "en", getDictionary("en"), en, msk, { aiConsent: false }).aside?.text, "waiting for a check · photos yesterday");
    // A check that is at them was begun while it might: it is said as it is.
    assert.equal(reviewSummary(sent([run("CHECKING", ["f1", "f2"])]), now, "ru", ru, mru, msk, { aiConsent: false }).aside?.kind, "checking");
  });

  it("sent in time, not looked at, the deadline is over: it waits as a whole, and nothing of it is red (100 §3.1)", () => {
    const hw = { ...sent([]), numbers: assignment("a", { "1": "GREEN", "2": "RED", "3": null }).numbers, totalNumbers: 3, solvedCount: 1, greenCount: 1, redCount: 1, markedCount: 2, handedIn: true, deadlineAt: "2026-11-15T20:59:00.000Z" };
    assert.equal(waitsWhole(hw, now), true);
    const summary = reviewSummary(hw, now, "ru", ru, mru, msk);
    assert.deepEqual(summary.aside, { kind: "waiting", text: "на проверку · 2 номера" });
    assert.deepEqual([summary.attention, summary.deadline?.tone, summary.caption], [false, "done", "до 15 ноября, 23:59"]);
    // Before the deadline more may still come: the photos are what waits. Without a deadline nothing is over.
    const before = Date.parse("2026-11-15T12:00:00.000Z");
    assert.deepEqual([waitsWhole(hw, before), homeworkWaits(hw, undefined, before).numbers, waitsWhole({ ...hw, deadlineAt: null }, now)], [false, 0, false]);
    // Everything in it is counted: nobody waits for anything.
    assert.equal(waitsWhole({ ...hw, solvedCount: 3 }, now), false);
    // The teacher has looked at them, and two are still to be solved: overdue as ever.
    assert.equal(reviewSummary({ ...hw, handedIn: false, photoGallery: gallery({ pending: ["f1", "f2"], reviewedAt: "2026-11-16T08:00:00.000Z" }) }, now, "ru", ru, mru, msk).attention, true);
  });

  // «Просрочено на 1 день» grew beside «ждут проверки · фото сегодня»: two teachers wrote to a boy who had done his part (round 9).
  it("sent after the deadline and not looked at: «сдано после срока», muted; once he has marked, it is overdue again", () => {
    const attached = (id: string, createdAt: string) => ({ ...photo(id), createdAt }) as unknown as TeacherHomeworkAssignment["photos"][number];
    const hw = (photos: TeacherHomeworkAssignment["photos"], reviewedAt: string | null = null) => ({ ...sent([], reviewedAt), photos, deadlineAt: "2026-11-14T20:59:00.000Z" });
    const late = [attached("f1", "2026-11-15T08:00:00.000Z"), attached("f2", "2026-11-15T09:00:00.000Z")];
    const read = (entry: TeacherHomeworkAssignment) => {
      const { caption, attention, deadline } = reviewSummary(entry, now, "ru", ru, mru, msk, { aiConsent: false });
      return [caption, attention, deadline?.tone];
    };
    assert.deepEqual(read(hw(late)), ["до 14 ноября, 23:59 · сдано после срока", false, "later"]);
    assert.deepEqual(read(hw([attached("f1", "2026-11-14T08:00:00.000Z"), late[1]])), ["до 14 ноября, 23:59 · досдано после срока", false, "later"]);
    assert.deepEqual(read(hw(late, "2026-11-16T08:00:00.000Z")), ["до 14 ноября, 23:59 · просрочено на 2 дня", true, "overdue"]);
    // Nothing was sent at all.
    assert.equal(reviewSummary(assignment("a", { "1": null }, { deadlineAt: "2026-11-14T20:59:00.000Z" }), now, "ru", ru, mru, msk).attention, true);
  });

  it("in the place of the photos: «пока» only while they may still come, and not of those that were deleted", () => {
    assert.equal(noPhotosText(assignment("a", { "1": null }), mru), "Фото решений пока нет");
    assert.equal(noPhotosText(assignment("a", { "1": "GREEN" }), mru), "Фото к этому ДЗ нет");
    assert.equal(noPhotosText(assignment("a", { "1": "GREEN" }, { checks: [check("c", "DONE", { "1": "CORRECT" })] }), mru), "Фото удалены по сроку хранения");
  });

  it("the teacher has marked after them: as before", () => {
    const hw = sent([run("FAILED", ["f1", "f2"])], "2026-11-16T08:00:00.000Z");
    assert.equal(attachedPhotos(hw), null);
    assert.equal(asideOf(hw)?.kind, "photos");
  });

  it("says the same over the photos, with the time", () => {
    const texts = { ...ru.student.photos.gallery, ...mru.teacher.review };
    const label = (hw: TeacherHomeworkAssignment) => photoGalleryGroups(hw.photoGallery, null, texts, () => "вчера, 12:00", { attached: attachedPhotos(hw) })[0].label;
    assert.equal(label(sent([run("CHECKING", ["f1"])])), "ИИ проверяет · отправлены вчера, 12:00");
    assert.equal(label(sent([])), "ИИ не проверил · фото вчера, 12:00");
    assert.equal(label(sent([], "2026-11-16T08:00:00.000Z")), "Проверены учителем · вчера, 12:00");
  });

  it("the chips of this tab and of the overview are the same words in English too", () => {
    const enDict = getDictionary("en");
    const words = (hw: TeacherHomeworkAssignment) => reviewSummary(hw, now, "en", enDict, en, msk).aside?.text;
    assert.equal(words(assignment("a", { "1": null }, { checks: [check("c", "DONE", { "1": "UNCERTAIN" })] })), "To review · 1 problem");
    assert.equal(words(assignment("a", { "1": "GREEN", "2": null, "3": null }, { photoGallery: gallery({ checked: { c: ["f1"] } }) })), "Unmarked · 2 problems");
    assert.equal(words(sent([])), "Not checked by AI · photos yesterday");
  });
});

describe("review: over the photos it is said who has corrected the AI", () => {
  const texts = { ...getDictionary("ru").student.photos.gallery, ...getMobileDictionary("ru").teacher.review };
  const homework = (statuses: Record<string, HomeworkNumberStatus | null>) =>
    assignment("a", statuses, { checks: [check("new", "DONE", { "2": "CORRECT" }), check("old", "DONE", { "1": "INCORRECT", "2": "INCORRECT", "3": "UNCERTAIN" })], photoGallery: gallery({ checked: { new: ["b"], old: ["a"] } }) });

  const contested = (statuses: Record<string, HomeworkNumberStatus | null>) => contestedMarks(homework(statuses)).map((mark) => [mark.checkId, mark.homeworkNumberId]);

  it("only a mark that argues with the freshest check is asked about", () => {
    assert.deepEqual(contested({ "1": "RED", "2": "GREEN", "3": null }), []);
    assert.deepEqual(contested({ "1": "YELLOW", "2": "GREEN", "3": null }), [["old", "n1"]]);
    assert.deepEqual(contested({ "1": "RED", "2": "RED", "3": null }), [["new", "n2"]]);
    // A mark that was taken off corrects nothing.
    assert.deepEqual(contested({ "1": null, "2": "GREEN", "3": null }), []);
    // He has decided on the one the AI had left to him, whatever he said (promised in round 6, asked for in round 10).
    for (const status of ["GREEN", "YELLOW", "RED"] as const) assert.deepEqual(contested({ "1": "RED", "2": "GREEN", "3": status }), [["old", "n3"]]);
    // «Верно» beside yellow may be the check's own, of a number that was red before: the history says.
    assert.deepEqual(contested({ "1": "RED", "2": "YELLOW", "3": null }), [["new", "n2"]]);
  });

  it("not more than six histories are read, the surest first", () => {
    const statuses = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [String(index + 1), index < 6 ? "YELLOW" : "RED"] as const));
    const verdicts = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [String(index + 1), index < 8 ? "CORRECT" : "UNCERTAIN"] as const));
    const asked = contestedMarks(assignment("a", statuses, { checks: [check("c", "DONE", verdicts)] })).map((mark) => mark.homeworkNumberId);
    assert.deepEqual(asked, ["n7", "n8", "n9", "n10", "n11", "n12"]);
  });

  it("the history tells whether the mark is his: a check never lowers one", () => {
    const [mark] = contestedMarks(homework({ "1": "YELLOW", "2": "GREEN", "3": null }));
    const before = new Date(Date.parse(mark.checkedFrom) - 60_000).toISOString();
    const after = new Date(Date.parse(mark.checkedFrom) + 60_000).toISOString();
    const entry = (createdAt: string, source: "teacher" | "lesson_teacher" | "homework_check", decision: "changed" | "reaffirmed" | "downgrade_blocked", status: HomeworkNumberStatus = "YELLOW") => ({ createdAt, source, decision, status });
    // Yellow from before, and the check has left it alone.
    assert.equal(isCorrection(mark, [entry(after, "homework_check", "downgrade_blocked"), entry(before, "teacher", "changed")]), false);
    assert.equal(isCorrection(mark, [entry(after, "homework_check", "downgrade_blocked"), entry(before, "homework_check", "changed")]), false);
    assert.equal(isCorrection(mark, []), false, "not read yet");
    // He has changed it, or has said the same once more over the AI's «неверно»; on a lesson as well.
    for (const his of [entry(after, "teacher", "changed"), entry(after, "teacher", "reaffirmed"), entry(after, "lesson_teacher", "changed")]) {
      assert.equal(isCorrection(mark, [his, entry(after, "homework_check", "downgrade_blocked")]), true);
    }
    // The mark that is on the screen has not been written yet.
    assert.equal(isCorrection(mark, [entry(after, "teacher", "changed", "GREEN")]), false);
  });

  it("in the caption, before when they were sent", () => {
    const hw = homework({ "1": "YELLOW", "2": "GREEN", "3": null });
    const labels = photoGalleryGroups(hw.photoGallery, null, texts, () => "D", { corrected: new Set(["old"]) }).map((group) => group.label);
    assert.deepEqual(labels, ["Проверил ИИ · отправлены D", "Проверили ИИ и учитель · отправлены D"]);
  });
});

describe("review: the photos sent last come first (test people, rounds 6 – 10)", () => {
  const msk = fixedOffsetZone(180);
  const texts = { ...getDictionary("ru").student.photos.gallery, ...getMobileDictionary("ru").teacher.review };
  const sent = (moments: Record<string, string>, extra: Partial<Parameters<typeof gallery>[0]> = {}) => {
    const ids = Object.keys(moments);
    const photos = ids.map((fileId) => ({ fileId, originalName: `${fileId}.jpg`, createdAt: moments[fileId]! })) as unknown as TeacherHomeworkAssignment["photos"];
    return assignment("a", { "1": null, "2": null }, { photos, photoGallery: gallery({ pending: ids, ...extra }) });
  };
  const order = (hw: TeacherHomeworkAssignment) => galleryPhotos(orderedGallery(hw)).map((photo) => photo.fileId);
  const groupsOf = (hw: TeacherHomeworkAssignment) =>
    photoGalleryGroups(orderedGallery(hw), null, texts, () => "D", { attached: attachedPhotos(hw), earlier: sentEarlierCount(hw, msk) }).map((group) => [group.label, group.folded, group.start, group.photos.map((photo) => photo.fileId)]);
  // Two pages of Friday, one of Saturday, and the sheet of today: the last of them all.
  const pages = { a1: "2026-11-13T10:00:00.000Z", a2: "2026-11-13T10:04:00.000Z", b: "2026-11-14T10:00:00.000Z", today: "2026-11-16T08:00:00.000Z" };

  it("the new sheet stands alone, what came on earlier days is a fold under it", () => {
    const hw = sent(pages);
    assert.deepEqual(order(hw), ["today", "b", "a1", "a2"]);
    assert.deepEqual(groupsOf(hw), [
      ["ИИ не проверил · фото D", false, 0, ["today"]],
      ["Сдано раньше (3)", true, 1, ["b", "a1", "a2"]],
    ]);
  });

  it("the pages of one hand-in keep their order, and a later one of the same day goes before them", () => {
    const hw = sent({ p1: "2026-11-16T07:00:00.000Z", p2: "2026-11-16T07:03:00.000Z", p3: "2026-11-16T07:10:00.000Z", more: "2026-11-16T09:00:00.000Z" });
    assert.deepEqual(groupsOf(hw), [["ИИ не проверил · фото D", false, 0, ["more", "p1", "p2", "p3"]]]);
  });

  it("marked by the teacher they are one group; of an unknown time they stay as they came", () => {
    const marked = sent(pages, { reviewedAt: "2026-11-16T09:00:00.000Z" });
    assert.deepEqual(groupsOf(marked), [["Проверены учителем · D", false, 0, ["today", "b", "a1", "a2"]]]);
    const unknown = { ...sent(pages), photos: [] };
    assert.deepEqual([order(unknown), sentEarlierCount(unknown, msk)], [["a1", "a2", "b", "today"], 0]);
  });

  it("the window of a number begins with it, and the page and the viewer count alike", () => {
    const old = { ...check("old", "DONE", { "1": "INCORRECT" }), photos: [{ fileId: "x", originalName: "x.jpg" }] } as TeacherHomeworkCheck;
    const hw = { ...sent(pages, { checked: { old: ["x"] } }), checks: [old] };
    assert.deepEqual(numberPhotos(hw, "1").map((photo) => photo.fileId), ["today", "b", "a1", "a2", "x"]);
    assert.deepEqual(numberPhotos(hw, "2").map((photo) => photo.fileId), ["today", "b", "a1", "a2"]);
    const shown = galleryPhotos(orderedGallery(hw)).map((photo) => photo.fileId);
    for (const [, , start, ids] of groupsOf(hw)) assert.deepEqual(shown.slice(start as number, (start as number) + (ids as string[]).length), ids);
  });
});

describe("review: which homework «на проверку» of the overview is about (round 10)", () => {
  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const waits = assignment("waits", { "1": "GREEN", "2": null }, { checks: [check("c", "DONE", { "2": "UNCERTAIN" })], photoGallery: gallery({ checked: { c: ["f"] } }) });
  const overdue = assignment("overdue", { "3": "RED" }, { deadlineAt: "2026-11-14T20:59:00.000Z" });
  const photos = assignment("photos", { "4": null }, { photoGallery: gallery({ pending: ["p"] }) });
  const doubted = assignment("doubted", { "5": "RED" }, { checks: [check("d", "DONE", { "5": "UNCERTAIN" })] });
  const find = (list: TeacherHomeworkAssignment[], doubts: ReadonlyMap<string, ReadonlySet<string>> = new Map()) => waitingHomework(list, list.map((hw) => hw.id), doubts, now);

  it("the first with numbers that wait, past the overdue ones; else the first with photos nobody has looked at", () => {
    assert.equal(find([overdue, photos, waits]), "waits");
    assert.equal(find([overdue, photos]), "photos");
    // A red number of before the check waits only while its doubt is open, and the history says so.
    assert.equal(find([overdue, doubted, waits]), "waits");
    assert.equal(find([overdue, doubted, waits], new Map([["doubted", new Set(["n5"])]])), "doubted");
  });

  it("nothing of the homeworks waits — what does is a number of a lesson: the top of the page", () => {
    assert.equal(find([overdue]), null);
    // The AI is reading them: it is not his turn.
    const running = { ...check("r", "CHECKING"), photos: [{ fileId: "p", originalName: "p.jpg" }] } as TeacherHomeworkCheck;
    assert.equal(find([overdue, { ...photos, checks: [running] }]), null);
    // What is done stands under its fold and is not looked through.
    assert.equal(waitingHomework([waits], [], new Map(), now), null);
  });
});

describe("what «ДЗ» opens on from «на проверку» of the overview (round 10)", () => {
  it("a homework while one of its numbers waits; the top, where the way to the lesson stands, when all of them are of a lesson", () => {
    assert.equal(waitingPlace({ review: 1, lessonReview: null }), "homework");
    assert.equal(waitingPlace({ review: 3, lessonReview: { count: 2 } }), "homework");
    assert.equal(waitingPlace({ review: 2, lessonReview: { count: 2 } }), "top");
  });

  it("is laid down for one student and taken once", () => {
    handWaiting("a", "top");
    assert.deepEqual([peekWaiting("b"), peekWaiting("a"), takeWaiting("a"), takeWaiting("a")], [null, "top", "top", null]);
  });
});

describe("review: beside «просрочено» it is said that the work was sent (round 10)", () => {
  const now = Date.parse("2026-11-16T09:00:00.000Z");
  const read = (hw: TeacherHomeworkAssignment, locale: "ru" | "en" = "ru") => {
    const { aside, arrived, attention } = reviewSummary(hw, now, locale, getDictionary(locale), getMobileDictionary(locale), fixedOffsetZone(180));
    return [aside?.kind, aside?.text, arrived, attention];
  };
  const hw = (statuses: Record<string, HomeworkNumberStatus | null>, photoAt: string, reviewedAt: string | null = "2026-11-16T08:00:00.000Z") =>
    assignment("a", statuses, {
      deadlineAt: "2026-11-15T20:59:00.000Z",
      photos: [{ fileId: "f", originalName: "f.jpg", createdAt: photoAt }] as unknown as TeacherHomeworkAssignment["photos"],
      photoGallery: { ...gallery({ pending: ["f"], reviewedAt }), newestAt: photoAt },
    });
  const marked = { "1": "GREEN", "2": "RED" } as const;

  it("every number is marked and one is red: in time or late, and on which day", () => {
    assert.deepEqual(read(hw(marked, "2026-11-15T14:31:00.000Z")), ["photos", "сдано в срок, вчера", null, true]);
    assert.deepEqual(read(hw(marked, "2026-11-16T07:00:00.000Z")), ["photos", "сдано после срока, сегодня", null, true]);
    assert.deepEqual(read(hw(marked, "2026-11-15T14:31:00.000Z"), "en"), ["photos", "handed in on time, yesterday", null, true]);
  });

  it("while a number has no mark, or the photos wait for him, it is what it was", () => {
    assert.deepEqual(read(hw({ "1": "GREEN", "2": null }, "2026-11-15T14:31:00.000Z")).slice(0, 2), ["unmarked", "без отметки · 1 номер"]);
    assert.equal(read(hw(marked, "2026-11-15T14:31:00.000Z", null))[0], "waiting");
    // Before the deadline the day of the photos is enough; nothing was sent — so it says.
    assert.equal(read({ ...hw(marked, "2026-11-15T14:31:00.000Z"), deadlineAt: "2026-11-18T20:59:00.000Z" })[1], "фото вчера, 17:31");
    assert.equal(read(assignment("a", marked, { deadlineAt: "2026-11-15T20:59:00.000Z" }))[1], "фото нет");
  });
});

describe("review: what a visit remembers of a homework", () => {
  const open = (hw: TeacherHomeworkAssignment, touched = false) => [{ assignment: hw, doubts: new Set<string>(), touched }];

  it("a number that stood as a row stays one; a later one joins, none leaves", () => {
    const photos = { photoGallery: gallery({ pending: ["p1"] }) };
    const first = rememberHomeworks(NOTHING_SEEN, open(assignment("a", { "1": "RED", "2": null, "3": "GREEN" }, photos)));
    assert.deepEqual(first.a.rows, ["n1", "n2"]);
    const marked = rememberHomeworks(first, open(assignment("a", { "1": "GREEN", "2": null, "3": "GREEN" }, photos), true));
    assert.equal(marked, first, "nothing new: the same object, or every render would start another one");
    const more = rememberHomeworks(first, open(assignment("a", { "1": "GREEN", "2": null, "3": "RED" }, photos), true));
    assert.deepEqual(more.a.rows, ["n1", "n2", "n3"]);
  });

  it("the line about the marks of earlier work stays when the first number is marked", () => {
    const before = rememberHomeworks(NOTHING_SEEN, open(assignment("a", { "1": "RED", "2": null })));
    assert.equal(before.a.oldMarks, true);
    assert.equal(rememberHomeworks(before, open(assignment("a", { "1": "RED", "2": "GREEN" }), true)).a.oldMarks, true);
    // Marks made here are no earlier work; nor are those of a homework whose photos are here.
    assert.equal(rememberHomeworks(NOTHING_SEEN, open(assignment("a", { "1": "RED" }), true)).a.oldMarks, false);
    assert.equal(rememberHomeworks(NOTHING_SEEN, open(assignment("a", { "1": "RED" }, { photoGallery: gallery({ pending: ["p1"] }) }))).a.oldMarks, false);
  });

  it("photos nobody had looked at are remembered after the mark that has closed them", () => {
    const sent = (reviewedAt: string | null) => assignment("a", { "1": "RED" }, { photoGallery: gallery({ pending: ["p1"], reviewedAt }) });
    const first = rememberHomeworks(NOTHING_SEEN, open(sent(null)));
    assert.equal(first.a.unseen, true);
    assert.equal(rememberHomeworks(first, open(sent("2026-11-16T09:00:00.000Z"))).a.unseen, true);
    assert.equal(rememberHomeworks(NOTHING_SEEN, open(sent("2026-11-16T09:00:00.000Z"))).a.unseen, false);
  });
});

describe("review: «Дальше» through the red numbers of photos nobody had looked at", () => {
  const photos = { photoGallery: gallery({ pending: ["p1"] }) };
  const polina = assignment("a", { "204": "RED", "207": "RED", "210": "GREEN", "212": null }, photos);
  const next = (hw: TeacherHomeworkAssignment, id: string, round: Parameters<typeof nextToMark>[3]) => nextToMark(hw, id, new Set(), round)?.number ?? null;

  it("first those without a mark, then the red ones, each once; solved ones never", () => {
    assert.equal(next(polina, "n204", { unseen: true }), "212");
    const marked = applyStatuses(polina, { n212: "GREEN" });
    assert.equal(next(marked, "n212", { unseen: true, done: new Set(["n212"]) }), "204", "round the end");
    assert.equal(next(marked, "n204", { unseen: true, done: new Set(["n212", "n204"]) }), "207");
    // Marked red once more, or left as it was after «Дальше» had led there: it is done with.
    assert.equal(next(marked, "n207", { unseen: true, done: new Set(["n212", "n204", "n207"]) }), null);
  });

  it("as before when the photos had been looked at, and where there are none", () => {
    const marked = applyStatuses(polina, { n212: "GREEN" });
    assert.equal(next(marked, "n204", { unseen: false }), null);
    assert.equal(next({ ...marked, photoGallery: gallery({}) }, "n204", { unseen: true }), null);
  });
});

describe("assign: what a number says before it is given twice", () => {
  const now = Date.parse("2026-12-27T13:30:00.000Z");
  const hw = (statuses: Record<string, HomeworkNumberStatus | null>, deadlineAt: string | null) => assignment("a", statuses, { deadlineAt });

  it("finds it in a homework that is over and not done; the latest deadline of several", () => {
    const found = unfinishedHomeworkNumbers(
      [
        hw({ "118": "RED", "120": null, "124": "GREEN" }, "2026-12-25T17:00:00.000Z"),
        hw({ "118": "RED" }, "2026-12-20T17:00:00.000Z"),
        // Done, or still ahead: `inHomeworkUntil` speaks of that one.
        hw({ "130": "YELLOW" }, "2026-12-20T17:00:00.000Z"),
        hw({ "131": null }, "2027-01-02T17:00:00.000Z"),
      ],
      now,
    );
    const over = { until: "2026-12-25T17:00:00.000Z", sent: false };
    assert.deepEqual([...found], [["n118", over], ["n120", over]]);
  });

  it("a homework without a deadline is named without a date, unless another one has it", () => {
    assert.deepEqual([...unfinishedHomeworkNumbers([hw({ "1": null, "2": null }, null), hw({ "2": "RED" }, "2026-12-25T17:00:00.000Z")], now)], [["n1", { until: null, sent: false }], ["n2", { until: "2026-12-25T17:00:00.000Z", sent: false }]]);
  });

  it("the sheet of the topics counts what is «не решено», not what is unmarked", () => {
    const topic = { numbers: [{ status: "RED" }, { status: "RED" }, { status: null }, { status: "GREEN" }] } as AssignBoardTopic;
    assert.equal(unsolvedCount(topic), 2);
  });
});

describe("the student beside the list", () => {
  it("is asked about the lesson he is at first; a lesson without a time stands last", () => {
    const lesson = (id: string, startsAt: string | null) => ({ id, startsAt });
    const lessons = [lesson("none", null), lesson("tomorrow", "2026-12-28T14:00:00.000Z"), lesson("on", "2026-12-27T13:00:00.000Z"), lesson("today", "2026-12-27T17:00:00.000Z"), lesson("none2", null)];
    assert.deepEqual(lessonsForSummary(lessons, ({ id }) => id === "on").map(({ id }) => id), ["on", "today", "tomorrow", "none", "none2"]);
  });
});

describe("about: the note stays in sight when the window changes", () => {
  it("its card stands whole above the dock; one higher than the room is shown from its top", () => {
    const room = { top: 130, bottom: 730 };
    assert.equal(offsetToShow({ y: 1500, height: 200 }, room, 12), 130 + 1500 + 200 + 12 - 730);
    assert.equal(offsetToShow({ y: 100, height: 200 }, room, 12), 0, "it is there already");
    assert.equal(offsetToShow({ y: 1500, height: 900 }, room, 12), 1488);
  });
});
