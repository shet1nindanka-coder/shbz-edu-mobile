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
  countedToLeave,
  countIssuable,
  countIssued,
  deadlineReady,
  draftAddTopic,
  draftCreatedAt,
  draftDeadlineCaption,
  draftMade,
  draftChoice,
  draftFormReady,
  draftFormStart,
  draftPickerTopics,
  draftRoom,
  draftRowMark,
  draftRowName,
  draftSourceKey,
  draftSourceOf,
  draftStateText,
  draftTotalTime,
  formPickerTopics,
  givenHomework,
  groupPickerTopics,
  homeworkGivenTo,
  issueOutcomeOf,
  issuedText,
  issueStampSignature,
  issuedPortion,
  markDraftIssued,
  markDraftParticipantPending,
  markDraftUnissued,
  namesInLine,
  otherDraftsOf,
  replaceDraftItems,
  sameDraftSeed,
  setNumberIds,
  noticeIsAbout,
  shownPlanError,
  stillIssued,
  toDraftItems,
  memberFact,
  withDraftNumbers,
  withLessonHomework,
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
  aiByNoteOnly: false,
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

const AND_MORE = "и ещё {n}";
const plain = (text: string | null | undefined) => (text ?? "").replaceAll("\u00a0", " ");
const plan = (patch: Partial<Parameters<typeof draftRowName>[0] & Parameters<typeof draftRowMark>[0]> = {}) => ({
  title: "ДЗ · Логарифмы",
  topicTitle: "Логарифмы",
  soloStudentName: null,
  soloItemsCount: null,
  studentNames: ["Вера Гришина", "Кирилл Зайцев", "Саша Ким"],
  participantsCount: 3,
  failedCount: 0,
  pendingCount: 0,
  issuedCount: 0,
  ...patch,
});

test("draftRowName: a draft is called by its students, and the caption begins with its topic or a title of its own", () => {
  const solo = (patch: Parameters<typeof plan>[0] = {}) => plan({ soloStudentName: "Илья Смирнов", studentNames: ["Илья Смирнов"], participantsCount: 1, ...patch });
  assert.deepEqual(draftRowName(solo(), AND_MORE), { title: "Илья Смирнов", fact: "Логарифмы" });
  // Before the first pick there is no topic: the caption keeps what the title was.
  assert.deepEqual(draftRowName(solo({ topicTitle: null, title: "ДЗ" }), AND_MORE), { title: "Илья Смирнов", fact: "ДЗ" });
  // A title of its own is what the page of the draft is called; an automatic one in the other language is one too.
  const factOf = (title: string) => draftRowName(solo({ title }), AND_MORE).fact;
  assert.deepEqual(["Добор по теме", "Homework · Logarithms", "Homework", "ДЗ на каникулы"].map(factOf), ["Добор по теме", "Логарифмы", "Логарифмы", "ДЗ на каникулы"]);

  // Several (102 · 2.1): «3 ученика» on one topic twice could not be told apart.
  assert.deepEqual(draftRowName(plan(), AND_MORE), { title: "Вера, Кирилл, Саша", fact: "Логарифмы" });
  assert.deepEqual(draftRowName(plan({ title: "Закрепление занятия" }), AND_MORE), { title: "Вера, Кирилл, Саша", fact: "Закрепление занятия" });
  const five = ["Вера Гришина", "Кирилл Зайцев", "Саша Ким", "Тимур Новиков", "Яна Титова"];
  assert.equal(plain(draftRowName(plan({ studentNames: five, participantsCount: 5 }), AND_MORE).title), "Вера, Кирилл, Саша и ещё 2");
  // Nobody in it; an answer kept by an older build, or the site's own for now, has no names.
  assert.deepEqual(draftRowName(plan({ participantsCount: 0, studentNames: [] }), AND_MORE), { title: "ДЗ · Логарифмы", fact: null });
  assert.deepEqual(draftRowName({ ...plan(), studentNames: undefined }, AND_MORE), { title: "ДЗ · Логарифмы", fact: null });
});

