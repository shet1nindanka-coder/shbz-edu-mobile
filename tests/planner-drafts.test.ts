// Homework-draft screens: the rows of the list, the create form and its number picker, set editing, generation poll and
// issue outcome (97-sync-staff §2.6 – §2.8; 98 §3.5, R17 – R19).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import type { ComposeBoardTopic, HomeworkPlanBoardModel, HomeworkPlanItem, HomeworkPlanParticipant, LessonBoardItem } from "@/api/types";
import {
  buildDraftInput,
  clampDailyMinutes,
  countIssuable,
  countIssued,
  deadlineReady,
  draftCreatedAt,
  draftDeadlineCaption,
  draftFormReady,
  draftPickerTopics,
  draftRoom,
  draftRowMark,
  draftRowName,
  draftSourceKey,
  draftSourceOf,
  draftStateText,
  draftTotalTime,
  formPickerTopics,
  issueOutcomeOf,
  issueStampSignature,
  issuedPortion,
  markDraftParticipantPending,
  replaceDraftItems,
  setNumberIds,
  shownDraftItem,
  shownPlanError,
  stillIssued,
  toDraftItems,
  withDraftNumbers,
} from "@/screens/planner/drafts/drafts-logic";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { planSignature, statusRowsOnBoard } from "@/screens/planner/shared/plan-state";
import { fixedOffsetZone } from "@/domain/time-zone";

// Days and times are the device's own (92 R16/R20); the tests pin the device to Moscow (UTC+3) or to UTC.
const MSK = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);

const NOW = Date.parse("2026-11-16T12:00:00.000Z"); // 15:00 Moscow
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const DAY = 86_400_000;

const item = (id: string, patch: Partial<HomeworkPlanItem> = {}): HomeworkPlanItem => ({
  id: `item_${id}`,
  homeworkNumberId: `num_${id}`,
  number: id,
  conditionLatex: null,
  reason: "NEW",
  studentStatus: null,
  ...patch,
});

const participant = (id: string, patch: Partial<HomeworkPlanParticipant> = {}): HomeworkPlanParticipant => ({
  id,
  studentId: `usr_${id}`,
  studentName: id,
  studentLogin: null,
  planSummary: null,
  planGeneratedAt: iso(-DAY),
  planRequestedAt: iso(-DAY),
  editedAfterPlan: false,
  planError: null,
  issuedAssignmentId: null,
  issuedAt: null,
  createdAt: iso(-2 * DAY),
  items: [],
  statuses: {},
  inHomeworkUntil: {},
  ...patch,
});

const boardOf = (participants: HomeworkPlanParticipant[]): HomeworkPlanBoardModel => ({
  serverNow: iso(0),
  id: "hp_1",
  title: "Draft",
  topicId: "top_1",
  topicIds: ["top_1"],
  deadlineAt: iso(5 * DAY),
  sourceLesson: null,
  aiAvailable: true,
  participants,
});

// ───────────────────────────── list ─────────────────────────────

const students = (count: number) => `${count} уч.`;
const plan = (patch: Partial<Parameters<typeof draftRowName>[0] & Parameters<typeof draftRowMark>[0]> = {}) => ({
  title: "ДЗ · Логарифмы",
  topicTitle: "Логарифмы",
  soloStudentName: null,
  soloItemsCount: null,
  participantsCount: 3,
  failedCount: 0,
  pendingCount: 0,
  issuedCount: 0,
  ...patch,
});

test("draftRowName: one student is the title and the topic goes to the caption; several — the title and how many", () => {
  assert.deepEqual(draftRowName(plan({ soloStudentName: "Илья Смирнов", participantsCount: 1 }), students), { title: "Илья Смирнов", fact: "Логарифмы" });
  // Before the first pick there is no topic: the caption keeps what the title was.
  assert.deepEqual(draftRowName(plan({ soloStudentName: "Илья Смирнов", participantsCount: 1, topicTitle: null, title: "ДЗ" }), students), { title: "Илья Смирнов", fact: "ДЗ" });
  assert.deepEqual(draftRowName(plan(), students), { title: "ДЗ · Логарифмы", fact: "3 уч." });
  assert.deepEqual(draftRowName(plan({ participantsCount: 0 }), students), { title: "ДЗ · Логарифмы", fact: null });
});

