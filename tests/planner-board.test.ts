// Lesson board: set parts, the class rows and their one signal, the action of the moment, the finish dialog, schedule
// timers, handout names (05 §1.3, §4.8, §5.3; 95-sync-lessons §2.3, §2.4, §7), move, results before the start, leaders
// line, whiteboard button, «+ Добавить номер» topics, attendance grace (93-sync-lessons §2.7).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { LessonBoardItem, LessonBoardModel, LessonBoardParticipant, LessonBoardSubmission } from "@/api/types";
import {
  joinRequestRows,
  joinStep,
  joinWaiting,
  addPickerTopics,
  aiPickModes,
  aiPickRequest,
  availableNumbers,
  awaitsMark,
  boardChoice,
  boardSignal,
  canAddToParticipant,
  canAiPick,
  canMove,
  classOverviewOf,
  classTopic,
  finishDialogLines,
  hasScheduleMovedOn,
  homeworkTooEarly,
  isDrawnSignal,
  itemAttention,
  openedForSolution,
  leadersLine,
  lessonStateAction,
  moveReady,
  markParticipantPending,
  minutesAgo,
  needsSchedule,
  nextToMark,
  nextScheduleRefreshDelay,
  normalizeAddCount,
  numberOnPress,
  opensFacts,
  patchBoardItem,
  patchParticipant,
  presenceLine,
  replaceParticipantItems,
  resultsHidden,
  scheduledStatus,
  setIdsOf,
  showsAttendance,
  showsJoinRequests,
  showsResultToggle,
  showsWhiteboardButton,
  shownAttendance,
  spentByItem,
  splitParts,
  steadyBodyHeight,
  whiteboardOpensAt,
  withAttendance,
  withLeader,
  withNumber,
  withNumbers,
  withArrivals,
  withoutAnsweredJoins,
  withoutJoinRequest,
  withoutLeader,
  withoutNumber,
  unseenSolution,
  withPendingMarks,
  withSeen,
  isSolvedBefore,
} from "@/screens/planner/lessons/board-logic";
import { topicOfSet } from "@/domain/topic-of-set";
import { handoutFileId, handoutFileName } from "@/components/lessons/handout-file";
import { fixedOffsetZone, parseLocalDateTimeInput, toLocalDateTimeInput } from "@/domain/time-zone";

const START = Date.parse("2026-11-16T14:00:00.000Z");
const MINUTE = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

function submission(submittedAt: number, patch: Partial<LessonBoardSubmission> = {}): LessonBoardSubmission {
  return {
    status: "DONE",
    verdict: "CORRECT",
    submittedAt: iso(submittedAt),
    checkedAt: iso(submittedAt + 8000),
    injectionSuspected: false,
    injectionNote: null,
    photoFileIds: [],
    recognizedAnswer: null,
    aiComment: null,
    confidence: null,
    errorNote: null,
    checkSkipped: false,
    ...patch,
  };
}

function item(id: string, patch: Partial<LessonBoardItem> = {}): LessonBoardItem {
  return {
    id,
    homeworkNumberId: `num_${id}`,
    number: id,
    conditionLatex: null,
    reason: "NEW",
    minutes: null,
    comment: null,
    isExtra: false,
    result: null,
    createdAt: iso(START - 2 * MINUTE),
    markedAt: null,
    topicTitle: "Тема",
    studentStatus: null,
    submission: null,
    answerLatex: null,
    inHomeworkUntil: null,
    ...patch,
  };
}

function board(patch: Partial<LessonBoardModel> = {}): LessonBoardModel {
  return {
    serverNow: iso(START),
    id: "les",
    title: "Урок",
    autoTitle: false,
    nameNearTime: "Урок",
    kind: "LESSON",
    status: "ACTIVE",
    startsAt: iso(START),
    createdAt: iso(START - 24 * 60 * MINUTE),
    finishedAt: null,
    durationMinutes: 90,
    isOpen: false,
    capacity: null,
    hasTeacher: true,
    joinRequests: [],
    leaders: [{ id: "t1", name: "Анна" }],
    manage: { canDelete: true, leave: null, primaryName: "Анна", hasNumbers: true },
    leaderControl: null,
    participants: [
      {
        id: "p1",
        studentId: "s1",
        studentName: "Артём",
        speed: null,
        planSummary: "…",
        planGeneratedAt: iso(START - MINUTE),
        planError: "plan-error:failed",
        createdAt: iso(START - 2 * MINUTE),
        planRequestedAt: iso(START - 2 * MINUTE),
        joinedAt: null,
        attendance: "UNKNOWN",
        items: [item("1"), item("2", { isExtra: true })],
        editedAfterPlan: false,
        inHomeworkUntil: {},
        aiByNoteOnly: false,
      },
      {
        id: "p2",
        studentId: "s2",
        studentName: "Полина",
        speed: null,
        planSummary: null,
        planGeneratedAt: null,
        planError: null,
        createdAt: iso(START),
        planRequestedAt: iso(START),
        joinedAt: null,
        attendance: "UNKNOWN",
        items: [],
        editedAfterPlan: false,
        inHomeworkUntil: {},
        aiByNoteOnly: false,
      },
    ],
    aiAvailable: true,
    idleWarnMinutes: 8,
    idleAlertMinutes: 15,
    signature: "",
    boardPdfUntil: null,
    call: null,
    ...patch,
  };
}

test("set parts and the id lists of a save", () => {
  const items = [item("1"), item("2", { isExtra: true }), item("3"), item("4", { isExtra: true })];
  const parts = splitParts(items);
  assert.deepEqual(parts.main.map((entry) => entry.id), ["1", "3"]);
  assert.deepEqual(parts.extra.map((entry) => entry.id), ["2", "4"]);
  const ids = setIdsOf(items);
  assert.deepEqual(ids, { mainIds: ["num_1", "num_3"], extraIds: ["num_2", "num_4"] });
  assert.deepEqual(withoutNumber(ids, "num_3"), { mainIds: ["num_1"], extraIds: ["num_2", "num_4"] });
  assert.deepEqual(withoutNumber(ids, "num_4"), { mainIds: ["num_1", "num_3"], extraIds: ["num_2"] });
  assert.deepEqual(withNumber(ids, "num_9", false), { mainIds: ["num_1", "num_3", "num_9"], extraIds: ["num_2", "num_4"] });
  assert.deepEqual(withNumber(ids, "num_9", true), { mainIds: ["num_1", "num_3"], extraIds: ["num_2", "num_4", "num_9"] });
});

test("availableNumbers: the numbers of a topic that are not in the set yet", () => {
  const topic = { topicId: "t", topicTitle: "T", numbers: [{ id: "a", number: "1" }, { id: "b", number: "2" }, { id: "c", number: "3" }] };
  assert.deepEqual(availableNumbers(topic, ["b"]).map((entry) => entry.id), ["a", "c"]);
  assert.deepEqual(availableNumbers(undefined, []), []);
});

test("cache patches touch only the addressed participant / item", () => {
  const source = board();
  const replaced = replaceParticipantItems(source, "p1", [item("9")]);
  assert.deepEqual(replaced.participants[0]?.items.map((entry) => entry.id), ["9"]);
  assert.equal(replaced.participants[1], source.participants[1]);

  const patched = patchBoardItem(source, "p1", "2", { result: "SOLVED", studentStatus: "GREEN" });
  assert.equal(patched.participants[0]?.items[1]?.result, "SOLVED");
  assert.equal(patched.participants[0]?.items[1]?.studentStatus, "GREEN");
  assert.equal(patched.participants[0]?.items[0]?.result, null);

  const pending = markParticipantPending(source, "p1");
  assert.equal(pending.participants[0]?.planGeneratedAt, null);
  assert.equal(pending.participants[0]?.planError, null);
  // The set and the summary stay until the new plan arrives.
  assert.equal(pending.participants[0]?.items.length, 2);
  assert.equal(pending.participants[0]?.planSummary, "…");
});

/** A participant of the running lesson; in class from the first minute unless said otherwise. */
function student(patch: Partial<LessonBoardParticipant> = {}): LessonBoardParticipant {
  return { ...board().participants[0]!, planError: null, joinedAt: iso(START + MINUTE), attendance: "PRESENT", items: [], ...patch };
}
const READY = { pending: false, stale: false, failed: false };
const at25 = START + 25 * MINUTE;