test("namesInLine: first names, full ones where two share the first, three and how many more; a name is not torn", () => {
  const said = (...names: string[]) => namesInLine(names, AND_MORE);
  assert.equal(said("Вера Гришина"), "Вера");
  assert.equal(said("Вера Гришина", "Кирилл Зайцев"), "Вера, Кирилл");
  assert.equal(said("Артём Белов", "Артём Жуков", "Кирилл Зайцев"), "Артём\u00a0Белов, Артём\u00a0Жуков, Кирилл");
  assert.equal(said("Вера Гришина", "Кирилл Зайцев", "Саша Ким", "Тимур Новиков"), "Вера, Кирилл, Саша и\u00a0ещё\u00a01");
  assert.equal(said(), "");
});

test("draftMade: when a draft was made, in the row of one that has waited for two weeks (Игорь, round 9)", () => {
  const now = Date.parse("2026-12-28T12:00:00.000Z");
  const made = (createdAt: string, issuedCount = 0) => draftMade({ createdAt, issuedCount, participantsCount: 1 }, now, "собран {date}", "ru", MSK);
  assert.deepEqual(made("2026-11-27T10:00:00.000Z"), { text: "собран 27 ноября", shown: true });
  assert.equal(made("2026-12-14T12:00:00.000Z")?.shown, true);
  assert.deepEqual(made("2026-12-14T12:00:01.000Z"), { text: "собран 14 декабря", shown: false });
  assert.equal(made("2025-12-20T10:00:00.000Z")?.text, "собран 20 декабря 2025");
  // Issued to everybody it is no draft any more.
  assert.equal(made("2026-11-27T10:00:00.000Z", 1), null);
});