test("draftRowMark: the first of errors, the pick, «1/3», the size of the only student's set; a zero is not written", () => {
  assert.deepEqual(draftRowMark(plan({ failedCount: 1, pendingCount: 1, issuedCount: 1 })), { kind: "errors", count: 1 });
  assert.deepEqual(draftRowMark(plan({ pendingCount: 1, issuedCount: 1 })), { kind: "selecting" });
  assert.deepEqual(draftRowMark(plan({ issuedCount: 1 })), { kind: "partly", issued: 1, total: 3 });
  assert.equal(draftRowMark(plan()), null);
  // Under «Выданные» nothing is left to say of several; one student keeps the size of his set.
  assert.equal(draftRowMark(plan({ issuedCount: 3 })), null);
  assert.deepEqual(draftRowMark(plan({ participantsCount: 1, soloItemsCount: 4, issuedCount: 1 })), { kind: "numbers", count: 4 });
  assert.equal(draftRowMark(plan({ participantsCount: 1, soloItemsCount: 0 })), null);
});

test("issuedPortion: folded until pressed; open by itself on a tablet with nothing prepared", () => {
  assert.equal(issuedPortion(null, false, true), 0);
  assert.equal(issuedPortion(null, true, false), 0);
  assert.equal(issuedPortion(null, true, true), 30);
  assert.equal(issuedPortion(0, true, true), 0);
  assert.equal(issuedPortion(60, false, false), 60);
});

// ───────────────────────────── new draft ─────────────────────────────

test("draftSourceOf: lesson first (optionally narrowed to a student), then a student; none → null", () => {
  assert.deepEqual(draftSourceOf({ lessonId: "les_1" }), { lessonId: "les_1" });
  assert.deepEqual(draftSourceOf({ lessonId: "les_1", studentId: "usr_1" }), { lessonId: "les_1", studentId: "usr_1" });
  assert.deepEqual(draftSourceOf({ studentId: "usr_1" }), { studentId: "usr_1" });
  assert.equal(draftSourceOf({}), null);
  assert.equal(draftSourceOf({ lessonId: "  ", studentId: "" }), null);
});

test("draftSourceKey: different sources have different keys", () => {
  const keys = [
    draftSourceKey({ lessonId: "x" }),
    draftSourceKey({ lessonId: "x", studentId: "s" }),
    draftSourceKey({ studentId: "x" }),
  ];
  assert.equal(new Set(keys).size, keys.length);
});

test("draftFormReady: a deadline ahead, somebody to give it to and — by hand — a number", () => {
  const now = new Date(2026, 10, 16, 15, 0);
  assert.equal(deadlineReady("", now), false);
  assert.equal(deadlineReady("2026-11-20", now), false);
  assert.equal(deadlineReady("2026-11-16T14:59", now), false);
  assert.equal(deadlineReady("2026-11-16T15:01", now), true);
  const state = { mode: "ai" as const, deadlineAt: "2026-11-20T18:00", studentIds: ["a"], numberIds: [] };
  assert.equal(draftFormReady(state, now), true);
  assert.equal(draftFormReady({ ...state, studentIds: [] }, now), false);
  assert.equal(draftFormReady({ ...state, deadlineAt: "" }, now), false);
  assert.equal(draftFormReady({ ...state, mode: "manual" }, now), false);
  assert.equal(draftFormReady({ ...state, mode: "manual", numberIds: ["num_1"] }, now), true);
});

test("clampDailyMinutes: 15..240, default 60 for garbage", () => {
  assert.equal(clampDailyMinutes(5), 15);
  assert.equal(clampDailyMinutes(500), 240);
  assert.equal(clampDailyMinutes(62.4), 62);
  assert.equal(clampDailyMinutes(Number.NaN), 60);
});