test("boardSignal: the plan first, then the one thing that asks for the teacher", () => {
  const lesson = board();
  const idle = student({ items: [item("1")] });
  assert.deepEqual(boardSignal(student(), { ...READY, failed: true }, lesson, at25), { kind: "planFailed" });
  assert.deepEqual(boardSignal(student(), { ...READY, stale: true }, lesson, at25), { kind: "planFailed" });
  // An edit that changed nothing, or was lost: the numbers are there, and what he does with them is what the row says.
  assert.deepEqual(boardSignal(idle, { ...READY, failed: true }, lesson, at25), { kind: "idleAlert", minutes: 24 });
  assert.deepEqual(boardSignal(idle, { ...READY, stale: true }, lesson, START + 5 * MINUTE), { kind: "noSubmissions" });
  assert.deepEqual(boardSignal(idle, { ...READY, pending: true }, lesson, at25), { kind: "planPending" });
  // Silence counts from the entry at minute 1; 15 minutes are the alarm.
  assert.deepEqual(boardSignal(idle, READY, lesson, at25), { kind: "idleAlert", minutes: 24 });
  assert.deepEqual(boardSignal(idle, READY, lesson, START + 10 * MINUTE), { kind: "idleWarn", minutes: 9 });
  assert.deepEqual(boardSignal(idle, READY, lesson, START + 5 * MINUTE), { kind: "noSubmissions" });
  // A solution without a mark outranks the silence and never disappears.
  const waiting = student({ items: [item("1", { submission: submission(START + 3 * MINUTE, { verdict: "UNCERTAIN", checkSkipped: true }) }), item("2")] });
  assert.deepEqual(boardSignal(waiting, READY, lesson, at25), { kind: "awaiting", count: 1, urgent: true });
  // In class without numbers: the move is the teacher's, not idleness.
  assert.deepEqual(boardSignal(student(), READY, lesson, at25), { kind: "noNumbers" });
  // Let in a minute ago and not here yet — the same; after a while «не в классе» is stronger.
  const letIn = student({ joinedAt: null, attendance: "UNKNOWN", createdAt: iso(at25 - MINUTE) });
  assert.deepEqual(boardSignal(letIn, READY, lesson, at25), { kind: "noNumbers" });
  assert.deepEqual(boardSignal(letIn, { ...READY, pending: true }, lesson, at25), { kind: "planPending" });
  assert.equal(boardSignal({ ...letIn, createdAt: iso(START) }, READY, lesson, at25)?.kind, "idleAlert");
  assert.equal(boardSignal({ ...letIn, attendance: "ABSENT" }, READY, lesson, at25)?.kind, "away");
  // Solved everything: nothing to hand in, no alarm.
  assert.deepEqual(boardSignal(student({ items: [item("1", { result: "SOLVED" })] }), READY, lesson, at25), { kind: "allMarked" });
  // The teacher said himself that the student is not here.
  assert.deepEqual(boardSignal(student({ joinedAt: null, attendance: "EXCUSED", items: [item("1")] }), READY, lesson, at25), { kind: "away", attendance: "EXCUSED" });
});

test("boardSignal: after the end by schedule nobody is idle; before the lesson there is nothing to say", () => {
  const idle = student({ items: [item("1")] });
  assert.deepEqual(boardSignal(idle, READY, board(), START + 95 * MINUTE), { kind: "noSubmissions" });
  assert.equal(boardSignal(idle, READY, board({ status: "PLANNED" }), START - 60 * MINUTE), null);
  // Finished: how much is solved, spoken only — the figure is on the right of the row.
  const finished = boardSignal(student({ items: [item("1", { result: "PARTIAL" }), item("2", { result: "SKIPPED" })] }), READY, board({ status: "FINISHED" }), START + 200 * MINUTE);
  assert.deepEqual(finished, { kind: "solved", solved: 1, total: 2 });
  assert.equal(isDrawnSignal(finished), false);
  // One participant is told the same words as a row of a class.
  const one = board({ participants: [idle] });
  assert.deepEqual(classOverviewOf(one.participants, one, at25).rows[0]?.signal, boardSignal(idle, READY, one, at25));
});

test("isDrawnSignal: only what needs the teacher is a line of the row", () => {
  const drawn = [{ kind: "planFailed" }, { kind: "idleAlert", minutes: 20 }, { kind: "idleWarn", minutes: 9 }, { kind: "awaiting", count: 1, urgent: false }, { kind: "noNumbers" }] as const;
  for (const signal of drawn) assert.equal(isDrawnSignal(signal), true, signal.kind);
  const spoken = [{ kind: "planPending" }, { kind: "checking", count: 1 }, { kind: "allMarked" }, { kind: "submittedMarked" }, { kind: "noSubmissions" }, { kind: "away", attendance: "ABSENT" }, null] as const;
  for (const signal of spoken) assert.equal(isDrawnSignal(signal), false, signal?.kind ?? "null");
});

test("classOverviewOf: one order for the whole lesson, the server's; a late student is not «25 минут не в классе»", () => {
  const model = board({
    participants: [
      student({ id: "busy", studentName: "Артём", items: [item("1", { result: "SOLVED", submission: submission(START + 20 * MINUTE) }), item("2")] }),
      student({ id: "waits", studentName: "Полина", items: [item("3", { submission: submission(START + 20 * MINUTE, { verdict: "UNCERTAIN" }) })] }),
      student({ id: "silent", studentName: "Кирилл", items: [item("4")] }),
      student({ id: "late", studentName: "Мария", joinedAt: null, attendance: "UNKNOWN", createdAt: iso(START + 20 * MINUTE), items: [item("5", { createdAt: iso(START + 21 * MINUTE) })] }),
    ],
  });
  const overview = classOverviewOf(model.participants, model, at25);
  // Two of them need the teacher, and nobody changes his place for that — nor when the marks are made, nor when the lesson is over.
  const order = ["busy", "waits", "silent", "late"];
  assert.deepEqual(overview.rows.map((row) => row.id), order);
  assert.deepEqual(overview.rows.map((row) => row.signal?.kind), ["submittedMarked", "awaiting", "idleAlert", "noSubmissions"]);
  for (const [status, now] of [["PLANNED", START - MINUTE], ["ACTIVE", START + 60 * MINUTE], ["FINISHED", START + 200 * MINUTE]] as const) {
    assert.deepEqual(classOverviewOf(model.participants, { ...model, status }, now).rows.map((row) => row.id), order, status);
  }
  assert.deepEqual([overview.total, overview.marked, overview.awaiting], [5, 1, 1]);
  assert.equal(overview.rows.find((row) => row.id === "late")?.signal?.kind, "noSubmissions");
});

test("the numbers given to a student who is not here do not count his absence anew (Игорь, round 8)", () => {
  const lesson = board();
  const given = (at: number) => [item("1", { createdAt: iso(START + at * MINUTE) }), item("2", { createdAt: iso(START + at * MINUTE) })];
  const absent = (items: LessonBoardItem[], from = START) => student({ joinedAt: null, attendance: "UNKNOWN", createdAt: iso(from), items });
  const said = (who: LessonBoardParticipant, minute: number) => boardSignal(who, READY, lesson, START + minute * MINUTE);
  assert.deepEqual(said(absent([]), 12), { kind: "idleWarn", minutes: 12 });
  assert.deepEqual(said(absent(given(12)), 12), { kind: "idleWarn", minutes: 12 }, "the set has just come");
  assert.deepEqual(said(absent(given(12)), 16), { kind: "idleAlert", minutes: 16 });
  // His row and his sheet read the same overview.
  assert.deepEqual(classOverviewOf([absent(given(12))], lesson, START + 12 * MINUTE).rows[0]?.signal, { kind: "idleWarn", minutes: 12 });
  // Let in late: from then on, whatever he is given and when.
  assert.deepEqual(said(absent(given(18), START + 10 * MINUTE), 19), { kind: "idleWarn", minutes: 9 });
  // Who is here had nothing to hand in before the numbers came: his silence is counted from them, as on the site.
  assert.deepEqual(said(student({ items: given(12) }), 16), { kind: "noSubmissions" });
  assert.deepEqual(said(student({ items: given(5) }), 16), { kind: "idleWarn", minutes: 11 });
});