test("draftRowMark: the first of errors, the pick, «1/3», the size of the only student's set; a zero is not written", () => {
  assert.deepEqual(draftRowMark(plan({ failedCount: 1, pendingCount: 1, issuedCount: 1 })), { kind: "errors", count: 1 });
  assert.deepEqual(draftRowMark(plan({ pendingCount: 1, issuedCount: 1 })), { kind: "selecting" });
  assert.deepEqual(draftRowMark(plan({ issuedCount: 1 })), { kind: "partly", issued: 1, total: 3 });
  assert.equal(draftRowMark(plan()), null);
  // Under «Выданные» nothing is left to say of several; one student keeps the size of his set.
  assert.equal(draftRowMark(plan({ issuedCount: 3 })), null);
  assert.deepEqual(draftRowMark(plan({ participantsCount: 1, soloItemsCount: 4, issuedCount: 1 })), { kind: "numbers", count: 4 });
  // An edit that changed nothing: the numbers of the only student are there, and nothing is an error.
  assert.deepEqual(draftRowMark(plan({ participantsCount: 1, soloItemsCount: 26, failedCount: 1 })), { kind: "numbers", count: 26 });
  assert.deepEqual(draftRowMark(plan({ participantsCount: 1, soloItemsCount: 0, failedCount: 1 })), { kind: "errors", count: 1 });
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

test("clampDailyMinutes: 15..240; for garbage what the form offers, not the server's hour (102 · 10.6)", () => {
  assert.equal(clampDailyMinutes(5), 15);
  assert.equal(clampDailyMinutes(500), 240);
  assert.equal(clampDailyMinutes(62.4), 62);
  assert.equal(clampDailyMinutes(Number.NaN), 30);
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

test("buildDraftInput: a set picked by hand sends its numbers — no wish, but the minutes for the AI that may pick it anew (102 · 10.6)", () => {
  const state = { mode: "manual" as const, deadlineAt: "2026-11-20T18:00", dailyMinutes: 45, teacherNote: "логарифмы", studentIds: ["a"], numberIds: ["num_2", "num_1"] };
  assert.deepEqual(buildDraftInput(state, { sourceLessonId: "les_1" }, MSK), {
    deadlineAt: "2026-11-20T15:00:00.000Z",
    sourceLessonId: "les_1",
    studentIds: ["a"],
    dailyMinutes: 45,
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

test("formPickerTopics: for one student a counted number is locked with its reason, and a card says where he has the number already", () => {
  const number = (id: string, status: "GREEN" | "YELLOW" | "RED" | null) => ({ id, number: id, status, lessonMark: "past" as const, inHomeworkUntil: iso(DAY), conditionLatex: null });
  const topics: ComposeBoardTopic[] = [{ id: "t", title: "T", totalNumbers: 4, conditionsLoaded: true, numbers: [number("1", "GREEN"), number("2", "YELLOW"), number("3", "RED"), number("4", null)] }];
  const solo = formPickerTopics(topics, "уже засчитан");
  assert.deepEqual(solo[0]?.numbers.map((entry) => [entry.status, entry.blockedReason]), [["GREEN", "уже засчитан"], ["YELLOW", "уже засчитан"], ["RED", null], [null, null]]);
  // Where the student has the number already; «Уже был на занятии» beside it would say the same lesson twice.
  const noteOf = (id: string) => (id === "4" ? "На занятии сегодня, ещё без отметки" : null);
  const facts = { noteOf, isOnLesson: (id: string) => id === "4" };
  const noted = formPickerTopics(topics, "уже засчитан", facts);
  assert.deepEqual(noted[0]?.numbers.slice(2).map((entry) => [entry.note, entry.lessonMark]), [[null, "past"], ["На занятии сегодня, ещё без отметки", null]]);
  // A note about a homework says nothing of a lesson: «Уже был на занятии» of three weeks ago stays beside it.
  const overdue = formPickerTopics(topics, "уже засчитан", { noteOf: () => "Уже в ДЗ до 25 дек., просрочено", isOnLesson: () => false });
  assert.deepEqual([overdue[0]?.numbers[2]?.note, overdue[0]?.numbers[2]?.lessonMark], ["Уже в ДЗ до 25 дек., просрочено", "past"]);
  // «Есть в запланированном занятии · на занятии завтра, 19:00» would be the same twice; of a lesson the note does not know the mark stays.
  const planned = topics.map((topic) => ({ ...topic, numbers: topic.numbers.map((entry) => ({ ...entry, lessonMark: "planned" as const })) }));
  const ahead = formPickerTopics(planned, "уже засчитан", { noteOf: () => null, isOnLesson: () => false, isOnLessonAhead: (id) => id === "4" });
  assert.deepEqual(ahead[0]?.numbers.slice(2).map((entry) => entry.lessonMark), ["planned", null]);
});

const GROUP_TEXTS = { ...getMobileDictionary("ru").planner.draftNew, andMore: getMobileDictionary("ru").planner.lessonBoard.finish.andMore };

test("groupPickerTopics: several students — the bank without marks, and by name whom a number does not fit (102 · 2.1)", () => {
  type Marks = Partial<Record<string, "GREEN" | "YELLOW" | "RED" | "ahead">>;
  const labels = ["1", "2", "3", "4", "5"];
  const bankOf = (marks: Marks): ComposeBoardTopic[] => [
    {
      id: "t",
      title: "T",
      totalNumbers: labels.length,
      conditionsLoaded: true,
      numbers: labels.map((number) => {
        const mark = marks[number];
        return { id: number, number, status: mark === undefined || mark === "ahead" ? null : mark, lessonMark: "past" as const, inHomeworkUntil: mark === "ahead" ? iso(DAY) : null, conditionLatex: null };
      }),
    },
  ];
  // 1 — counted for all; 2 — for one; 3 — for two; 4 — a homework ahead of all; 5 — of one, beside a red mark of another.
  const vera = { name: "Вера Гришина", topics: bankOf({ 1: "GREEN", 2: "YELLOW", 3: "GREEN", 4: "ahead", 5: "ahead" }) };
  const kirill = { name: "Кирилл Зайцев", topics: bankOf({ 1: "YELLOW", 3: "GREEN", 4: "ahead", 5: "RED" }) };
  const sasha = { name: "Саша Ким", topics: bankOf({ 1: "GREEN", 2: "ahead", 4: "ahead" }) };
  const numbers = (...members: Parameters<typeof groupPickerTopics>[1]) => groupPickerTopics(bankOf({ 5: "GREEN" }), members, GROUP_TEXTS)[0]!.numbers;
  const said = (...members: Parameters<typeof groupPickerTopics>[1]) => numbers(...members).map((entry) => entry.blockedReason ?? entry.note ?? null);

  const three = numbers(vera, kirill, sasha);
  assert.deepEqual(said(vera, kirill, sasha), ["Уже засчитан всем", "Вера не получит: уже засчитан", "Вера, Кирилл не получат: уже засчитан", "Уже в ДЗ: Вера, Кирилл, Саша", "Уже в ДЗ: Вера"]);
  // Only what is counted for all is locked; what all have at home goes into the fold «Уже заданы», what some have does not.
  assert.deepEqual(three.map((entry) => [Boolean(entry.blockedReason), entry.given === true]), [[true, false], [false, false], [false, false], [false, true], [false, false]]);
  // A mark is said about nobody, the one of the student the form was opened for neither.
  assert.ok(three.every((entry) => entry.status === undefined && entry.lessonMark === null && entry.inHomeworkUntil === null));

  // With one of them gone a number that was counted for the others is locked again.
  assert.equal(said(vera, kirill)[2], "Уже засчитан всем");
  // A form that could not be read: nothing is said about him, and nothing is «for all».
  assert.deepEqual(said(vera, { ...kirill, topics: null })[0], "Вера не получит: уже засчитан");
  assert.equal(said({ ...vera, topics: null }, { ...kirill, topics: null }).every((text) => text === null), true);
  // Nobody is ticked: the bare bank.
  assert.ok(numbers().every((entry) => entry.status === undefined && !entry.blockedReason && !entry.note && !entry.given));
  // Two of one first name: who of them is said, also where only one is named.
  assert.equal(plain(said(vera, { name: "Вера Котова", topics: bankOf({}) })[1]), "Вера Гришина не получит: уже засчитан");
  // From the fourth name on they are counted.
  const many = ["Анна", "Борис", "Вера", "Глеб", "Даша"].map((name) => ({ name, topics: bankOf({ 1: "GREEN" }) }));
  assert.equal(plain(said(...many, { name: "Егор", topics: bankOf({}) })[0]), "Анна, Борис, Вера и ещё 2 не получат: уже засчитан");
});

test("countedToLeave: whose set made by hand has to lose what he has counted, and what stays of it (102 · 2.1)", () => {
  const items = [item("112"), item("118"), item("204")];
  const leave = countedToLeave([
    participant("nothing", { items }),
    participant("some", { items, statuses: { num_112: "GREEN", num_118: "YELLOW", num_204: "RED", num_999: "GREEN" } }),
    participant("all", { items: [item("112")], statuses: { num_112: "GREEN" } }),
    participant("empty", { items: [], statuses: { num_112: "GREEN" } }),
  ]);
  assert.deepEqual(leave, [
    { participantId: "some", rest: ["num_204"], known: ["num_112", "num_118", "num_204"] },
    { participantId: "all", rest: [], known: ["num_112"] },
  ]);
});

const formOf = (members: { id: string; name: string }[], topics: ComposeBoardTopic[]) => ({ members: members.map((member) => ({ ...member, login: null, aiByNoteOnly: false })), topics });
const composeTopic = (id: string, title: string, numbers: [string, "GREEN" | "YELLOW" | "RED" | null][]): ComposeBoardTopic => ({
  id,
  title,
  totalNumbers: numbers.length,
  conditionsLoaded: false,
  numbers: numbers.map(([number, status]) => ({ id: `num_${number}`, number, status, lessonMark: null, inHomeworkUntil: null, conditionLatex: null })),
});
const POLINA = { id: "usr_polina", name: "Полина" };
const LOGS = composeTopic("top_log", "Логарифмические уравнения", [["203", "GREEN"], ["204", null], ["205", "RED"], ["206", "YELLOW"]]);

test("draftFormStart: the fields of a form handed over by another screen; nothing handed over — the form's own defaults", () => {
  const now = new Date(NOW);
  // Half an hour a day is what the app offers (102 · 10.6); the server takes an hour when nothing is sent.
  const empty = { deadlineAt: "", dailyMinutes: 30, teacherNote: "", numberIds: [], mode: null };
  const form = formOf([POLINA], [LOGS]);
  assert.deepEqual(draftFormStart(null, form, now, MSK), empty);
  // The same wish for somebody else: the student is not named, any will do; the deadline is shown on the device's clock.
  assert.deepEqual(draftFormStart({ deadlineAt: "2026-11-20T17:00:00.000Z", note: "логарифмы, 4 задачи", minutes: 45 }, form, now, MSK), {
    ...empty,
    deadlineAt: "2026-11-20T20:00",
    dailyMinutes: 45,
    teacherNote: "логарифмы, 4 задачи",
  });
  // A deadline that has passed is not offered.
  assert.equal(draftFormStart({ deadlineAt: iso(-1000), note: "логарифмы" }, form, now, MSK).deadlineAt, "");
  // About another student, or about one while the form is for a class: not taken.
  assert.deepEqual(draftFormStart({ studentId: "usr_ilya", note: "логарифмы" }, form, now, MSK), empty);
  assert.deepEqual(draftFormStart({ studentId: "usr_polina", note: "логарифмы" }, formOf([POLINA, { id: "usr_ilya", name: "Илья" }], [LOGS]), now, MSK), empty);
  assert.equal(draftFormStart({ studentId: "usr_polina", note: "логарифмы" }, form, now, MSK).teacherNote, "логарифмы");
  // The minutes of the last homework, where the other screen has said nothing of them (round 10).
  assert.equal(draftFormStart(null, form, now, MSK, 20).dailyMinutes, 20);
  assert.equal(draftFormStart({ note: "логарифмы", minutes: 45 }, form, now, MSK, 20).dailyMinutes, 45);
});

test("noticeIsAbout: under «Софья Орлова» stands no «ДЗ выдано: Лев»; an error of the whole draft is everybody's (Игорь, round 10)", () => {
  assert.equal(noticeIsAbout({ participantIds: ["lev"] }, "sofia"), false);
  assert.equal(noticeIsAbout({ participantIds: ["lev", "sofia"] }, "sofia"), true);
  assert.equal(noticeIsAbout({}, "sofia"), true);
});

test("draftFormStart: numbers open the form on «Выбрать вручную»; the ones this student has counted, or gone ones, are left out", () => {
  const form = formOf([POLINA], [LOGS]);
  const start = draftFormStart({ numberIds: ["num_203", "num_205", "num_206", "num_204", "num_gone"] }, form, new Date(NOW), MSK);
  assert.deepEqual([start.mode, start.numberIds], ["manual", ["num_205", "num_204"]]);
  // Nothing of them is left: an empty grid would be a riddle, the form opens as usual.
  assert.equal(draftFormStart({ numberIds: ["num_203"] }, form, new Date(NOW), MSK).mode, null);
});

test("sameDraftSeed: the wish and the minutes with the deadline; of a set nobody asked for in words — its numbers", () => {
  const plan = { deadlineAt: iso(5 * DAY) };
  assert.deepEqual(sameDraftSeed(plan, [item("204")], { note: "логарифмы, 4 задачи", minutes: 45 }), { deadlineAt: plan.deadlineAt, note: "логарифмы, 4 задачи", minutes: 45 });
  assert.deepEqual(sameDraftSeed(plan, [item("204")], { note: "", minutes: 45 }), { deadlineAt: plan.deadlineAt, numberIds: ["num_204"] });
  assert.deepEqual(sameDraftSeed({ deadlineAt: null }, [item("204")], null), { numberIds: ["num_204"] });
  assert.deepEqual(sameDraftSeed({ deadlineAt: null }, [], null), {});
});

test("draftAddTopic: the topic of the set; of an empty one — the topic it was asked for", () => {
  const bank = [
    { topicId: "top_linear", topicTitle: "Линейные уравнения", numbers: [{ id: "num_112", number: "112" }] },
    { topicId: "top_log", topicTitle: "Логарифмические уравнения", numbers: [{ id: "num_204", number: "204" }] },
  ];
  assert.equal(draftAddTopic(bank, [item("204")], "линейные уравнения"), "top_log");
  assert.equal(draftAddTopic(bank, [], "Логарифмы, 4 задачи, от простых к сложным"), "top_log");
  assert.equal(draftAddTopic(bank, [], "что-нибудь попроще"), null);
  assert.equal(draftAddTopic(bank, [], ""), null);
});

test("otherDraftsOf: up to two other drafts that hold numbers", () => {
  const draft = (id: string, numbersCount: number) => ({ id, title: id, deadlineAt: null, numbersCount, selecting: false });
  const drafts = [draft("hp_this", 3), draft("hp_empty", 0), draft("hp_a", 4), draft("hp_b", 1), draft("hp_c", 2)];
  assert.deepEqual(otherDraftsOf(drafts, "hp_this").map((entry) => entry.id), ["hp_a", "hp_b"]);
  assert.deepEqual(otherDraftsOf([draft("hp_this", 3)], "hp_this"), []);
});

test("draftPickerTopics: the draft's topics first, without the numbers of the set; an empty topic is dropped", () => {
  const bank = [
    { topicId: "a", topicTitle: "A", numbers: [{ id: "a1", number: "1" }, { id: "a2", number: "2" }] },
    { topicId: "b", topicTitle: "B", numbers: [{ id: "b1", number: "3" }] },
    { topicId: "c", topicTitle: "C", numbers: [{ id: "c1", number: "4" }, { id: "c2", number: "5" }] },
  ];
  const topics = draftPickerTopics(bank, { topicIds: ["c"], existingIds: ["b1", "c1"], statuses: { c2: "YELLOW" }, inHomeworkUntil: { a1: iso(DAY) } }, "уже засчитан");
  assert.deepEqual(topics.map((topic) => [topic.id, topic.totalNumbers]), [["c", 1], ["a", 2]]);
  assert.deepEqual(topics[0]?.numbers[0], { id: "c2", number: "5", status: "YELLOW", lessonMark: null, inHomeworkUntil: null, note: null, blockedReason: "уже засчитан" });
  assert.deepEqual(topics[1]?.numbers.map((entry) => [entry.status, entry.inHomeworkUntil, entry.blockedReason]), [[null, iso(DAY), null], [null, null, null]]);
  assert.deepEqual([draftRoom(0), draftRoom(38), draftRoom(45)], [40, 2, 0]);
  // A warning, not a lock: the number can be picked.
  const noteOf = (id: string) => (id === "a2" ? "На занятии сегодня, ещё без отметки" : null);
  const noted = draftPickerTopics(bank, { topicIds: [], existingIds: [], statuses: {}, inHomeworkUntil: {}, noteOf }, "уже засчитан");
  assert.deepEqual(noted[0]?.numbers.map((entry) => [entry.note, entry.blockedReason]), [[null, null], ["На занятии сегодня, ещё без отметки", null]]);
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

test("draftChoice: the first counted number, else the first", () => {
  assert.equal(draftChoice([item("120"), item("124", { studentStatus: "YELLOW" }), item("127", { studentStatus: "RED" })])?.number, "124");
  assert.equal(draftChoice([item("120"), item("127", { studentStatus: "RED" })])?.number, "120");
  assert.equal(draftChoice([]), null);
});

test("withLessonHomework: the newest draft of a lesson first, each once, ten at most", () => {
  assert.deepEqual(withLessonHomework([], "hp_1"), ["hp_1"]);
  assert.deepEqual(withLessonHomework(["hp_2", "hp_1"], "hp_1"), ["hp_1", "hp_2"]);
  const many = Array.from({ length: 12 }, (_, index) => `hp_${index}`).reduce<readonly string[]>((ids, id) => withLessonHomework(ids, id), []);
  assert.equal(many.length, 10);
  assert.equal(many[0], "hp_11");
});

test("givenHomework and homeworkGivenTo: who has the homework of a lesson now, and until when", () => {
  const older = { ...boardOf([participant("lev", { issuedAssignmentId: "hw_1" }), participant("maria", { issuedAssignmentId: "hw_2" })]), deadlineAt: iso(DAY) };
  // A cancelled homework has lost its stamp: a draft again.
  const newer = { ...boardOf([participant("lev", { issuedAssignmentId: "hw_3" }), participant("zahar")]), deadlineAt: iso(3 * DAY) };
  assert.deepEqual(givenHomework(newer), { issued: ["lev"], drafted: ["zahar"] });
  assert.deepEqual([...homeworkGivenTo([newer, older])], [["usr_lev", iso(3 * DAY)], ["usr_maria", iso(DAY)]]);
});

test("memberFact: «ДЗ уже выдано», else «не был», else «решено 4 из 9»", () => {
  const result = (...results: (LessonBoardItem["result"])[]) => results.map((value) => ({ result: value }) as LessonBoardItem);
  const participants = [
    { studentId: "polina", attendance: "PRESENT" as const, items: result("SOLVED", "PARTIAL", "NOT_SOLVED", "SKIPPED") },
    { studentId: "maria", attendance: "ABSENT" as const, items: result("SKIPPED") },
    { studentId: "empty", attendance: "PRESENT" as const, items: [] },
  ];
  const fact = (id: string, given = new Map<string, string | null>()) => memberFact(id, given, participants);
  assert.deepEqual(fact("polina"), { kind: "solved", solved: 2, total: 4 });
  assert.deepEqual(fact("maria"), { kind: "away", attendance: "ABSENT" });
  assert.deepEqual(fact("maria", new Map([["maria", iso(DAY)]])), { kind: "given", until: iso(DAY) });
  assert.deepEqual(fact("polina", new Map([["polina", null]])), { kind: "given", until: null });
  assert.equal(fact("empty"), null);
  // The lesson is not read yet: the names stand alone.
  assert.equal(memberFact("polina", new Map(), []), null);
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

test("markDraftIssued / markDraftUnissued: the stamps of an issue and of its undo, on the board before it is read again", () => {
  const board = boardOf([participant("a", { items: [item("1")] }), participant("b", { items: [item("2")] }), participant("c", { issuedAssignmentId: "hw_old", issuedAt: iso(-DAY) })]);
  const issued = markDraftIssued(board, [{ participantId: "a", studentId: "usr_a", name: "a", assignmentId: "hw_a" }], iso(0));
  assert.deepEqual(issued.participants.map((entry) => [entry.issuedAssignmentId, entry.issuedAt]), [["hw_a", iso(0)], [null, null], ["hw_old", iso(-DAY)]]);
  // Of a partial issue only the ones who got it are frozen; the rest can still be issued.
  assert.equal(issued.participants[1], board.participants[1]);
  assert.equal(countIssued(issued.participants), 2);
  assert.equal(countIssuable(issued.participants), 1);
  assert.equal(stillIssued(["hw_a"], issued.participants), true);

  const undone = markDraftUnissued(issued, ["hw_a"]);
  assert.deepEqual(undone.participants.map((entry) => entry.issuedAssignmentId), [null, null, "hw_old"]);
  assert.equal(undone.participants[0]?.issuedAt, null);
  assert.equal(countIssuable(undone.participants), 2);
});

test("markDraftUnissued: the numbers of the cancelled homework are not «уже в ДЗ» till its deadline any more", () => {
  const until = iso(4 * DAY);
  const issued = { ...boardOf([participant("a", { items: [item("1"), item("2")], issuedAssignmentId: "hw_a", issuedAt: iso(0), inHomeworkUntil: {} })]), deadlineAt: until };
  const [first, second] = issued.participants[0]!.items.map((entry) => entry.homeworkNumberId);
  issued.participants[0]!.inHomeworkUntil = { [first!]: until, [second!]: iso(DAY), other: until };
  // The second one is in another homework as well, and a number that is not of this set is none of its business.
  assert.deepEqual(markDraftUnissued(issued, ["hw_a"]).participants[0]!.inHomeworkUntil, { [second!]: iso(DAY), other: until });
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

test("issuedText: one student with his numbers, several by their first names, and until when", () => {
  const ru = { one: ["ДЗ выдано: {name}, {n} номер, до {when}", "ДЗ выдано: {name}, {n} номера, до {when}", "ДЗ выдано: {name}, {n} номеров, до {when}"], many: "ДЗ выдано: {names}, до {when}", andMore: "и ещё {n}" };
  const names = ["Саша Ким", "Артём Белов", "Кирилл Зайцев", "Полина Морозова", "Артём Жуков"];
  const board = { deadlineAt: "2026-11-19T17:00:00.000Z", participants: names.map((name, index) => ({ id: `lp_${name}`, items: new Array(index + 2).fill(null) })) };
  const said = (count: number, locale: "ru" | "en" = "ru", texts = ru) => issuedText(names.slice(0, count).map(who), board, texts, NOW, locale, MSK).replace(/\u00a0/g, " ");
  assert.equal(said(1), "ДЗ выдано: Саша Ким, 2 номера, до чт, 19 ноября, 20:00");
  assert.equal(said(3), "ДЗ выдано: Саша, Артём, Кирилл, до чт, 19 ноября, 20:00");
  // Two of one first name are told apart; the fourth and the fifth are counted.
  assert.equal(said(5), "ДЗ выдано: Саша, Артём Белов, Кирилл и ещё 2, до чт, 19 ноября, 20:00");
  const en = { one: ["Homework assigned: {name}, {n} problem, due {when}", "Homework assigned: {name}, {n} problems, due {when}"], many: "", andMore: "" };
  assert.equal(said(1, "en", en), "Homework assigned: Саша Ким, 2 problems, due Thu 19 November, 20:00");
  // The figure is never left alone at the end of a line.
  assert.ok(issuedText([who("Саша Ким")], board, ru, NOW, "ru", MSK).includes("2\u00a0номера"));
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
  // Full once, with room again since: no failure of the set.
  assert.equal(shownPlanError(failed("setFull"), deadline), null);
  // The sentence rows of the database had before the codes.
  assert.equal(shownPlanError({ items: [], issuedAssignmentId: null, planError: "Дедлайн уже в прошлом или тема не задана — создайте новый черновик." }, deadline), null);
});

test("stillIssued: every homework of the issue is still the participants' own", () => {
  const board = [participant("a", { issuedAssignmentId: "hw_a" }), participant("b", { issuedAssignmentId: "hw_b" }), participant("c")];
  assert.equal(stillIssued(["hw_a"], board), true);
  assert.equal(stillIssued(["hw_a", "hw_b"], board), true);
  assert.equal(stillIssued(["hw_a", "hw_c"], board), false);
});