test("buildDraftInput: device wall clock → ISO instant, no title and no topic, the source lesson when present", () => {
  const state = { mode: "ai" as const, deadlineAt: "2026-11-20T18:00", dailyMinutes: 45, teacherNote: "  логарифмы, без параметров  ", studentIds: ["a", "b"], numberIds: ["num_1"] };
  assert.deepEqual(buildDraftInput(state, { sourceLessonId: null }, MSK), {
    deadlineAt: "2026-11-20T15:00:00.000Z",
    teacherNote: "логарифмы, без параметров",
    dailyMinutes: 45,
    studentIds: ["a", "b"],
  });
  assert.deepEqual(buildDraftInput(state, { sourceLessonId: "les_1" }, UTC), {
    deadlineAt: "2026-11-20T18:00:00.000Z",
    teacherNote: "логарифмы, без параметров",
    dailyMinutes: 45,
    sourceLessonId: "les_1",
    studentIds: ["a", "b"],
  });
});

test("buildDraftInput: a set picked by hand sends its numbers — no wish, no minutes", () => {
  const state = { mode: "manual" as const, deadlineAt: "2026-11-20T18:00", dailyMinutes: 45, teacherNote: "логарифмы", studentIds: ["a"], numberIds: ["num_2", "num_1"] };
  assert.deepEqual(buildDraftInput(state, { sourceLessonId: "les_1" }, MSK), {
    deadlineAt: "2026-11-20T15:00:00.000Z",
    sourceLessonId: "les_1",
    studentIds: ["a"],
    numberIds: ["num_2", "num_1"],
  });
});

test("draftTotalTime: minutes × calendar days until the deadline; nothing without a deadline ahead", () => {
  const dict = getDictionary("ru").planner;
  const texts = { totalTime: dict.homeworkPlans.createForm.totalTime, duration: dict.statistics.hours.duration };
  // The picker's value is the device's wall clock, so «ahead» is counted on it.
  const wall = (day: number, hour: number) => `2026-11-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00`;
  const now = new Date(2026, 10, 16, 15, 0).getTime();
  assert.equal(draftTotalTime(60, "", now, texts), null);
  assert.equal(draftTotalTime(60, wall(16, 14), now, texts), null);
  const plain = (text: string | null) => text?.replaceAll("\u00a0", " ");
  assert.equal(plain(draftTotalTime(45, wall(16, 20), now, texts)), "всего до срока ≈ 45 мин");
  assert.equal(plain(draftTotalTime(60, wall(21, 20), now, texts)), "всего до срока ≈ 5 ч");
  assert.equal(plain(draftTotalTime(50, wall(18, 20), now, texts)), "всего до срока ≈ 1 ч 40 мин");
});

test("draftTotalTime: only the figure is one piece, the words around it may go to the next line", () => {
  const now = new Date(2026, 10, 16, 15, 0).getTime();
  const total = (locale: "ru" | "en", minutes: number) => {
    const dict = getDictionary(locale).planner;
    return draftTotalTime(minutes, "2026-11-18T20:00", now, { totalTime: dict.homeworkPlans.createForm.totalTime, duration: dict.statistics.hours.duration });
  };
  assert.equal(total("ru", 50), "всего до срока ≈\u00a01\u00a0ч\u00a040\u00a0мин");
  assert.equal(total("en", 60), "≈\u00a02\u00a0h in total by the deadline");
  assert.equal(total("en", 50), "≈\u00a01\u00a0h\u00a040\u00a0min in total by the deadline");
});

// ───────────────────────────── the number picker ─────────────────────────────

test("formPickerTopics: a counted number is locked with its reason; several students — the bank without marks", () => {
  const number = (id: string, status: "GREEN" | "YELLOW" | "RED" | null) => ({ id, number: id, status, lessonMark: "past" as const, inHomeworkUntil: iso(DAY), conditionLatex: null });
  const topics: ComposeBoardTopic[] = [{ id: "t", title: "T", totalNumbers: 4, conditionsLoaded: true, numbers: [number("1", "GREEN"), number("2", "YELLOW"), number("3", "RED"), number("4", null)] }];
  const member = (id: string) => ({ id, name: id, login: null });
  const solo = formPickerTopics({ topics, members: [member("a")] }, "уже засчитан");
  assert.deepEqual(solo[0]?.numbers.map((entry) => [entry.status, entry.blockedReason]), [["GREEN", "уже засчитан"], ["YELLOW", "уже засчитан"], ["RED", null], [null, null]]);
  const several = formPickerTopics({ topics, members: [member("a"), member("b")] }, "уже засчитан");
  assert.ok(several[0]?.numbers.every((entry) => entry.status === undefined && !entry.blockedReason && entry.lessonMark === null && entry.inHomeworkUntil === null));
});