test("redoOnly: his silence is «без пересдачи» only while every number he can hand in is a red one", () => {
  const lesson = board();
  const redoOf = (...items: LessonBoardItem[]) => classOverviewOf([student({ items })], lesson, at25).rows[0]!.redoOnly;
  const red = item("3", { result: "NOT_SOLVED", markedAt: iso(START + 5 * MINUTE), submission: submission(START + 4 * MINUTE, { verdict: "INCORRECT" }) });
  // 3/3 marked, one of them red.
  assert.equal(redoOf(item("1", { result: "SOLVED" }), item("2", { result: "PARTIAL" }), red), true);
  // A number he has never handed in is there again: the site's «без сдач».
  assert.equal(redoOf(red, item("4")), false);
  // The extra part opens once the main one is done, and then it counts.
  assert.equal(redoOf(red, item("4", { isExtra: true })), true);
  assert.equal(redoOf(item("1", { result: "SOLVED" }), item("4", { isExtra: true }), item("5", { isExtra: true, result: "NOT_SOLVED" })), false);
  // Nothing left, or the new photo is on its way: it is not his move.
  assert.equal(redoOf(item("1", { result: "SOLVED" })), false);
  assert.equal(redoOf({ ...red, submission: submission(START + 20 * MINUTE, { status: "CHECKING", verdict: null }) }), false);
});

test("unseenSolution: over, «не решил», the check could not read it, and this device has not shown it", () => {
  const at = START + 30 * MINUTE;
  const red = (patch: Partial<LessonBoardSubmission>) => item("207", { result: "NOT_SOLVED", submission: submission(at, patch) });
  const unread = red({ verdict: "UNCERTAIN" });
  assert.equal(unseenSolution(unread, "FINISHED", {}), true);
  assert.equal(unseenSolution(red({ status: "FAILED", verdict: null }), "FINISHED", {}), true);
  // While the lesson runs it waits for a mark, and that is said already.
  assert.equal(unseenSolution(unread, "ACTIVE", {}), false);
  // Judged by the AI, solved after all, never handed in.
  assert.equal(unseenSolution(red({ verdict: "INCORRECT" }), "FINISHED", {}), false);
  assert.equal(unseenSolution({ ...unread, result: "SOLVED" }, "FINISHED", {}), false);
  assert.equal(unseenSolution({ ...unread, submission: null }, "FINISHED", {}), false);
  // What the closing leaves without a mark can only have been marked by a person.
  assert.equal(unseenSolution(red({ verdict: "UNCERTAIN", checkSkipped: true }), "FINISHED", {}), false);
  assert.equal(unseenSolution(red({ verdict: "UNCERTAIN", injectionSuspected: true }), "FINISHED", {}), false);
  // Shown once — but a new photo of the same number is new.
  const seen = withSeen({}, { "207": iso(at) });
  assert.equal(unseenSolution(unread, "FINISHED", seen), false);
  assert.equal(unseenSolution({ ...unread, submission: { ...unread.submission!, submittedAt: iso(at + MINUTE) } }, "FINISHED", seen), true);
  assert.equal(withSeen(seen, { "207": iso(at) }), seen, "nothing new — nothing is written");
});

test("boardSignal: «1 новое решение» of a lesson that is over, before «решено 2 из 3»", () => {
  const over = board({ status: "FINISHED" });
  const pupil = student({ items: [item("1", { result: "SOLVED" }), item("207", { result: "NOT_SOLVED", submission: submission(at25, { verdict: "UNCERTAIN" }) })] });
  const signal = boardSignal(pupil, READY, over, START + 200 * MINUTE);
  assert.deepEqual(signal, { kind: "unseen", count: 1 });
  assert.equal(isDrawnSignal(signal), true);
  assert.deepEqual(boardSignal(pupil, READY, over, START + 200 * MINUTE, { "207": iso(at25) }), { kind: "solved", solved: 1, total: 2 });
});

test("unseenSolution, while the lesson runs: handed in again after a look, and the AI has made it red once more", () => {
  const first = START + 20 * MINUTE;
  const again = START + 24 * MINUTE;
  const red = (at: number, patch: Partial<LessonBoardSubmission> = {}) => item("312", { result: "NOT_SOLVED", submission: submission(at, { verdict: "INCORRECT", ...patch }) });
  // The first red of the AI: nobody has looked at this number yet, and it is not raised.
  assert.equal(unseenSolution(red(first), "ACTIVE", {}), false);
  assert.equal(unseenSolution(red(first), "ACTIVE", { "207": iso(first) }), false, "a look at another number is not a look at this one");
  const seen = withSeen({}, { "312": iso(first) });
  assert.equal(unseenSolution(red(first), "ACTIVE", seen), false);
  assert.equal(unseenSolution(red(again), "ACTIVE", seen), true);
  // It stays so when the lesson is over: the end of the lesson is no look.
  assert.equal(unseenSolution(red(again), "FINISHED", seen), true);
  assert.equal(unseenSolution(red(again), "PLANNED", seen), false);
  // The check is on its way (the row spins), or has not read it: then the mark is off, and that is another signal.
  assert.equal(unseenSolution(red(again, { status: "CHECKING", verdict: null }), "ACTIVE", seen), false);
  assert.equal(unseenSolution({ ...red(again, { verdict: "UNCERTAIN" }), result: null }, "ACTIVE", seen), false);
  // Looked at again, or marked again: `useNoteSeen` writes this very solution down.
  assert.equal(unseenSolution(red(again), "ACTIVE", withSeen(seen, { "312": iso(again) })), false);
});

test("boardSignal, while the lesson runs: what waits for a mark and a red silence come before a new solution, a yellow silence after it", () => {
  const again = item("312", { result: "NOT_SOLVED", markedAt: iso(START + MINUTE), submission: submission(START + 2 * MINUTE, { verdict: "INCORRECT" }) });
  const seen = { "312": iso(START + MINUTE) };
  const kindAt = (minutes: number, ...more: LessonBoardItem[]) =>
    boardSignal(student({ joinedAt: iso(START), items: [again, ...more] }), READY, board({ idleWarnMinutes: 5, idleAlertMinutes: 15 }), START + minutes * MINUTE, seen)?.kind;
  assert.equal(kindAt(3), "unseen");
  assert.equal(kindAt(9), "unseen", "yellow by now");
  assert.equal(kindAt(20), "idleAlert");
  assert.equal(kindAt(3, item("313", { submission: submission(START + 2 * MINUTE, { verdict: "UNCERTAIN" }) })), "awaiting");
});

test("unseenSolution: handed in again after «не решила», and the AI has counted it — a first one it has counted is not raised (round 10)", () => {
  const first = START + 20 * MINUTE;
  const again = START + 24 * MINUTE;
  const counted = (result: "PARTIAL" | "SOLVED", patch: Partial<LessonBoardSubmission> = {}) =>
    item("010208", { result, submission: submission(again, { verdict: "CORRECT", ...patch }) });
  const seen = withSeen({}, { "010208": iso(first) });
  for (const result of ["PARTIAL", "SOLVED"] as const) {
    for (const status of ["ACTIVE", "FINISHED"] as const) {
      assert.equal(unseenSolution(counted(result), status, seen), true, `${result} ${status}`);
      assert.equal(unseenSolution(counted(result), status, {}), false, "nobody has looked at this number yet");
      assert.equal(unseenSolution(counted(result), status, withSeen(seen, { "010208": iso(again) })), false, "looked at, or marked");
    }
    assert.equal(unseenSolution(counted(result), "PLANNED", seen), false);
    assert.equal(unseenSolution(counted(result, { status: "CHECKING" }), "ACTIVE", seen), false);
  }
  assert.equal(unseenSolution({ ...counted("SOLVED"), result: "SKIPPED" }, "FINISHED", seen), false);
});

test("boardSignal: what waits for a mark comes before a new solution in a finished lesson too, and the signal has both (round 10)", () => {
  const again = item("010208", { result: "PARTIAL", markedAt: iso(START + 24 * MINUTE), submission: submission(START + 24 * MINUTE, { verdict: "INCORRECT" }) });
  const waits = (id: string) => item(id, { submission: submission(START + 2 * MINUTE, { verdict: "UNCERTAIN" }) });
  const seen = { "010208": iso(START + 20 * MINUTE) };
  const over = board({ status: "FINISHED" });
  const late = START + 200 * MINUTE;
  const both = boardSignal(student({ items: [waits("1"), waits("2"), again] }), READY, over, late, seen);
  assert.equal(both?.kind, "awaiting");
  assert.deepEqual(both?.kind === "awaiting" ? [both.count, both.unseen] : null, [2, 1]);
  const alone = boardSignal(student({ items: [waits("1")] }), READY, over, late, seen);
  assert.equal(alone?.kind === "awaiting" ? alone.unseen : 0, undefined);
  assert.deepEqual(boardSignal(student({ items: [again] }), READY, over, late, seen), { kind: "unseen", count: 1 });
});

test("numberOnPress: the number the row speaks of, else the one he was left on; the board chooses only at the first press", () => {
  const solved = item("1", { result: "SOLVED", submission: submission(START) });
  const plain = item("2");
  const waits = item("3", { submission: submission(START, { verdict: "UNCERTAIN" }) });
  const waitsToo = item("4", { submission: submission(START, { status: "FAILED", verdict: null }) });
  const open = (items: LessonBoardItem[], left: string | null, { lost = "", fresh = "" } = {}) =>
    numberOnPress(items, { left: left && `num_${left}`, isLost: (entry) => entry.id === lost, isUnseen: (entry) => entry.id === fresh })?.id ?? null;
  // Nothing calls: it stays where it was, though another number has no mark yet.
  assert.equal(open([solved, plain], "1"), "1");
  assert.equal(open([solved, plain], null), null);
  assert.equal(open([solved, plain], "gone"), null);
  // Something waits for a mark: that one, and of several the one he was left on.
  assert.equal(open([solved, plain, waits, waitsToo], "2"), "3");
  assert.equal(open([solved, plain, waits, waitsToo], "4"), "4");
  assert.equal(open([solved, plain, waits], null), "3");
  // A mark that was not saved before what waits, what waits before a new solution, which comes before the one he was left on.
  assert.equal(open([solved, plain, waits], "1", { fresh: "1" }), "3");
  assert.equal(open([solved, plain], "2", { fresh: "1" }), "1");
  assert.equal(open([solved, plain, waits], "3", { fresh: "1", lost: "2" }), "2");
});

test("joinStep: an answer waits, can be taken back until it is sent, and a refused one can be given again", () => {
  const approve = { type: "answer", decision: "approve" } as const;
  const waiting = joinStep({}, "r1", approve);
  assert.deepEqual(waiting, { r1: { phase: "waiting", decision: "approve" } });
  // A second press, of either button, changes nothing.
  assert.equal(joinStep(waiting, "r1", { type: "answer", decision: "decline" }), waiting);
  assert.deepEqual(joinStep(waiting, "r1", { type: "undo" }), {});
  const both = joinStep(waiting, "r2", { type: "answer", decision: "decline" });
  assert.deepEqual(joinWaiting(both), ["r1", "r2"]);
  const sending = joinStep(both, "r1", { type: "send" });
  assert.deepEqual(joinWaiting(sending), ["r2"]);
  // «Отменить» in the very moment the answer left, and a timer that comes twice.
  assert.equal(joinStep(sending, "r1", { type: "undo" }), sending);
  assert.equal(joinStep(sending, "r1", { type: "send" }), sending);
  assert.deepEqual(joinStep(sending, "r1", { type: "done", request: null }), { r2: { phase: "waiting", decision: "decline" } });
  // The page is in front: the answered request keeps its row, in its own place, until the teacher looks elsewhere.
  const [vera, zahar, mark] = ["r1", "r2", "r3"].map((id, at) => ({ id, studentId: `s${at}`, studentName: id, createdAt: iso(START + at * MINUTE) }));
  const done = joinStep(sending, "r1", { type: "done", request: vera! });
  assert.deepEqual(done.r1, { phase: "done", decision: "approve", request: vera });
  assert.deepEqual(joinRequestRows([zahar!, mark!], done).map((row) => row.id), ["r1", "r2", "r3"]);
  // The board has not been read again yet: once, not twice.
  assert.equal(joinRequestRows([vera!, zahar!], done).length, 2);
  assert.deepEqual(withoutAnsweredJoins(done), { r2: { phase: "waiting", decision: "decline" } });
  assert.equal(withoutAnsweredJoins(sending), sending);
  const refused = joinStep(sending, "r1", { type: "refused", error: "Мест больше нет." });
  assert.deepEqual(refused.r1, { phase: "refused", error: "Мест больше нет." });
  assert.deepEqual(joinStep(refused, "r1", approve).r1, { phase: "waiting", decision: "approve" });
  // Nothing to do for a request nobody has answered.
  assert.deepEqual(joinStep({}, "r1", { type: "send" }), {});
});

test("lessonStateAction: one action per state, none in the entry window", () => {
  assert.equal(lessonStateAction(board({ status: "PLANNED" }), START - 60 * MINUTE), "handout");
  assert.equal(lessonStateAction(board({ status: "PLANNED", startsAt: null }), START), "handout");
  // Open for work, the start still ahead: finishing now would be a cancellation.
  assert.equal(lessonStateAction(board(), START - 3 * MINUTE), null);
  assert.equal(lessonStateAction(board(), START), "finish");
  // …and through the 20 minutes after the end.
  assert.equal(lessonStateAction(board(), START + 109 * MINUTE), "finish");
  assert.equal(lessonStateAction(board(), START + 110 * MINUTE), null);
  assert.equal(lessonStateAction(board({ status: "FINISHED", participants: [student()] }), START + 200 * MINUTE), "homework");
  // Nobody came: there is nobody to give it to (round 10).
  assert.equal(lessonStateAction(board({ status: "FINISHED", participants: [] }), START + 200 * MINUTE), null);
});

test("finishDialogLines: whose work waits, what is written to whom, and what is not closed at all", () => {
  const lines = (participants: LessonBoardParticipant[], options = { clockLeft: null as number | null, hasCall: false }) => finishDialogLines(participants, options);
  const handedIn = (id: string, patch: Partial<LessonBoardSubmission>, result: LessonBoardItem["result"] = null) => item(id, { result, submission: submission(START, patch) });
  const polina = student({ studentName: "Полина", items: [handedIn("1", { verdict: "UNCERTAIN" }), handedIn("2", { status: "FAILED", verdict: null }), item("3")] });
  const artem = student({ studentName: "Артём", items: [handedIn("4", { verdict: "INCORRECT" }), item("5", { result: "SOLVED" })] });
  const maria = student({ studentName: "Мария", joinedAt: null, attendance: "UNKNOWN", items: [item("6")] });
  // The two that wait are named; what nobody has handed in is a number of its own; who never came is named too.
  assert.deepEqual(lines([polina, artem, maria], { clockLeft: 56, hasCall: true }), [
    { kind: "awaiting", count: 3, closes: 3, stays: 0, names: ["Полина", "Артём"] },
    { kind: "left", count: 2 },
    { kind: "neverJoined", names: ["Мария"] },
    { kind: "call" },
    { kind: "after", minutesLeft: 56 },
  ]);
  // Handed in and all of it marked: that is what a teacher looks for before the press.
  assert.deepEqual(lines([student({ items: [handedIn("1", {}, "SOLVED"), item("2")] })])[0], { kind: "allMarked" });
  // Nothing was handed in: nothing is said of marks that nobody waits for.
  assert.deepEqual(lines([student({ items: [item("1")] })], { clockLeft: 0, hasCall: false }), [{ kind: "left", count: 1 }, { kind: "after", minutesLeft: null }]);
  // Not checked by the AI, or a note to the checker under «не распознано»: the server leaves them to the teacher (`needsTeacherVerdict`).
  const open = student({ items: [handedIn("1", { verdict: "UNCERTAIN", checkSkipped: true }), handedIn("2", { verdict: "UNCERTAIN", injectionSuspected: true })] });
  assert.deepEqual(lines([open]), [{ kind: "awaiting", count: 2, closes: 0, stays: 2, names: [open.studentName] }, { kind: "after", minutesLeft: null }]);
  // Both kinds of one student: the figure of the page, in one line and with her name (Анна, round 10).
  const both = student({ studentName: "Полина", items: [...open.items, handedIn("3", { verdict: "UNCERTAIN" })] });
  assert.deepEqual(lines([both])[0], { kind: "awaiting", count: 3, closes: 1, stays: 2, names: ["Полина"] });
  // A running check sets its own mark.
  assert.deepEqual(lines([student({ items: [handedIn("1", { status: "CHECKING", verdict: null })] })]), [{ kind: "checking", count: 1 }, { kind: "after", minutesLeft: null }]);
  // Marked by the teacher, or something was handed in without entering: he is not «не заходил».
  const kinds = (participant: LessonBoardParticipant) => lines([participant]).map((line) => line.kind);
  assert.ok(!kinds({ ...maria, attendance: "PRESENT" }).includes("neverJoined"));
  assert.ok(!kinds({ ...maria, items: [handedIn("1", {}, "SOLVED")] }).includes("neverJoined"));
});