test("draftPickerTopics: the draft's topics first, without the numbers of the set; an empty topic is dropped", () => {
  const bank = [
    { topicId: "a", topicTitle: "A", numbers: [{ id: "a1", number: "1" }, { id: "a2", number: "2" }] },
    { topicId: "b", topicTitle: "B", numbers: [{ id: "b1", number: "3" }] },
    { topicId: "c", topicTitle: "C", numbers: [{ id: "c1", number: "4" }, { id: "c2", number: "5" }] },
  ];
  const topics = draftPickerTopics(bank, { topicIds: ["c"], existingIds: ["b1", "c1"], statuses: { c2: "YELLOW" }, inHomeworkUntil: { a1: iso(DAY) } }, "уже засчитан");
  assert.deepEqual(topics.map((topic) => [topic.id, topic.totalNumbers]), [["c", 1], ["a", 2]]);
  assert.deepEqual(topics[0]?.numbers[0], { id: "c2", number: "5", status: "YELLOW", lessonMark: null, inHomeworkUntil: null, blockedReason: "уже засчитан" });
  assert.deepEqual(topics[1]?.numbers.map((entry) => [entry.status, entry.inHomeworkUntil, entry.blockedReason]), [[null, iso(DAY), null], [null, null, null]]);
  assert.deepEqual([draftRoom(0), draftRoom(38), draftRoom(45)], [40, 2, 0]);
});

// ───────────────────────────── board ─────────────────────────────

test("countIssuable / countIssued: not issued, not waiting for the AI, with at least one problem", () => {
  const participants = [
    participant("a", { items: [item("120")] }),
    participant("b", { items: [item("112")], issuedAssignmentId: "hw_1", issuedAt: iso(-DAY) }),
    participant("c"),
    participant("d", { items: [item("118")], planGeneratedAt: null }),
    // A failed edit leaves the set as it was: it can be issued.
    participant("e", { items: [item("118")], planGeneratedAt: null, planError: "plan-error:editNoChanges" }),
  ];
  assert.equal(countIssuable(participants), 2);
  assert.equal(countIssued(participants), 1);
  assert.equal(countIssuable([]), 0);
});

test("draftStateText: whose eyes the draft is hidden from, how much of it is issued", () => {
  const texts = getDictionary("ru").planner.homeworkPlans.detail;
  assert.equal(draftStateText({ issued: 0, total: 1 }, texts), "Черновик · ученик его не видит");
  assert.equal(draftStateText({ issued: 0, total: 3 }, texts), "Черновик · ученики его не видят");
  assert.equal(draftStateText({ issued: 1, total: 3 }, texts), "Черновик · выдано 1 из 3");
  assert.equal(draftStateText({ issued: 1, total: 1 }, texts), "Выдано");
});

test("shownDraftItem: the picked number, else the first counted one, else the first", () => {
  const items = [item("120"), item("124", { studentStatus: "YELLOW" }), item("127", { studentStatus: "RED" })];
  assert.equal(shownDraftItem(items, "num_127")?.number, "127");
  assert.equal(shownDraftItem(items, "num_gone")?.number, "124");
  assert.equal(shownDraftItem([item("120"), item("127", { studentStatus: "RED" })], undefined)?.number, "120");
  assert.equal(shownDraftItem([], undefined), null);
});

test("toDraftItems: a draft shows only the main part with the draft's fields", () => {
  const rows: LessonBoardItem[] = [
    { ...item("120"), minutes: 8, comment: null, isExtra: false, result: null, createdAt: "2026-11-16T09:00:00.000Z", markedAt: null, topicTitle: "T", submission: null, answerLatex: null, inHomeworkUntil: null },
    { ...item("121"), minutes: null, comment: null, isExtra: true, result: null, createdAt: "2026-11-16T09:00:00.000Z", markedAt: null, topicTitle: "T", submission: null, answerLatex: null, inHomeworkUntil: null },
  ];
  assert.deepEqual(toDraftItems(rows), [item("120")]);
});