test("homeworkTooEarly: «ДЗ по итогам» waits for the start; whiteboardOpensAt: «Доска с …» on the day itself, before its window", () => {
  const msk = fixedOffsetZone(180);
  const planned = board({ status: "PLANNED" });
  assert.equal(homeworkTooEarly(planned, START - MINUTE), true);
  assert.equal(homeworkTooEarly(board(), START - MINUTE), true, "the students may enter, the lesson has not begun");
  assert.equal(homeworkTooEarly(board(), START), false);
  assert.equal(homeworkTooEarly(board({ status: "PLANNED", startsAt: null }), START), true);
  assert.equal(homeworkTooEarly(board({ status: "FINISHED", startsAt: null }), START), false);
  assert.equal(whiteboardOpensAt(planned, START - 60 * MINUTE, msk), iso(START - 30 * MINUTE));
  assert.equal(whiteboardOpensAt(planned, START - 30 * MINUTE, msk), null, "from that minute on it is the working «Доска»");
  assert.equal(whiteboardOpensAt(planned, START - 24 * 60 * MINUTE, msk), null, "not the day before");
  assert.equal(whiteboardOpensAt({ ...planned, startsAt: null }, START, msk), null);
});

test("opensFacts: what opens and when, the day before; on the day itself only what the grey buttons do not say", () => {
  const msk = fixedOffsetZone(180);
  const opensAt = iso(START - 30 * MINUTE);
  const call = { role: "leader", phase: "upcoming", opensAt, closesAt: iso(START + 110 * MINUTE) } as const;
  const tomorrow = board({ status: "PLANNED", call, participants: [student({ items: [item("1")] })] });
  const dayBefore = START - 24 * 60 * MINUTE;
  const numbersAt = iso(START - 5 * MINUTE);
  const numbers = { kind: "numbersOne", at: numbersAt, otherDay: false };
  assert.deepEqual(opensFacts(tomorrow, dayBefore, msk), [{ kind: "boardAndCall", at: opensAt, otherDay: false }, numbers]);
  assert.deepEqual(opensFacts({ ...tomorrow, call: null }, dayBefore, msk), [{ kind: "board", at: opensAt, otherDay: false }, numbers]);
  // Of several, and one of them without numbers yet.
  assert.deepEqual(opensFacts({ ...tomorrow, participants: [...tomorrow.participants, student({ items: [] })] }, dayBefore, msk)[1], { ...numbers, kind: "numbersMany" });
  // Nobody has any.
  assert.deepEqual(opensFacts({ ...tomorrow, participants: [] }, dayBefore, msk), [{ kind: "boardAndCall", at: opensAt, otherDay: false }]);
  assert.deepEqual(opensFacts({ ...tomorrow, participants: [student({ items: [] })] }, dayBefore, msk).length, 1);
  // Today «Доска с 16:30» and «Видеозвонок с 16:30» are there, and then the working buttons.
  for (const minutes of [120, 30, 6]) assert.deepEqual(opensFacts(tomorrow, START - minutes * MINUTE, msk), [numbers], String(minutes));
  assert.deepEqual(opensFacts({ ...tomorrow, participants: [] }, START - 120 * MINUTE, msk), []);
  // Over, on, or without a time.
  assert.deepEqual(opensFacts({ ...tomorrow, status: "ACTIVE" }, START - 4 * MINUTE, msk), []);
  assert.deepEqual(opensFacts({ ...tomorrow, startsAt: null }, dayBefore, msk), []);
});

test("opensFacts around midnight: the day is said only when it is another one than the lesson's", () => {
  const msk = fixedOffsetZone(180);
  // 17 November, 00:10 in Moscow: the board from 23:40 of the 16th, the numbers from 00:05.
  const midnight = Date.parse("2026-11-16T21:00:00.000Z");
  const night = board({ status: "PLANNED", startsAt: iso(midnight + 10 * MINUTE), participants: [student({ items: [item("1")] })] });
  assert.deepEqual(opensFacts(night, midnight - 48 * 60 * MINUTE, msk), [
    { kind: "board", at: iso(midnight - 20 * MINUTE), otherDay: true },
    { kind: "numbersOne", at: iso(midnight + 5 * MINUTE), otherDay: false },
  ]);
  // The evening before is the day of the button «Доска с 23:40».
  assert.deepEqual(opensFacts(night, midnight - 120 * MINUTE, msk), [{ kind: "numbersOne", at: iso(midnight + 5 * MINUTE), otherDay: false }]);
  const later = { ...night, startsAt: iso(midnight + 2 * MINUTE) };
  assert.equal(opensFacts(later, midnight - 120 * MINUTE, msk)[0]?.otherDay, true);
});

test("withAttendance: one participant and one mark are one object, however often it is asked for", () => {
  const read = student({ attendance: "EXCUSED" });
  assert.equal(withAttendance(read, "EXCUSED"), read);
  const marked = withAttendance(read, "PRESENT");
  assert.equal(marked.attendance, "PRESENT");
  assert.equal(marked.items, read.items);
  assert.equal(withAttendance(read, "PRESENT"), marked);
  assert.equal(withAttendance(read, "LATE").attendance, "LATE");
  // Another read is another participant.
  assert.notEqual(withAttendance({ ...read }, "PRESENT"), marked);
});

test("classTopic: the topic most main numbers of the others are about", () => {
  const of = (id: string, ...topics: string[]) => student({ id, items: topics.map((topicTitle, index) => item(`${id}${index}`, { topicTitle })) });
  const logs = "Логарифмические уравнения";
  assert.equal(classTopic([of("a", "Системы", logs), of("b", logs), of("maria")], "maria"), logs);
  // His own numbers and the extra ones of the others do not decide.
  assert.equal(classTopic([of("a", "Системы"), of("maria", logs, logs)], "maria"), "Системы");
  assert.equal(classTopic([student({ id: "a", items: [item("1", { isExtra: true, topicTitle: logs })] }), of("maria")], "maria"), null);
  assert.equal(classTopic([of("maria")], "maria"), null);
});

test("itemAttention: why a number waits for the teacher; a marked one is settled", () => {
  const waits = (patch: Partial<LessonBoardSubmission>, result: LessonBoardItem["result"] = null) => itemAttention(item("1", { result, submission: submission(START, patch) }));
  assert.equal(waits({ verdict: "UNCERTAIN" }), "uncertain");
  assert.equal(waits({ verdict: "UNCERTAIN", checkSkipped: true }), "notChecked");
  // An inscription for the AI is said first: it is the reason to look at the photo.
  assert.equal(waits({ verdict: "UNCERTAIN", checkSkipped: true, injectionSuspected: true }), "injection");
  assert.equal(waits({ status: "FAILED", verdict: null }), "checkFailed");
  assert.equal(waits({ status: "CHECKING", verdict: null }), null);
  assert.equal(waits({ verdict: "UNCERTAIN", checkSkipped: true }, "SOLVED"), null);
  assert.equal(itemAttention(item("1")), null);
  // The sheet opens on such a number first.
  const items = [item("1"), item("2", { submission: submission(START, { verdict: "CORRECT" }) }), item("3", { submission: submission(START, { verdict: "UNCERTAIN", checkSkipped: true }) })];
  assert.equal(boardChoice(items)?.id, "3");
  assert.equal(boardChoice(items.slice(0, 2))?.id, "2");
  assert.equal(boardChoice([]), null);
});

test("openedForSolution: what has waited stays so while his numbers are open, also once it is marked (round 10)", () => {
  const opened = openedForSolution({ who: null, ids: [] }, "a", ["1", "2"]);
  assert.deepEqual(opened, { who: "a", ids: ["1", "2"] });
  // The first one is marked; another one is handed in.
  assert.equal(openedForSolution(opened, "a", ["2"]), opened);
  assert.deepEqual(openedForSolution(opened, "a", ["2", "3"]), { who: "a", ids: ["1", "2", "3"] });
  // His numbers are closed, and opened again.
  assert.deepEqual(openedForSolution(opened, null, []), { who: null, ids: [] });
  assert.deepEqual(openedForSolution({ who: null, ids: [] }, "a", ["2"]), { who: "a", ids: ["2"] });
});