test("setNumberIds / withDraftNumbers: the complete set, each number once", () => {
  const ids = setNumberIds([item("120"), item("124")]);
  assert.deepEqual(ids, ["num_120", "num_124"]);
  assert.deepEqual(withDraftNumbers(ids, ["num_130", "num_124", "num_130"]), ["num_120", "num_124", "num_130"]);
});

test("replaceDraftItems / markDraftParticipantPending: only the named participant changes", () => {
  const board = boardOf([participant("a", { items: [item("120")], planError: "plan-error:failed", planGeneratedAt: null }), participant("b")]);
  const replaced = replaceDraftItems(board, "a", [item("124")]);
  assert.deepEqual(replaced.participants[0]?.items, [item("124")]);
  assert.equal(replaced.participants[1], board.participants[1]);

  const pending = markDraftParticipantPending(board, "a", iso(0));
  assert.equal(pending.participants[0]?.planError, null);
  assert.equal(pending.participants[0]?.planGeneratedAt, null);
  // The 15 minutes of a lost pick are counted from this request.
  assert.equal(pending.participants[0]?.planRequestedAt, iso(0));
  // The set stays until the new plan arrives.
  assert.deepEqual(pending.participants[0]?.items, [item("120")]);
  assert.equal(pending.participants[1], board.participants[1]);
});

test("draftCreatedAt: the earliest participant, or the server clock for an empty draft", () => {
  const board = boardOf([participant("a", { createdAt: iso(-DAY) }), participant("b", { createdAt: iso(-3 * DAY) })]);
  assert.equal(draftCreatedAt(board), iso(-3 * DAY));
  assert.equal(draftCreatedAt(boardOf([])), iso(0));
});

// ───────────────────────────── generation poll ─────────────────────────────

const statusRow = (participantId: string, patch: Partial<{ planGeneratedAt: string | null; planError: string | null; issuedAssignmentId: string | null }> = {}) => ({
  participantId,
  studentId: `usr_${participantId}`,
  name: participantId,
  planGeneratedAt: null,
  planError: null,
  issuedAssignmentId: null,
  issuedAt: null,
  itemsCount: 0,
  ...patch,
});

test("statusRowsOnBoard: a participant the board hides does not take part in the comparison", () => {
  const board = [participant("a", { planGeneratedAt: null }), participant("b", { planGeneratedAt: null })];
  const rows = statusRowsOnBoard([statusRow("a"), statusRow("b"), statusRow("moved", { planError: "plan-error:failed" })], ["a", "b"]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["a", "b"],
  );
  assert.equal(planSignature(rows), planSignature(board));

  // A plan that arrived changes the signature → the board is read again.
  const ready = statusRowsOnBoard([statusRow("a", { planGeneratedAt: iso(0) }), statusRow("b")], ["a", "b"]);
  assert.notEqual(planSignature(ready), planSignature(board));
});

test("issueStampSignature: order-independent, changes when a stamp appears", () => {
  const before = issueStampSignature([statusRow("b"), statusRow("a", { issuedAssignmentId: "hw_old" })]);
  assert.equal(before, issueStampSignature([statusRow("a", { issuedAssignmentId: "hw_old" }), statusRow("b")]));
  assert.notEqual(before, issueStampSignature([statusRow("a", { issuedAssignmentId: "hw_old" }), statusRow("b", { issuedAssignmentId: "hw_new" })]));
});

// ───────────────────────────── issue ─────────────────────────────

const who = (name: string) => ({ participantId: `lp_${name}`, studentId: `usr_${name}`, name });

test("issueOutcomeOf: draft.issue.mixed — one issued, two failures", () => {
  const outcome = issueOutcomeOf({
    issued: [{ ...who("Кирилл"), assignmentId: "hw_1" }],
    failed: [
      { ...who("Артём"), code: "solvedConflict", message: "Номера 127, 130 ученик уже решил", conflictNumbers: ["127", "130"] },
      { ...who("Полина"), code: "emptySet", message: "Набор пуст — добавьте номера." },
    ],
  });
  assert.equal(outcome.notice, "issuedTo");
  assert.equal(outcome.issuedCount, 1);
  // What «Отменить» takes back.
  assert.deepEqual(outcome.assignmentIds, ["hw_1"]);
  assert.deepEqual(outcome.failures, [
    { participantId: "lp_Артём", name: "Артём", message: "Номера 127, 130 ученик уже решил" },
    { participantId: "lp_Полина", name: "Полина", message: "Набор пуст — добавьте номера." },
  ]);
});