test("presenceLine: one of five things the sheet says about being at the lesson", () => {
  const here = { joinedAt: iso(START + MINUTE), attendance: "PRESENT" as const };
  const absent = { joinedAt: null, attendance: "UNKNOWN" as const };
  assert.deepEqual(presenceLine(here, "ACTIVE", true), { kind: "inClass", at: iso(START + MINUTE) });
  assert.deepEqual(presenceLine(absent, "ACTIVE", false), { kind: "notOpened" });
  // «Не в классе 23 мин» next to it, or the teacher's own mark on the chip, say it already.
  assert.equal(presenceLine(absent, "ACTIVE", true), null);
  assert.equal(presenceLine({ joinedAt: null, attendance: "LATE" }, "ACTIVE", false), null);
  assert.deepEqual(presenceLine(here, "FINISHED", false), { kind: "joined", at: iso(START + MINUTE) });
  assert.equal(presenceLine(absent, "FINISHED", false), null);
  assert.equal(presenceLine(here, "PLANNED", false), null);
});

test("spentByItem: minutes per handed-in number, nothing without a start time", () => {
  const participant = { joinedAt: iso(START + MINUTE), items: [item("1", { submission: submission(START + 6 * MINUTE) }), item("2", { submission: submission(START + 16 * MINUTE) }), item("3")] };
  assert.deepEqual(spentByItem(participant, iso(START)), { "1": 5, "2": 10 });
  assert.deepEqual(spentByItem(participant, null), {});
});

test("minutesAgo: whole minutes, never negative", () => {
  assert.equal(minutesAgo(iso(START), START + 59_000), 0);
  assert.equal(minutesAgo(iso(START), START + 61_000), 1);
  assert.equal(minutesAgo(iso(START + MINUTE), START), 0);
  assert.equal(minutesAgo("nonsense", START), 0);
});

test("scheduledStatus: the open window (5 min before … 20 min after), the arrived status without a start", () => {
  const lesson = board({ status: "PLANNED" });
  assert.equal(scheduledStatus(lesson, START - 5 * MINUTE - 1), "PLANNED");
  // The lesson opens for work 5 minutes before its start…
  assert.equal(scheduledStatus(lesson, START - 5 * MINUTE), "ACTIVE");
  assert.equal(scheduledStatus(lesson, START), "ACTIVE");
  // …and stays open 20 minutes after its end for late submissions.
  assert.equal(scheduledStatus(lesson, START + 90 * MINUTE), "ACTIVE");
  assert.equal(scheduledStatus(lesson, START + 110 * MINUTE), "FINISHED");
  assert.equal(scheduledStatus(board({ startsAt: null, status: "FINISHED" }), START), "FINISHED");
  assert.equal(scheduledStatus(board({ finishedAt: iso(START + 10 * MINUTE) }), START + 11 * MINUTE), "FINISHED");
});

test("hasScheduleMovedOn: only a forward move of the open window asks for a re-read", () => {
  assert.equal(hasScheduleMovedOn(board({ status: "PLANNED" }), START - 6 * MINUTE), false);
  assert.equal(hasScheduleMovedOn(board({ status: "PLANNED" }), START - 5 * MINUTE), true);
  assert.equal(hasScheduleMovedOn(board({ status: "ACTIVE" }), START + 109 * MINUTE), false);
  assert.equal(hasScheduleMovedOn(board({ status: "ACTIVE" }), START + 110 * MINUTE), true);
  // The server already says ACTIVE while the local clock is still a moment before the window.
  assert.equal(hasScheduleMovedOn(board({ status: "ACTIVE" }), START - 5 * MINUTE - 500), false);
  assert.equal(hasScheduleMovedOn(board({ status: "FINISHED" }), START + 10 * MINUTE), false);
  assert.equal(hasScheduleMovedOn(board({ status: "PLANNED", startsAt: null }), START + 10 * MINUTE), false);
});

test("nextScheduleRefreshDelay: the next edge of the open window plus one second", () => {
  // The window opens 5 minutes before the start.
  assert.equal(nextScheduleRefreshDelay(board({ status: "PLANNED" }), START - 10 * MINUTE), 5 * MINUTE + 1000);
  // Inside the window, before the start: the start by schedule is an edge too (a co-leader can no longer
  // step down, «Перенести» goes, results open; 93-sync-lessons §2.7.8).
  assert.equal(nextScheduleRefreshDelay(board({ status: "ACTIVE" }), START - 3 * MINUTE), 3 * MINUTE + 1000);
  // It closes 20 minutes after the scheduled end (90 min).
  assert.equal(nextScheduleRefreshDelay(board({ status: "ACTIVE" }), START + 30 * MINUTE), 80 * MINUTE + 1000);
  assert.equal(nextScheduleRefreshDelay(board({ status: "FINISHED" }), START + 30 * MINUTE), null);
  assert.equal(nextScheduleRefreshDelay(board({ startsAt: null, status: "PLANNED" }), START), null);
  // The window has closed but the board still says ACTIVE: nothing to wait for, the tick re-reads it.
  assert.equal(nextScheduleRefreshDelay(board({ status: "ACTIVE" }), START + 111 * MINUTE), null);
  // Further than a timer can wait (about 24.8 days).
  assert.equal(nextScheduleRefreshDelay(board({ status: "PLANNED", startsAt: iso(START + 40 * 24 * 60 * MINUTE) }), START), null);
});

test("needsSchedule: an unscheduled lesson that is not finished", () => {
  assert.equal(needsSchedule({ startsAt: null, status: "PLANNED" }), true);
  assert.equal(needsSchedule({ startsAt: null, status: "FINISHED" }), false);
  assert.equal(needsSchedule({ startsAt: iso(START), status: "PLANNED" }), false);
});

test("handout names: the day of the lesson (Moscow) and the student, as the sheet itself says", () => {
  // 22:30 UTC on the 21st is already the 22nd in Moscow.
  const lesson = { kind: "LESSON", date: "2026-12-21T22:30:00.000Z", title: "Занятие 22 дек., 18:00", studentNames: ["Илья Смирнов"] } as const;
  assert.equal(handoutFileName(lesson), "Занятие 22 декабря — Илья Смирнов.pdf");
  assert.equal(handoutFileName(lesson, { answers: true }), "Ответы — Занятие 22 декабря — Илья Смирнов.pdf");
  assert.equal(handoutFileName(lesson, { format: "html" }), "Занятие 22 декабря — Илья Смирнов.html");
  // Several students: the title of the lesson; a colon is not allowed in a file name.
  assert.equal(handoutFileName({ ...lesson, studentNames: ["Илья Смирнов", "Анна Котова"] }), "Занятие 22 декабря — Занятие 22 дек., 18.00.pdf");
  assert.equal(handoutFileName({ ...lesson, kind: "HOMEWORK" }, { answers: true }), "Ответы — ДЗ 22 декабря — Илья Смирнов.pdf");
  assert.notEqual(handoutFileId("les", {}), handoutFileId("les", { answers: true }));
  assert.notEqual(handoutFileId("les", {}), handoutFileId("les", { studentId: "s1" }));
  assert.notEqual(handoutFileId("les", {}), handoutFileId("les", { format: "html" }));
});

test("withPendingMarks: a board read before the mark was written keeps it, one read after it wins", () => {
  const read = board({ serverNow: iso(START + 10_000) });
  // Nothing of the teacher's own: the read is shown as it is (same object, nothing re-rendered).
  assert.equal(withPendingMarks(read, new Map()), read);
  const inFlight = new Map([["2", { result: "SOLVED", markedAt: iso(START + 9000), savedAt: null }]]);
  const shown = withPendingMarks(read, new Map(inFlight));
  assert.deepEqual([shown.participants[0]?.items[1]?.result, shown.participants[0]?.items[1]?.markedAt], ["SOLVED", iso(START + 9000)]);
  assert.equal(shown.participants[0]?.items[0]?.result, null);
  assert.equal(read.participants[0]?.items[1]?.result, null);

  // Saved at 0:12, the read left at 0:10 and has arrived only now: the mark stays.
  const saved = (result: string | null) => new Map([["2", { result, markedAt: null, savedAt: START + 12_000 }]]);
  assert.equal(withPendingMarks(read, saved("SOLVED")).participants[0]?.items[1]?.result, "SOLVED");
  // A read of 0:20 has seen it — and whatever another leader did after it.
  const later = board({ serverNow: iso(START + 20_000) });
  assert.equal(withPendingMarks(later, saved("SOLVED")), later);
  // Taking a mark off is a pending value too; an item that is gone changes nothing.
  const marked = board({ participants: [{ ...read.participants[0]!, items: [item("2", { result: "SOLVED" })] }] });
  assert.equal(withPendingMarks(marked, saved(null)).participants[0]?.items[0]?.result, null);
  assert.deepEqual(withPendingMarks(read, new Map([["gone", { result: "PARTIAL", markedAt: null, savedAt: null }]])).participants[0]?.items.map((row) => row.result), [null, null]);
});