test("issueOutcomeOf: draft.issue.repeat — only failures, no success notice", () => {
  const outcome = issueOutcomeOf({ issued: [], failed: [{ ...who("Артём"), code: "solvedConflict", message: "x" }] });
  assert.equal(outcome.notice, null);
  assert.equal(outcome.failures.length, 1);
});

test("issueOutcomeOf: nobody new and nobody failed — everyone already has the homework", () => {
  assert.deepEqual(issueOutcomeOf({ issued: [], failed: [] }), { issuedCount: 0, notice: "alreadyIssued", failures: [], assignmentIds: [] });
});

// The deadline of a draft row, worded like a homework row's.
test("draftDeadlineCaption: the deadline in short words; red only while a passed deadline still blocks sets", () => {
  const copy = getMobileDictionary("ru").common.deadline;
  // Wednesday 18 November 2026, 12:00 Moscow time.
  const now = Date.parse("2026-11-18T09:00:00.000Z");
  const draft = (deadlineAt: string | null, issuedCount: number, participantsCount = 3) => ({ deadlineAt, issuedCount, participantsCount });

  assert.deepEqual(draftDeadlineCaption(draft("2026-11-20T17:00:00.000Z", 0), now, "ru", copy, MSK), { text: "до пятницы", attention: false, urgent: false });
  assert.deepEqual(draftDeadlineCaption(draft("2026-11-19T17:00:00.000Z", 3), now, "ru", copy, MSK), { text: "завтра до 20:00", attention: false, urgent: true });
  assert.deepEqual(draftDeadlineCaption(draft(null, 0), now, "ru", copy, MSK), { text: "без срока", attention: false, urgent: false });
  // Passed, and somebody still has no homework: the sets cannot be issued any more.
  assert.deepEqual(draftDeadlineCaption(draft("2026-11-16T17:00:00.000Z", 1), now, "ru", copy, MSK), { text: "просрочено 2 дня", attention: true, urgent: false });
  // Passed, but everybody has it: nothing to do about it — just the day.
  assert.deepEqual(draftDeadlineCaption(draft("2026-11-16T17:00:00.000Z", 3), now, "ru", copy, MSK), { text: "до 16 ноября", attention: false, urgent: false });
  // A draft without participants is never "issued to everyone".
  assert.equal(draftDeadlineCaption(draft("2026-11-16T17:00:00.000Z", 0, 0), now, "ru", copy, MSK).attention, true);
});

// ───────────────────────────── what the board says ─────────────────────────────

test("shownPlanError: nothing about an issued set; «Срок уже прошёл» only of a draft that has no deadline", () => {
  const deadline = iso(DAY);
  const failed = (code: string, patch: Partial<HomeworkPlanParticipant> = {}) => participant("a", { planGeneratedAt: null, planError: `plan-error:${code}`, ...patch });
  assert.equal(shownPlanError(participant("a"), deadline), null);
  assert.equal(shownPlanError(failed("failed"), deadline), "plan-error:failed");
  assert.equal(shownPlanError(failed("failed", { issuedAssignmentId: "hw" }), deadline), null);
  // The board's own notice says it while it is true; a new deadline makes the stored error false.
  assert.equal(shownPlanError(failed("homeworkParams"), deadline), null);
  assert.equal(shownPlanError(failed("homeworkParams"), iso(-DAY)), null);
  assert.equal(shownPlanError(failed("homeworkParams"), null), "plan-error:homeworkParams");
  // The sentence rows of the database had before the codes.
  assert.equal(shownPlanError({ issuedAssignmentId: null, planError: "Дедлайн уже в прошлом или тема не задана — создайте новый черновик." }, deadline), null);
});

test("stillIssued: every homework of the issue is still the participants' own", () => {
  const board = [participant("a", { issuedAssignmentId: "hw_a" }), participant("b", { issuedAssignmentId: "hw_b" }), participant("c")];
  assert.equal(stillIssued(["hw_a"], board), true);
  assert.equal(stillIssued(["hw_a", "hw_b"], board), true);
  assert.equal(stillIssued(["hw_a", "hw_c"], board), false);
});