test("AI pick: offered while the planner is on, no plan is built and the lesson is not over", () => {
  assert.equal(canAiPick(board(), false), true);
  assert.equal(canAiPick(board(), true), false);
  assert.equal(canAiPick(board({ status: "FINISHED" }), false), false);
  assert.equal(canAiPick(board({ aiAvailable: false }), false), false);
  assert.equal(canAiPick(board({ status: "PLANNED" }), false), true);
});

test("AI pick modes: none for an empty set; a regular lesson has no replace (no «Пересобрать»)", () => {
  assert.deepEqual(aiPickModes(false, "solo"), []);
  assert.deepEqual(aiPickModes(false, "open"), []);
  assert.deepEqual(aiPickModes(false, "draft"), []);
  assert.deepEqual(aiPickModes(true, "solo"), ["append", "edit"]);
  assert.deepEqual(aiPickModes(true, "open"), ["append", "edit", "replace"]);
  // A homework draft: edit by request is the default, «Подобрать заново» beside it, nothing is appended.
  assert.deepEqual(aiPickModes(true, "draft"), ["edit", "replace"]);
});

test("AI pick request: the body the site sends for each mode", () => {
  // An empty set is picked from the comment alone, whatever the mode.
  assert.deepEqual(aiPickRequest({ mode: "edit", note: "  логарифмы ", addCount: 3 }, false, "solo"), { teacherNote: "логарифмы" });
  assert.deepEqual(aiPickRequest({ mode: "append", note: "", addCount: 5 }, true, "solo"), { teacherNote: "", addCount: 5 });
  assert.deepEqual(aiPickRequest({ mode: "edit", note: "убери 283005", addCount: 3 }, true, "solo"), { teacherNote: "убери 283005", edit: true });
  // An edit needs the instruction.
  assert.equal(aiPickRequest({ mode: "edit", note: "   ", addCount: 3 }, true, "solo"), null);
  assert.deepEqual(aiPickRequest({ mode: "replace", note: "заново", addCount: 3 }, true, "open"), { teacherNote: "заново" });
  // A regular lesson never replaces: the mode falls back to appending.
  assert.deepEqual(aiPickRequest({ mode: "replace", note: "заново", addCount: 3 }, true, "solo"), { teacherNote: "заново", addCount: 3 });
  // A draft: the edit or the note alone; the mode it does not have falls back to the edit.
  assert.deepEqual(aiPickRequest({ mode: "edit", note: "убери 283005", addCount: 3 }, true, "draft"), { teacherNote: "убери 283005", edit: true });
  assert.deepEqual(aiPickRequest({ mode: "replace", note: "", addCount: 3 }, true, "draft"), { teacherNote: "" });
  assert.equal(aiPickRequest({ mode: "append", note: "", addCount: 3 }, true, "draft"), null);
  assert.equal(normalizeAddCount(0), 1);
  assert.equal(normalizeAddCount(99), 10);
  assert.equal(normalizeAddCount(Number.NaN), 3);
});

test("attendance: shown from the lesson's start; a mark patches one participant", () => {
  assert.equal(showsAttendance(board({ status: "PLANNED" })), false);
  assert.equal(showsAttendance(board({ status: "ACTIVE" })), true);
  assert.equal(showsAttendance(board({ status: "FINISHED" })), true);
  const patched = patchParticipant(board(), "p2", { attendance: "LATE" });
  assert.deepEqual(patched.participants.map((participant) => participant.attendance), ["UNKNOWN", "LATE"]);
});

test("join requests: decided while the lesson runs; a decided one leaves the list", () => {
  const request = { id: "jr1", studentId: "s9", studentName: "Вера", createdAt: iso(START + MINUTE) };
  assert.equal(showsJoinRequests(board({ status: "ACTIVE" }), [request]), true);
  assert.equal(showsJoinRequests(board({ status: "PLANNED" }), [request]), false);
  assert.equal(showsJoinRequests(board({ status: "ACTIVE" }), []), false);
  assert.deepEqual(withoutJoinRequest(board({ joinRequests: [request] }), "jr1").joinRequests, []);
});

test("who has been let in stands last while the class is under the eye", () => {
  assert.deepEqual(withArrivals(["artem", "polina"], ["artem", "maria", "polina"]), ["artem", "polina", "maria"]);
  assert.deepEqual(withArrivals(["artem", "polina", "maria"], ["maria", "polina"]), ["polina", "maria"]);
});

test("leaders: added at the end once; removing the primary makes the next one primary", () => {
  assert.deepEqual(withLeader(["a"], "b"), ["a", "b"]);
  assert.deepEqual(withLeader(["a", "b"], "a"), ["a", "b"]);
  assert.deepEqual(withoutLeader(["a", "b", "c"], "a"), ["b", "c"]);
  assert.deepEqual(withoutLeader([], "a"), []);
});

test("canMove / moveReady: a timed lesson that has not begun; a new future time with its hour", () => {
  assert.equal(canMove({ startsAt: iso(START), status: "PLANNED" }), true);
  assert.equal(canMove({ startsAt: iso(START), status: "ACTIVE" }), false);
  assert.equal(canMove({ startsAt: iso(START), status: "FINISHED" }), false);
  // An untimed lesson gets its time from the banner, not from «Перенести».
  assert.equal(canMove({ startsAt: null, status: "PLANNED" }), false);

  const zone = fixedOffsetZone(180);
  // Device-local «now» (the picker's own clock): 16 Nov 2026, 12:00.
  const now = new Date(2026, 10, 16, 12, 0);
  const current = parseLocalDateTimeInput("2026-11-20T18:00", zone)?.toISOString() ?? null;
  assert.equal(moveReady("", current, now, zone), false);
  assert.equal(moveReady("   ", current, now, zone), false);
  // A day without its time cannot be sent (no 23:59 default for a lesson start).
  assert.equal(moveReady("2026-11-21", current, now, zone), false);
  // In the past.
  assert.equal(moveReady("2026-11-16T11:55", current, now, zone), false);
  assert.equal(moveReady("2026-11-15T18:00", current, now, zone), false);
  // The current start again changes nothing.
  assert.equal(moveReady("2026-11-20T18:00", current, now, zone), false);
  assert.equal(moveReady("2026-11-20T18:05", current, now, zone), true);
  assert.equal(moveReady("2026-11-16T12:05", current, now, zone), true);
  // The untimed banner: no current start to compare with.
  assert.equal(moveReady("2026-11-20T18:00", null, now, zone), true);
  // «Перенести» opens on the current start (the site's `formatPickerValue(startsAt)`): the field reads it in
  // the device zone, and it cannot be sent until it is changed.
  assert.equal(toLocalDateTimeInput(current, zone), "2026-11-20T18:00");
  assert.equal(moveReady(toLocalDateTimeInput(current, zone), current, now, zone), false);
});

test("results before the start: hidden, unless one is already set (it can be cleared)", () => {
  assert.equal(resultsHidden({ status: "PLANNED" }), true);
  assert.equal(resultsHidden({ status: "ACTIVE" }), false);
  assert.equal(resultsHidden({ status: "FINISHED" }), false);
  assert.equal(showsResultToggle({ status: "PLANNED" }, { result: null }), false);
  assert.equal(showsResultToggle({ status: "PLANNED" }, { result: "SOLVED" }), true);
  assert.equal(showsResultToggle({ status: "ACTIVE" }, { result: null }), true);
  assert.equal(showsResultToggle({ status: "FINISHED" }, { result: null }), true);
});

test("canAddToParticipant: a finished lesson's empty set stays empty", () => {
  assert.equal(canAddToParticipant({ status: "FINISHED" }, { items: [] }), false);
  assert.equal(canAddToParticipant({ status: "FINISHED" }, { items: [item("1")] }), true);
  assert.equal(canAddToParticipant({ status: "ACTIVE" }, { items: [] }), true);
  assert.equal(canAddToParticipant({ status: "PLANNED" }, { items: [] }), true);
});

test("leadersLine: names, primary first, the viewer as «вы»; no line for the only leader who is the viewer (98 O5)", () => {
  const texts = { you: "вы", noLeader: "Ведущего пока нет", leadersOne: "Ведёт: {names}", leadersMany: "Ведут: {names}" };
  assert.equal(leadersLine([], "t1", texts), "Ведущего пока нет");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }], "t1", texts), null);
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }], "dev", texts), "Ведёт: Анна Петрова");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }, { id: "t2", name: "Игорь Соколов" }], "t2", texts), "Ведут: Анна Петрова, вы");
  assert.equal(leadersLine([{ id: "t1", name: "Анна Петрова" }, { id: "t2", name: "Игорь Соколов" }], "dev", texts), "Ведут: Анна Петрова, Игорь Соколов");
});

test("showsWhiteboardButton: a timed lesson inside its whiteboard window (30 min before … 1 h after the end)", () => {
  const lesson = { startsAt: iso(START), durationMinutes: 90 };
  assert.equal(showsWhiteboardButton(lesson, START - 31 * MINUTE), false);
  assert.equal(showsWhiteboardButton(lesson, START - 30 * MINUTE), true);
  assert.equal(showsWhiteboardButton(lesson, START + 45 * MINUTE), true);
  // The end is START + 90 min; the board stays an hour more.
  assert.equal(showsWhiteboardButton(lesson, START + 149 * MINUTE), true);
  assert.equal(showsWhiteboardButton(lesson, START + 150 * MINUTE), false);
  assert.equal(showsWhiteboardButton({ startsAt: null, durationMinutes: 60 }, START), false);
});

test("addPickerTopics: the bank minus the set, the homework footnote, empty topics dropped; without the student's facts no badge", () => {
  const bank = [
    { topicId: "t1", topicTitle: "Дроби", numbers: [{ id: "n1", number: "010101" }, { id: "n2", number: "010102" }] },
    { topicId: "t2", topicTitle: "Проценты", numbers: [{ id: "n3", number: "020101" }] },
    { topicId: "t3", topicTitle: "Пустая", numbers: [] },
  ];
  const topics = addPickerTopics(bank, ["n1", "n3"], { n2: "2026-12-24T20:59:00.000Z" });
  assert.deepEqual(topics, [
    {
      id: "t1",
      title: "Дроби",
      totalNumbers: 1,
      conditionsLoaded: false,
      numbers: [{ id: "n2", number: "010102", status: undefined, counted: false, lessonMark: null, inHomeworkUntil: "2026-12-24T20:59:00.000Z", note: null }],
    },
  ]);
  assert.deepEqual(addPickerTopics(bank, [], {}).map((topic) => topic.numbers.length), [2, 1]);
});

test("addPickerTopics: what is known of the student — his mark, the lesson and the homework that hold the number; a counted one is folded, not locked", () => {
  const bank = [{ topicId: "t1", topicTitle: "Дроби", numbers: ["n1", "n2", "n3"].map((id) => ({ id, number: id })) }];
  const statuses: Record<string, "GREEN" | "RED"> = { n1: "GREEN", n2: "RED" };
  const facts = { statusOf: (id: string) => statuses[id] ?? null, noteOf: (id: string) => (id === "n2" ? null : "На занятии вчера, ещё без отметки") };
  const until = "2026-12-24T20:59:00.000Z";
  const [topic] = addPickerTopics(bank, [], { n1: until, n2: until }, facts);
  assert.deepEqual(
    topic?.numbers.map((number) => [number.status, number.counted, number.inHomeworkUntil, number.note, number.blockedReason]),
    [
      ["GREEN", true, null, null, undefined],
      ["RED", false, until, null, undefined],
      [null, false, null, "На занятии вчера, ещё без отметки", undefined],
    ],
  );
});

test("withNumbers: several picked numbers go to the end of one part, once each, in the order picked", () => {
  const ids = { mainIds: ["a"], extraIds: ["b"] };
  assert.deepEqual(withNumbers(ids, ["c", "d"], false), { mainIds: ["a", "c", "d"], extraIds: ["b"] });
  assert.deepEqual(withNumbers(ids, ["d", "c"], true), { mainIds: ["a"], extraIds: ["b", "d", "c"] });
  // Already in the set, or picked twice: added once at most.
  assert.deepEqual(withNumbers(ids, ["a", "c", "c", "b"], false), { mainIds: ["a", "c"], extraIds: ["b"] });
  assert.deepEqual(withNumbers(ids, [], true), ids);
});

test("shownAttendance: a fresh click wins over a stale board read for 10 seconds", () => {
  const since = START;
  const pending = { value: "PRESENT" as const, since };
  assert.equal(shownAttendance("UNKNOWN", undefined, START), "UNKNOWN");
  // A read that left before the click was saved.
  assert.equal(shownAttendance("UNKNOWN", pending, since + 3000), "PRESENT");
  assert.equal(shownAttendance("UNKNOWN", pending, since + 9999), "PRESENT");
  // After the grace the server's value is taken (someone else changed it).
  assert.equal(shownAttendance("LATE", pending, since + 10_000), "LATE");
  // The same value is a confirmation at any time.
  assert.equal(shownAttendance("PRESENT", pending, since + 1), "PRESENT");
});

test("awaitsMark: handed in, the check is over or has failed, nobody has marked it — the outlined tile", () => {
  const entry = (status: LessonBoardSubmission["status"] | null, result: LessonBoardItem["result"] = null) =>
    awaitsMark({ isExtra: false, result, submission: status ? submission(START, { status }) : null });
  assert.deepEqual([entry("DONE"), entry("FAILED")], [true, true]);
  // The AI is still at it, nothing was handed in, or the teacher has answered.
  assert.deepEqual([entry("PENDING"), entry("CHECKING"), entry(null), entry("DONE", "PARTIAL"), entry("FAILED", "NOT_SOLVED")], [false, false, false, false, false]);
});

test("nextToMark: «Дальше» goes through the works that wait, in the order of the tiles, and round to the skipped ones", () => {
  const waiting = (id: string, patch: Partial<LessonBoardItem> = {}) => item(id, { submission: submission(START), ...patch });
  // The extra part stands after the main one whatever the order of the answer is.
  const items = [waiting("extra", { isExtra: true }), waiting("a"), waiting("marked", { result: "SOLVED" }), item("untouched"), waiting("b")];
  const next = (currentId: string) => nextToMark(items, currentId)?.id ?? null;
  assert.equal(next("a"), "b");
  assert.equal(next("marked"), "b");
  assert.equal(next("b"), "extra");
  // The first one was skipped: it comes after the last.
  assert.equal(next("extra"), "a");
  assert.equal(nextToMark([waiting("a"), item("untouched")], "a"), null);
  assert.equal(nextToMark(items.slice(1, 2), "gone")?.id, "a");
});

test("steadyBodyHeight: with the footer the body always fills the greatest height of a sheet", () => {
  assert.equal(steadyBodyHeight({ footer: 120, limit: 700 }), 580);
  // «Отметка снята» over the buttons takes its line from the body: the sheet stays.
  assert.equal(steadyBodyHeight({ footer: 156, limit: 700 }), 544);
  // Before the lesson there are no marks.
  assert.equal(steadyBodyHeight({ footer: 0, limit: 700 }), 700);
  // A phone lying on its side.
  assert.equal(steadyBodyHeight({ footer: 160, limit: 120 }), 0);
});

test("topicOfSet: «Добавить номер» opens on the topic of the set, for an empty one on the topic of the class", () => {
  const topic = (topicId: string, ...ids: string[]) => ({ topicId, numbers: ids.map((id) => ({ id })) });
  const bank = [topic("first", "1", "2"), topic("quadratic", "223", "211", "215"), topic("logs", "9", "8")];
  assert.equal(topicOfSet(bank, ["1", "223", "211", "215"]), "quadratic");
  assert.equal(topicOfSet(bank, ["9", "223"]), "logs", "of two equal ones the first met");
  assert.equal(topicOfSet(bank, [], ["8", "9", "1"]), "logs");
  // His own set decides, whatever the class does; a number that has left the bank decides nothing.
  assert.equal(topicOfSet(bank, ["1"], ["8", "9"]), "first");
  assert.equal(topicOfSet(bank, ["gone"]), null);
  assert.equal(topicOfSet(bank, []), null);
});

test("isSolvedBefore: a check before the lesson alone — then the colours are its results (Анна, round 9)", () => {
  const at = (studentStatus: LessonBoardItem["studentStatus"], status: "PLANNED" | "ACTIVE" | "FINISHED" = "PLANNED", patch: Partial<LessonBoardItem> = {}) =>
    isSolvedBefore(item("218", { studentStatus, ...patch }), status);
  assert.deepEqual([at("GREEN"), at("YELLOW"), at("RED"), at(null)], [true, true, false, false]);
  assert.deepEqual([at("GREEN", "ACTIVE"), at("GREEN", "FINISHED"), at("GREEN", "PLANNED", { result: "SOLVED" })], [false, false, false]);
});
