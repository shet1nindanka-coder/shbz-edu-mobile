// `planner` member of the mock backend — sets of a participant (save, regenerate), lesson results and the
// deferred AI plan generation on the mock clock (docs/spec/05-teacher-lessons-plans.md §3.6 – §3.8, §4.2 – §4.7;
// 90-addendum-3 §9 item 4; 90-addendum-6 §5, §6.4, §9).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { LessonItemResult } from "../src/api/types";
import { AI_BUDGET_WINDOW_MS } from "../src/api/types";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { planErrorText } from "../src/domain/plan-error";
import { getDictionary } from "../src/i18n/get-dictionary";
import { format } from "../src/lib/i18n/format";
import type { RealtimeEventInput } from "../src/mock/rules/realtime";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();
const ru = getDictionary("ru");
const en = getDictionary("en");

/** `les_tomorrow_group` starts tomorrow at 17:00 Moscow time: TEST_T0 is 12:00 Moscow time. */
const TOMORROW_START = 29 * HOUR_MS;
/** `les_igor_1` starts the day after tomorrow at 15:00 Moscow time. */
const IGOR_START = 51 * HOUR_MS;

const ANNA = "teacher@example.com";
const DEV = "dev@example.com";

const SUMMARY_NEW_RU = "Новые номера по порядку задачника: от коротких к более длинным.";
const SUMMARY_MIXED_RU = "Сначала возвращаемся к номерам, которые раньше не получились, затем идём по новым в порядке задачника.";
const SUMMARY_NEW_EN = "New problems in book order: from short ones to longer ones.";
const GAP_COMMENT_RU = "Пробел: номер уже разбирали, но он не получился.";
const GAP_COMMENT_EN = "Gap: the problem was already covered but did not work out.";

async function rejects(promise: Promise<unknown>, code: AnyApiErrorCode, status: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return error;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

async function signedIn(login: string, options?: Parameters<typeof createTestMock>[0]): Promise<TestMock> {
  const mock = createTestMock(options);
  await mock.api.ready();
  await mock.signIn(login);
  return mock;
}

function captureEvents(mock: TestMock): RealtimeEventInput[] {
  const events: RealtimeEventInput[] = [];
  const publish = mock.ctx.realtime.publish;
  mock.ctx.realtime.publish = (event) => {
    events.push(event);
    publish(event);
  };
  return events;
}

const pid = (lessonId: string, student: string) => `lp_${lessonId}_${student}`;
const iid = (lessonId: string, student: string, label: string) => `li_${lessonId}_${student}_${label}`;
const num = (label: string) => `num_${label}`;
const statusOf = (mock: TestMock, studentId: string, label: string) => mock.ctx.q.status(studentId, num(label));
const planJobs = (mock: TestMock, refId?: string) => mock.store.jobs.filter((job) => job.kind === "planGeneration" && (refId === undefined || job.refId === refId));
const budgetHits = (mock: TestMock) => mock.store.limiterBuckets.get("api:ai-plans:global|global")?.hits;
const labelsOf = (mock: TestMock, participantId: string) => mock.ctx.q.items(participantId).map((item) => mock.store.numbers.get(item.homeworkNumberId)!.number);
const lastAudit = (mock: TestMock) => mock.store.auditLogs.all().at(-1)!;
/** The last row of the AI category (a lesson deleted after the generation adds a DATA row on top). */
const lastAiAudit = (mock: TestMock) => mock.store.auditLogs.filter((row) => row.category === "AI").at(-1)!;
const aiAuditCount = (mock: TestMock) => mock.store.auditLogs.filter((row) => row.category === "AI").length;

/** Creates an AI lesson for one student and returns the ids. */
async function newLesson(mock: TestMock, studentId: string, input: { topicIds?: string[]; durationMinutes?: number; speed?: number | null } = {}) {
  const { lessonId, plan } = await mock.api.planner.createLesson({
    startsAt: iso(DAY_MS),
    studentIds: [studentId],
    topicIds: input.topicIds ?? ["top_linear"],
    durationMinutes: input.durationMinutes,
    ...(input.speed !== undefined ? { speeds: { [studentId]: input.speed } } : {}),
  });
  assert.equal(plan, "queued");
  return { lessonId, participantId: mock.store.participants.by("lessonId", lessonId)[0]!.id };
}

describe("planner.saveLessonItems", () => {
  it("replaces a set differentially: kept rows keep their ids, new numbers are NEW, parts and order follow the lists", async () => {
    const mock = await signedIn(ANNA);
    const participantId = pid("les_manual", "ilya");
    const events = captureEvents(mock);
    const stored = mock.store.participants.get(participantId)!;
    const planState = [stored.planGeneratedAt, stored.planError, stored.planSummary];

    const items = await mock.api.planner.saveLessonItems("les_manual", participantId, [num("508"), num("505"), num("509")], [num("510"), num("506")]);
    assert.deepEqual(items.map((item) => [item.id.startsWith("li_les_manual_") ? item.id : "new", item.number, item.isExtra, item.reason]), [
      [iid("les_manual", "ilya", "508"), "508", false, "NEW"],
      [iid("les_manual", "ilya", "505"), "505", false, "NEW"],
      ["new", "509", false, "NEW"],
      ["new", "510", true, "NEW"],
      [iid("les_manual", "ilya", "506"), "506", true, "NEW"],
    ]);
    assert.deepEqual(mock.ctx.q.items(participantId).map((item) => item.order), [0, 1, 2, 3, 4]);
    assert.equal(mock.store.lessonItems.has(iid("les_manual", "ilya", "507")), false);
    const added = items[2]!;
    assert.deepEqual([added.minutes, added.comment, added.result, added.submission, added.topicTitle, added.studentStatus], [null, null, null, null, "Текстовые задачи", null]);
    assert.equal(added.conditionLatex, mock.store.numbers.get(num("509"))!.conditionLatex);
    // A set built by hand is ready: the old plan error goes away, the summary stays; nobody is notified.
    const participant = mock.store.participants.get(participantId)!;
    assert.deepEqual([participant.planGeneratedAt, participant.planError, participant.planSummary], [planState[0] ?? TEST_T0, null, planState[2]]);
    assert.deepEqual(events, []);
    // The changed set is stamped on the lesson: the board adds «набор изменён вручную» to the AI summary.
    const params = mock.store.lessons.get("les_manual")!.planParams;
    assert.ok(params && "durationMinutes" in params);
    assert.equal(params.manualEdits?.[participantId], TEST_T0);

    // The board reads the same set.
    const board = await mock.api.planner.getLessonBoard("les_manual");
    assert.deepEqual(board.participants[0]!.items, items);

    // An empty list clears the set.
    assert.deepEqual(await mock.api.planner.saveLessonItems("les_manual", participantId, []), []);
    assert.equal(mock.ctx.q.items(participantId).length, 0);
  });

  it("normalises the lists: trim, blanks, duplicates, main wins over extra, unknown ids dropped; 40 per part, nothing is cut", async () => {
    const mock = await signedIn(ANNA);
    const participantId = pid("les_manual", "ilya");
    const p = mock.api.planner;

    const cleaned = await p.saveLessonItems("les_manual", participantId, [` ${num("505")} `, num("505"), "", "num_unknown"], [num("505"), num("506"), num("506"), "  "]);
    assert.deepEqual(cleaned.map((item) => [item.number, item.isExtra]), [["505", false], ["506", true]]);

    const word = mock.ctx.q.numbersOfTopic("top_word").map((number) => number.id);
    assert.equal(word.length, 40);
    // 41 numbers in a part: refused, nothing is written (owner 18.12.2026).
    const main41 = await rejects(p.saveLessonItems("les_manual", participantId, [...word, num("112")]), "tooManyMain", 400);
    assert.deepEqual([main41.message, main41.params], [format(ru.apiPlanner.lessonItems.tooManyMain, { max: 40 }), { max: 40 }]);
    const extra41 = await rejects(p.saveLessonItems("les_manual", participantId, [num("112")], [...word, num("113")]), "tooManyExtra", 400);
    assert.deepEqual([extra41.message, extra41.params], [format(ru.apiPlanner.lessonItems.tooManyExtra, { max: 40 }), { max: 40 }]);
    assert.deepEqual(labelsOf(mock, participantId), ["505", "506"]);
    // 40 in each part.
    const rest = mock.store.numbers.filter((number) => !word.includes(number.id)).map((number) => number.id);
    const full = await p.saveLessonItems("les_manual", participantId, word, rest.slice(0, 40));
    assert.deepEqual([full.filter((item) => !item.isExtra).length, full.filter((item) => item.isExtra).length], [40, 40]);
    assert.deepEqual(mock.ctx.q.items(participantId).map((item) => item.order), Array.from({ length: 80 }, (_, index) => index));

    // A set that was over the limit before the rule: it may be shortened and reordered, not grown.
    const grown = rest.slice(0, 5).map((homeworkNumberId, index) => ({ ...mock.ctx.q.items(participantId)[0]!, id: `li_old_${index}`, homeworkNumberId, order: 100 + index }));
    await p.saveLessonItems("les_manual", participantId, word);
    for (const row of grown) mock.store.lessonItems.insert(row);
    const all = mock.ctx.q.items(participantId).map((item) => item.homeworkNumberId);
    assert.equal(all.length, 45);
    assert.equal((await p.saveLessonItems("les_manual", participantId, all.slice(1))).length, 44);
    await rejects(p.saveLessonItems("les_manual", participantId, [...all.slice(1), rest[6]!, rest[7]!]), "tooManyMain", 400);

    const invalid = await rejects(p.saveLessonItems("les_manual", participantId, "num_505" as unknown as string[]), "numbersRequired", 400);
    assert.equal(invalid.message, ru.apiPlanner.lessonItems.numbersRequired);
    await rejects(p.saveLessonItems("les_manual", participantId, undefined as unknown as string[]), "numbersRequired", 400);
    assert.equal(mock.ctx.q.items(participantId).length, 44);
  });

  it("two leaders edit one set at once: with `known` nobody's numbers disappear (95-sync-lessons §2.4.8)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const student = pid("les_live", "kirill");
    await p.saveLessonItems("les_live", student, []);
    // Both boards show an empty set; each adds a number of his own.
    await p.saveLessonItems("les_live", student, [num("112")], [], []);
    const igor = "teacher2@example.com";
    await mock.signIn(igor);
    const second = await mock.api.planner.saveLessonItems("les_live", student, [num("113")], [num("118")], []);
    assert.deepEqual(second.map((item) => [item.number, item.isExtra]), [["112", false], ["113", false], ["118", true]]);

    // The first board has seen 112 only: it takes its own number out, the colleague's ones stay.
    await mock.signIn(ANNA);
    const third = await p.saveLessonItems("les_live", student, [], [], [num("112")]);
    assert.deepEqual(third.map((item) => [item.number, item.isExtra]), [["113", false], ["118", true]]);
    // Without `known` (an old client) the list replaces the whole set.
    assert.deepEqual((await p.saveLessonItems("les_live", student, [num("120")])).map((item) => item.number), ["120"]);
  });

  it("refuses to remove a number the student has handed in; moving it between parts is fine", async () => {
    const mock = await signedIn(ANNA);
    const participantId = pid("les_live", "polina");
    const p = mock.api.planner;
    const before = labelsOf(mock, participantId);
    assert.deepEqual(before, ["010203", "010204", "010205", "010206", "010207", "010208", "010209", "010210", "010211"]);

    const blocked = await rejects(p.saveLessonItems("les_live", participantId, before.slice(2).map(num)), "blockedNumbers", 409);
    assert.equal(blocked.message, format(ru.apiPlanner.lessonItems.blockedNumbers, { numbers: "010203, 010204" }));
    assert.deepEqual(blocked.params, { numbers: "010203, 010204" });
    assert.deepEqual(blocked.details, { numbers: ["010203", "010204"] });
    // Nothing was written, not even the removal of the unrelated numbers in the same request.
    assert.deepEqual(labelsOf(mock, participantId), before);
    await rejects(p.saveLessonItems("les_live", participantId, []), "blockedNumbers", 409);

    // Reorder, move a handed-in number to the extra part, drop one without submissions: allowed.
    const main = ["010204", "010205", "010206", "010207", "010208", "010209"].map(num);
    const saved = await p.saveLessonItems("les_live", participantId, main, [num("010203"), num("010210")]);
    assert.deepEqual(saved.map((item) => [item.number, item.isExtra]), [
      ["010204", false], ["010205", false], ["010206", false], ["010207", false], ["010208", false], ["010209", false], ["010203", true], ["010210", true],
    ]);
    const moved = saved.find((item) => item.number === "010203")!;
    // The row is the same one: result and submissions survive.
    assert.deepEqual([moved.id, moved.result, moved.submission?.verdict], [iid("les_live", "polina", "010203"), "SOLVED", "CORRECT"]);
    assert.equal(mock.store.lessonItems.has(iid("les_live", "polina", "010211")), false);

    const english = await signedIn(ANNA, { locale: "en" });
    const text = (await rejects(english.api.planner.saveLessonItems("les_live", participantId, []), "blockedNumbers", 409)).message;
    // An empty list removes every handed-in number at once: all of them are named.
    assert.equal(text, format(getDictionary("en").apiPlanner.lessonItems.blockedNumbers, { numbers: "010203, 010204, 010205, 010206, 010207, 010208, 010209" }));
  });

  it("holds a marked number like a handed-in one, «не успел» does not; a set saved by hand clears a plan error", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Without its row the mark would be gone and the colour would stay in the progress with no lesson behind it.
    mock.clock.advance(TOMORROW_START);
    const artem = pid("les_tomorrow_group", "artem");
    const marked = iid("les_tomorrow_group", "artem", "401");
    await p.setItemResult("les_tomorrow_group", artem, marked, "SOLVED");
    const rest = labelsOf(mock, artem).filter((label) => label !== "401").map(num);
    assert.deepEqual((await rejects(p.saveLessonItems("les_tomorrow_group", artem, rest), "blockedNumbers", 409)).params, { numbers: "401" });
    await p.setItemResult("les_tomorrow_group", artem, marked, "SKIPPED");
    assert.equal((await p.saveLessonItems("les_tomorrow_group", artem, rest)).length, rest.length);

    // A failed participant can always be edited by hand. An empty set keeps the error…
    const failed = pid("les_unscheduled", "artem");
    assert.deepEqual(await p.saveLessonItems("les_unscheduled", failed, []), []);
    assert.equal(mock.store.participants.get(failed)!.planError, "plan-error:failed");
    // …a non-empty one makes the set ready (93 §3.5 rule 7).
    assert.equal((await p.saveLessonItems("les_unscheduled", failed, [num("204")])).length, 1);
    const row = mock.store.participants.get(failed)!;
    assert.deepEqual([row.planError, row.planGeneratedAt], [null, iso(TOMORROW_START)]);
    const board = await p.getLessonBoard("les_unscheduled");
    const participant = board.participants.find((entry) => entry.id === failed)!;
    assert.deepEqual([participant.planError, participant.planGeneratedAt], [null, iso(TOMORROW_START)]);
  });

  it("serves homework drafts too, and freezes an issued participant", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const ilya = pid("hp_ready", "ilya");
    const saved = await p.saveLessonItems("hp_ready", ilya, ["010211", "010212", "010213", "010203"].map(num), []);
    assert.deepEqual(saved.map((item) => item.number), ["010211", "010212", "010213", "010203"]);
    assert.deepEqual((await p.getHomeworkPlanBoard("hp_ready")).participants[0]!.items.map((item) => item.number), ["010203", "010211", "010212", "010213"]);

    const issued = await rejects(p.saveLessonItems("hp_issued", pid("hp_issued", "artem"), []), "homeworkAlreadyIssued", 409);
    assert.equal(issued.message, ru.apiPlanner.lessonItems.homeworkAlreadyIssued);
    // A cancelled homework has taken its stamp along: the set is a draft again (98 R20).
    assert.deepEqual((await p.saveLessonItems("hp_issued", pid("hp_issued", "polina"), [num("223")])).map((item) => item.number), ["223"]);
    // The issued check comes before the shape check.
    await rejects(p.saveLessonItems("hp_issued", pid("hp_issued", "artem"), null as unknown as string[]), "homeworkAlreadyIssued", 409);
  });

  it("answers 404 for a foreign or mismatched participant; is limited to 60 per minute", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const missing = await rejects(p.saveLessonItems("les_manual", pid("les_live", "polina"), []), "participantNotFound", 404);
    assert.equal(missing.message, ru.apiPlanner.lessonItems.participantNotFound);
    await rejects(p.saveLessonItems("les_igor_1", pid("les_igor_1", "sofia"), []), "participantNotFound", 404);
    await rejects(p.saveLessonItems("les_manual", "lp_nope", []), "participantNotFound", 404);
    await rejects(p.saveLessonItems("nope", pid("les_manual", "ilya"), []), "participantNotFound", 404);

    mock.ctx.limits.exhaust("api:lesson-items", "usr_anna");
    await rejects(p.saveLessonItems("les_manual", pid("les_manual", "ilya"), []), "rateLimited", 429);
    assert.equal(mock.ctx.q.items(pid("les_manual", "ilya")).length, 4);

    const dev = await signedIn(DEV);
    assert.equal((await dev.api.planner.saveLessonItems("les_igor_1", pid("les_igor_1", "sofia"), [num("301")])).length, 1);
  });
});

/** Marks a number and answers what it left behind: the result and the colour of the number in the student's progress. */
async function mark(mock: TestMock, lessonId: string, participantId: string, itemId: string, result: LessonItemResult | null) {
  const saved = await mock.api.planner.setItemResult(lessonId, participantId, itemId, result);
  // The server's clock right after the write: a board read earlier has not seen this mark (`applyPendingMarks`).
  assert.equal(saved.savedAt, mock.ctx.nowIso());
  const participant = mock.store.participants.get(participantId)!;
  return { result: saved.result, colour: mock.ctx.q.status(participant.studentId, mock.store.lessonItems.get(itemId)!.homeworkNumberId)?.status ?? null };
}

describe("planner.setItemResult", () => {
  it("refuses a result before the lesson opens; clearing one is always allowed", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_tomorrow_group", "artem");
    const item = iid("les_tomorrow_group", "artem", "401");
    const early = await rejects(p.setItemResult("les_tomorrow_group", participantId, item, "SOLVED"), "lessonNotStarted", 409);
    assert.equal(early.message, ru.apiPlanner.lessonResult.notStarted);
    assert.deepEqual(await mark(mock, "les_tomorrow_group", participantId, item, null), { result: null, colour: null });
    assert.equal(statusOf(mock, "usr_artem", "401"), undefined);
    // A lesson without a time keeps its stored status (PLANNED): no result either.
    const unscheduled = pid("les_unscheduled", "polina");
    const [unscheduledItem] = await p.saveLessonItems("les_unscheduled", unscheduled, [num("204")]);
    await rejects(p.setItemResult("les_unscheduled", unscheduled, unscheduledItem!.id, "SOLVED"), "lessonNotStarted", 409);
    // Five minutes before the start the lesson opens, and so do the results.
    mock.clock.advance(TOMORROW_START - 5 * MINUTE_MS);
    assert.deepEqual(await mark(mock, "les_tomorrow_group", participantId, item, "SOLVED"), { result: "SOLVED", colour: "GREEN" });
    const english = await signedIn(ANNA, { locale: "en" });
    assert.equal((await rejects(english.api.planner.setItemResult("les_tomorrow_group", participantId, item, "PARTIAL"), "lessonNotStarted", 409)).message, en.apiPlanner.lessonResult.notStarted);
  });

  it("marks a result, mirrors it onto the number status and records history, journal and events", async () => {
    const mock = await signedIn(ANNA);
    mock.clock.advance(TOMORROW_START);
    const participantId = pid("les_tomorrow_group", "artem");
    const item = iid("les_tomorrow_group", "artem", "401");
    const set = (result: LessonItemResult | null) => mark(mock, "les_tomorrow_group", participantId, item, result);
    assert.equal(statusOf(mock, "usr_artem", "401"), undefined);
    const events = captureEvents(mock);

    assert.deepEqual(await set("SOLVED"), { result: "SOLVED", colour: "GREEN" });
    assert.equal(mock.store.lessonItems.get(item)?.result, "SOLVED");
    assert.deepEqual([statusOf(mock, "usr_artem", "401")?.status, statusOf(mock, "usr_artem", "401")?.statusChangedAt], ["GREEN", iso(TOMORROW_START)]);
    assert.deepEqual(events, [
      { kind: "student-progress-changed", studentId: "usr_artem", topicId: "top_systems" },
      { kind: "lesson-activity", lessonId: "les_tomorrow_group", teacherId: "usr_anna", studentId: "usr_artem" },
    ]);
    const history = () => mock.store.progressEvents.by("studentNumber", `usr_artem|${num("401")}`);
    const entry = history().at(-1)!;
    assert.deepEqual(
      [entry.source, entry.previousStatus, entry.requestedStatus, entry.status, entry.actorId, entry.actorName, entry.actorRole],
      ["lesson_teacher", null, "GREEN", "GREEN", "usr_anna", "Анна Петрова", "TEACHER"],
    );
    assert.deepEqual(entry.context, { lessonId: "les_tomorrow_group", itemId: item, lessonResult: "SOLVED" });
    assert.deepEqual([lastAudit(mock).action, lastAudit(mock).category, lastAudit(mock).actorId], ["progress.status", "DATA", "usr_anna"]);

    // The same value again is still written ("reaffirmed") and refreshes the mark time.
    mock.clock.advance(MINUTE_MS);
    assert.deepEqual(await set("SOLVED"), { result: "SOLVED", colour: "GREEN" });
    assert.equal(statusOf(mock, "usr_artem", "401")?.statusChangedAt, iso(TOMORROW_START + MINUTE_MS));
    assert.equal(history().at(-1)?.decision, "reaffirmed");

    // A lesson result overrides the status unconditionally — also downwards.
    assert.deepEqual(await set("PARTIAL"), { result: "PARTIAL", colour: "YELLOW" });
    assert.deepEqual(await set("NOT_SOLVED"), { result: "NOT_SOLVED", colour: "RED" });
    // "Not reached" after a real result clears the status…
    assert.deepEqual(await set("SKIPPED"), { result: "SKIPPED", colour: null });
    assert.equal(statusOf(mock, "usr_artem", "401")?.status, null);
    // …and clearing "not reached" changes nothing.
    assert.deepEqual(await set(null), { result: null, colour: null });
    assert.equal(mock.store.lessonItems.get(item)?.result, null);
    assert.equal(history().length, 6);
    assert.equal(events.length, 12);

    // Tapping the active button clears the result and the status it had set.
    await set("SOLVED");
    assert.deepEqual(await set(null), { result: null, colour: null });
  });

  it("a result that is taken off returns the colour the number had before the lesson (96 R16)", async () => {
    const mock = await signedIn(ANNA);
    mock.clock.advance(TOMORROW_START);
    const item = iid("les_tomorrow_group", "artem", "124");
    const set = (result: LessonItemResult | null) => mark(mock, "les_tomorrow_group", pid("les_tomorrow_group", "artem"), item, result);
    assert.equal(statusOf(mock, "usr_artem", "124")?.status, "RED");

    // A slip of the finger and its undo: the red mark from before the lesson is back, whatever was tapped between.
    assert.deepEqual(await set("SOLVED"), { result: "SOLVED", colour: "GREEN" });
    assert.deepEqual(await set("PARTIAL"), { result: "PARTIAL", colour: "YELLOW" });
    assert.deepEqual(await set(null), { result: null, colour: "RED" });
    await set("SOLVED");
    assert.deepEqual(await set("SKIPPED"), { result: "SKIPPED", colour: "RED" });

    // A colour somebody else set after the result is not the lesson's own: taking the result off leaves it alone.
    await set("SOLVED");
    mock.ctx.progress.write({ source: "teacher", status: "YELLOW", studentId: "usr_artem", homeworkNumberId: num("124") });
    assert.deepEqual(await set(null), { result: null, colour: "YELLOW" });
  });

  it("keeps the current status when the result carries none (null / SKIPPED without a previous result)", async () => {
    const mock = await signedIn(ANNA);
    mock.clock.advance(TOMORROW_START);
    const participantId = pid("les_tomorrow_group", "artem");
    assert.equal(statusOf(mock, "usr_artem", "124")?.status, "RED");
    const changedAt = statusOf(mock, "usr_artem", "124")?.statusChangedAt;
    assert.deepEqual(await mark(mock, "les_tomorrow_group", participantId, iid("les_tomorrow_group", "artem", "124"), "SKIPPED"), { result: "SKIPPED", colour: "RED" });
    assert.deepEqual(await mark(mock, "les_tomorrow_group", participantId, iid("les_tomorrow_group", "artem", "124"), null), { result: null, colour: "RED" });
    assert.equal(statusOf(mock, "usr_artem", "124")?.statusChangedAt, changedAt);
    // Still recorded in the history, as "no change".
    assert.equal(mock.store.progressEvents.by("studentNumber", `usr_artem|${num("124")}`).filter((event) => event.source === "lesson_teacher").length, 2);
  });

  it("is allowed while the lesson runs and after it ends, and re-marks an automatic result", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Finished weeks ago.
    assert.deepEqual(await mark(mock, "les_g1", pid("les_g1", "polina"), iid("les_g1", "polina", "204"), "SOLVED"), { result: "SOLVED", colour: "GREEN" });
    // Running: the teacher decides the "not recognised" submission.
    assert.deepEqual(await mark(mock, "les_live", pid("les_live", "polina"), iid("les_live", "polina", "010206"), "PARTIAL"), { result: "PARTIAL", colour: "YELLOW" });
    const board = await p.getLessonBoard("les_live");
    const item = board.participants.find((participant) => participant.studentId === "usr_polina")!.items.find((entry) => entry.number === "010206")!;
    // The mark is there with its time; the yellow colour is of this lesson, so it is not «the colour before» it.
    assert.deepEqual([item.result, item.studentStatus, item.markedAt, item.submission?.verdict], ["PARTIAL", null, TEST_T0, "UNCERTAIN"]);
  });

  it("answers the colour from before the lesson, as the board shows it (95-sync-lessons §3.5 rule 8)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const artem = pid("les_tomorrow_group", "artem");
    const itemId = iid("les_tomorrow_group", "artem", "124");
    const shown = async () => (await p.getLessonBoard("les_tomorrow_group")).participants.find((row) => row.id === artem)!.items.find((item) => item.id === itemId)!;
    // Red since an earlier day.
    assert.equal((await shown()).studentStatus, "RED");
    mock.clock.advance(TOMORROW_START);
    assert.deepEqual([(await shown()).studentStatus, (await shown()).markedAt], ["RED", null]);

    const answer = await p.setItemResult("les_tomorrow_group", artem, itemId, "SOLVED");
    assert.deepEqual([answer.result, answer.studentStatus], ["SOLVED", null]);
    assert.deepEqual([(await shown()).studentStatus, (await shown()).markedAt], [null, iso(TOMORROW_START)]);
    // «Не успел» is a result without a time of its own: it does not touch the colour.
    mock.clock.advance(MINUTE_MS);
    await p.setItemResult("les_tomorrow_group", artem, itemId, "SKIPPED");
    assert.equal((await shown()).markedAt, null);
  });

  it("validates the result and the address of the item", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_tomorrow_group", "artem");
    const item = iid("les_tomorrow_group", "artem", "401");

    const invalid = await rejects(p.setItemResult("les_tomorrow_group", participantId, item, "DONE" as LessonItemResult), "invalidResult", 400);
    assert.equal(invalid.message, ru.apiPlanner.lessonResult.invalidResult);
    // A body without the key.
    await rejects(p.setItemResult("les_tomorrow_group", participantId, item, undefined as unknown as null), "invalidResult", 400);
    assert.equal(mock.store.lessonItems.get(item)?.result, null);

    const missing = await rejects(p.setItemResult("les_tomorrow_group", pid("les_tomorrow_group", "polina"), item, "SOLVED"), "itemNotFound", 404);
    assert.equal(missing.message, ru.apiPlanner.lessonResult.itemNotFound);
    await rejects(p.setItemResult("les_live", participantId, item, "SOLVED"), "itemNotFound", 404);
    await rejects(p.setItemResult("les_tomorrow_group", participantId, "li_nope", "SOLVED"), "itemNotFound", 404);
    // The body is read before the item is looked up (the site's handler order, 05 §3.8).
    await rejects(p.setItemResult("les_tomorrow_group", participantId, "li_nope", "DONE" as LessonItemResult), "invalidResult", 400);
    // Homework has no lesson results.
    await rejects(p.setItemResult("hp_ready", pid("hp_ready", "ilya"), iid("hp_ready", "ilya", "010211"), "SOLVED"), "itemNotFound", 404);
    await rejects(p.setItemResult("les_igor_1", pid("les_igor_1", "sofia"), iid("les_igor_1", "sofia", "308"), "SOLVED"), "itemNotFound", 404);

    assert.equal(statusOf(mock, "usr_artem", "401"), undefined);

    mock.ctx.limits.exhaust("api:lesson-item-result", "usr_anna");
    await rejects(p.setItemResult("les_tomorrow_group", participantId, item, "SOLVED"), "rateLimited", 429);

    const dev = await signedIn(DEV);
    dev.clock.advance(IGOR_START);
    assert.deepEqual(await mark(dev, "les_igor_1", pid("les_igor_1", "sofia"), iid("les_igor_1", "sofia", "308"), "SOLVED"), { result: "SOLVED", colour: "GREEN" });
    assert.equal(dev.store.progressEvents.all().at(-1)?.actorRole, "DEVELOPER");
  });
});

describe("planner.regenerateParticipant", () => {
  it("re-queues a failed participant: pending at once, resolved by the generator after its delay", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Кирилл is second in name order → 6 s.
    const participantId = pid("les_unscheduled", "kirill");
    mock.clock.advance(HOUR_MS);

    assert.deepEqual(await p.regenerateParticipant("les_unscheduled", participantId), { planRequestedAt: iso(HOUR_MS) });
    const row = mock.store.participants.get(participantId)!;
    assert.deepEqual([row.planGeneratedAt, row.planError], [null, null]);
    // The server keeps `createdAt`; the client anchors the stale timer on `planRequestedAt`.
    assert.equal(row.createdAt, mock.store.lessons.get("les_unscheduled")!.createdAt);
    assert.deepEqual(planJobs(mock, participantId).map((job) => [job.state, job.delayMs]), [["armed", 6000]]);
    assert.equal(budgetHits(mock), 1);

    const pending = await p.getLessonStatus("les_unscheduled");
    assert.deepEqual([pending.ready, pending.failed, pending.pending], [0, 2, 1]);
    mock.clock.advance(5999);
    assert.equal((await p.getLessonStatus("les_unscheduled")).pending, 1);
    mock.clock.advance(1);
    const done = await p.getLessonStatus("les_unscheduled");
    assert.deepEqual([done.ready, done.failed, done.pending], [1, 2, 0]);
    assert.equal(planJobs(mock, participantId).length, 0);
    // The quadratic numbers Кирилл has not solved and that are in no set or active homework.
    const board = await p.getLessonBoard("les_unscheduled");
    const kirill = board.participants.find((participant) => participant.studentId === "usr_kirill")!;
    assert.equal(kirill.planError, null);
    assert.equal(kirill.planGeneratedAt, iso(HOUR_MS + 6000));
    assert.ok(kirill.items.length > 0 && kirill.items.every((item) => item.topicTitle === "Квадратные функции"));
    assert.ok(kirill.items.every((item) => item.studentStatus !== "GREEN" && item.studentStatus !== "YELLOW"));
  });

  it("keeps the previous set and summary until the new plan arrives", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_tomorrow_group", "kirill");
    const before = (await p.getLessonBoard("les_tomorrow_group")).participants.find((participant) => participant.id === participantId)!;
    assert.equal(before.items.length, 7);

    await p.regenerateParticipant("les_tomorrow_group", participantId);
    const during = (await p.getLessonBoard("les_tomorrow_group")).participants.find((participant) => participant.id === participantId)!;
    assert.deepEqual([during.planGeneratedAt, during.planError, during.planSummary], [null, null, before.planSummary]);
    assert.deepEqual(during.items.map((item) => item.id), before.items.map((item) => item.id));
    assert.deepEqual((await p.getLessonStatus("les_tomorrow_group")).participants.map((participant) => participant.itemsCount), [7, 7, 7]);

    mock.clock.advance(6000);
    const after = (await p.getLessonBoard("les_tomorrow_group")).participants.find((participant) => participant.id === participantId)!;
    // The untouched numbers of the set being replaced are free again (`plannedItemEffect`): the pick does not skip its
    // own set. First the gaps, then the rest in book order.
    assert.equal(after.items.some((item) => before.items.some((row) => row.number === item.number)), true);
    assert.deepEqual(after.items.slice(0, 2).map((item) => [item.number, item.reason, item.minutes, item.isExtra, item.comment]), [
      ["120", "GAP", 10, false, GAP_COMMENT_RU],
      ["124", "NEW", 10, false, null],
    ]);
    assert.equal(after.planSummary, SUMMARY_MIXED_RU);
    assert.equal(before.items.every((item) => !mock.store.lessonItems.has(item.id)), true);
  });

  it("does not delete numbers that were handed in or marked when the new plan is written", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_live", "polina");
    // Marked by hand without a hand-in: she solved it on paper.
    await p.setItemResult("les_live", participantId, iid("les_live", "polina", "010211"), "SOLVED");
    await p.regenerateParticipant("les_live", participantId);
    mock.clock.advance(7000);
    await p.getLessonStatus("les_live");

    const rows = mock.ctx.q.items(participantId);
    const labels = rows.map((item) => mock.store.numbers.get(item.homeworkNumberId)!.number).sort();
    // Handed in: 010203 … 010209 stay with their rows (the last one was accepted without a check), the marked 010211 too;
    // 010210 was untouched and is free for the new plan, which picks it again.
    assert.deepEqual(labels, ["010203", "010204", "010205", "010206", "010207", "010208", "010209", "010210", "010211", "010212", "010213", "010214"]);
    assert.equal(mock.store.lessonItems.has(iid("les_live", "polina", "010210")), false);
    assert.equal(mock.store.lessonItems.get(iid("les_live", "polina", "010211"))?.result, "SOLVED");
    for (const label of ["010203", "010204", "010205", "010206", "010207", "010208", "010209"]) assert.ok(mock.store.lessonItems.has(iid("les_live", "polina", label)), label);
    assert.equal(mock.store.lessonItems.get(iid("les_live", "polina", "010205"))?.result, "NOT_SOLVED");
    assert.equal(mock.store.submissions.by("itemId", iid("les_live", "polina", "010203")).length, 1);
    assert.notEqual(mock.store.participants.get(participantId)?.planGeneratedAt, null);
  });

  it("has a limit of its own: 40 a minute, and composing lessons does not feel it (96 R37)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // A repeat within three minutes is the same request, but it is counted as a call.
    for (let index = 0; index < 40; index += 1) await p.regenerateParticipant("les_unscheduled", pid("les_unscheduled", "artem"));
    await rejects(p.regenerateParticipant("les_unscheduled", pid("les_unscheduled", "artem")), "rateLimited", 429);
    assert.equal((await p.createLesson({ startsAt: iso(DAY_MS), studentIds: ["usr_timur"], skipPlan: true })).plan, "skipped");
  });

  it("offers what an issued draft held again, and a forgotten hand-in after two weeks (`plannedItemEffect`)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Тимур has nothing yet. 112 sits in a draft whose homework was issued and cancelled since; 113 was handed in at a
    // lesson of three weeks ago and nobody marked it; 118 — at a lesson of last week.
    const copy = (id: string, patch: object) => mock.store.lessons.insert({ ...mock.store.lessons.get("les_manual")!, id, ...patch });
    const held = (lessonId: string, homeworkNumberId: string, patch: object = {}) => {
      const participant = mock.store.participants.insert({ ...mock.store.participants.get(pid("les_manual", "ilya"))!, id: `lp_${lessonId}`, lessonId, studentId: "usr_timur", ...patch });
      const item = mock.store.lessonItems.insert({ ...mock.ctx.q.items(pid("les_manual", "ilya"))[0]!, id: `li_${lessonId}`, participantId: participant.id, homeworkNumberId, result: null });
      return item.id;
    };
    const handedIn = (itemId: string, at: string) => {
      const sample = mock.store.submissions.by("itemId", iid("les_live", "polina", "010206"))[0]!;
      mock.store.submissions.insert({ ...sample, id: `sub_${itemId}`, itemId, submittedAt: at, checkedAt: at, activeSlot: null });
    };
    copy("hp_old", { kind: "HOMEWORK", startsAt: null });
    held("hp_old", num("112"), { issuedAssignmentId: "hw_gone", issuedAt: iso(-DAY_MS) });
    copy("les_long_ago", { startsAt: iso(-21 * DAY_MS), status: "FINISHED" });
    handedIn(held("les_long_ago", num("113")), iso(-21 * DAY_MS));
    copy("les_last_week", { startsAt: iso(-7 * DAY_MS), status: "FINISHED" });
    handedIn(held("les_last_week", num("118")), iso(-7 * DAY_MS));

    const { lessonId } = await newLesson(mock, "usr_timur");
    mock.clock.advance(5000);
    const picked = (await p.getLessonBoard(lessonId)).participants[0]!.items.map((item) => item.number);
    assert.deepEqual(["112", "113", "118"].map((label) => picked.includes(label)), [true, true, false]);
  });

  it("re-queues a stale participant (\"Retry\")", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_stale", "dasha");
    assert.equal(planJobs(mock, participantId).length, 0);
    assert.ok(T0 - Date.parse(mock.store.participants.get(participantId)!.createdAt) > 15 * MINUTE_MS);

    await p.regenerateParticipant("les_stale", participantId);
    mock.clock.advance(5000);
    const board = await p.getLessonBoard("les_stale");
    assert.deepEqual(board.participants[0]!.items.map((item) => [item.number, item.isExtra]), [
      ["301", false], ["302", false], ["305", false], ["308", false], ["310", false], ["312", true],
    ]);
    assert.equal(board.participants[0]!.planSummary, SUMMARY_NEW_RU);
  });

  it("refuses without changing anything: issued, planner off, budget used up, queue full", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_unscheduled", "artem");
    const untouched = () => {
      const row = mock.store.participants.get(participantId)!;
      assert.deepEqual([row.planError, row.planGeneratedAt, planJobs(mock, participantId).length], ["plan-error:failed", null, 0]);
    };

    await rejects(p.regenerateParticipant("hp_issued", pid("hp_issued", "artem")), "homeworkAlreadyIssued", 409);

    // Coverage "plan.retryRefused": settings, the daily budget, the queue switch.
    mock.store.patchSettings({ lessonPlanEnabled: false });
    const off = await rejects(p.regenerateParticipant("les_unscheduled", participantId), "plannerUnavailable", 503);
    assert.deepEqual([off.message, off.retryAfterSeconds], [ru.apiPlanner.lessons.plannerUnavailable, undefined]);
    untouched();
    // The lesson switch does not block drafts, and the other way round.
    assert.ok((await p.regenerateParticipant("hp_errors", pid("hp_errors", "artem"))).planRequestedAt);
    mock.store.patchSettings({ lessonPlanEnabled: true, homeworkPlanEnabled: false });
    await rejects(p.regenerateParticipant("hp_errors", pid("hp_errors", "kirill")), "plannerUnavailable", 503);
    assert.equal(mock.store.participants.get(pid("hp_errors", "kirill"))?.planError, "plan-error:homeworkNoCandidates");
    mock.store.patchSettings({ homeworkPlanEnabled: true, aiEnabled: false });
    await rejects(p.regenerateParticipant("les_unscheduled", participantId), "plannerUnavailable", 503);
    mock.store.patchSettings({ aiEnabled: true });

    mock.api.controls.exhaust("api:ai-plans:global", "global");
    const budget = await rejects(p.regenerateParticipant("les_unscheduled", participantId), "budgetExhausted", 429);
    assert.equal(budget.message, ru.planner.planErrors.budgetExhausted);
    // No Retry-After for the planner budget; the reset moment is 00:00 UTC (03:00 Moscow).
    assert.equal(budget.retryAfterSeconds, undefined);
    assert.deepEqual(budget.details, { resetAt: new Date(Math.floor(T0 / AI_BUDGET_WINDOW_MS) * AI_BUDGET_WINDOW_MS + AI_BUDGET_WINDOW_MS).toISOString() });
    // A refused attempt is not counted.
    assert.equal(budgetHits(mock), 300);
    untouched();
    mock.api.controls.clearLimiters();

    mock.api.controls.set("planQueueFull", true);
    const queue = await rejects(p.regenerateParticipant("les_unscheduled", participantId), "queueFull", 503);
    assert.deepEqual([queue.message, queue.retryAfterSeconds], [ru.planner.planErrors.queueFull, undefined]);
    assert.equal(budgetHits(mock), undefined);
    untouched();
    mock.api.controls.set("planQueueFull", false);

    await rejects(p.regenerateParticipant("les_unscheduled", pid("les_live", "artem")), "participantNotFound", 404);
    await rejects(p.regenerateParticipant("les_igor_1", pid("les_igor_1", "sofia")), "participantNotFound", 404);
    untouched();

    // After all refusals a plain retry is accepted.
    assert.ok((await p.regenerateParticipant("les_unscheduled", participantId)).planRequestedAt);

    const english = await signedIn(ANNA, { locale: "en" });
    english.api.controls.set("planQueueFull", true);
    assert.equal((await rejects(english.api.planner.regenerateParticipant("les_unscheduled", participantId), "queueFull", 503)).message, en.planner.planErrors.queueFull);
  });
});

describe("planner: plan generation on the mock clock", () => {
  it("fills the lesson time with numbers in book order and puts the next ones into the extra part", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const { lessonId, participantId } = await newLesson(mock, "usr_timur");

    mock.clock.advance(4999);
    assert.deepEqual((await p.getLessonStatus(lessonId)).pending, 1);
    mock.clock.advance(1);
    const status = await p.getLessonStatus(lessonId);
    assert.deepEqual([status.ready, status.pending, status.participants[0]!.itemsCount, status.participants[0]!.planGeneratedAt], [1, 0, 8, iso(5000)]);

    // 60 minutes, 8 minutes a number (no speed set): seven fit, the eighth goes to the extra part.
    const participant = (await p.getLessonBoard(lessonId)).participants[0]!;
    assert.deepEqual(participant.items.map((item) => [item.number, item.isExtra, item.reason, item.minutes, item.comment, item.result]), [
      ["112", false, "NEW", 8, null, null],
      ["113", false, "NEW", 8, null, null],
      ["118", false, "NEW", 8, null, null],
      ["120", false, "NEW", 8, null, null],
      ["121", false, "NEW", 8, null, null],
      ["124", false, "NEW", 8, null, null],
      ["127", false, "NEW", 8, null, null],
      ["130", true, "NEW", 8, null, null],
    ]);
    assert.deepEqual(mock.ctx.q.items(participantId).map((item) => item.order), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual([participant.planSummary, participant.planError], [SUMMARY_NEW_RU, null]);

    // One AI row in the journal per generation, attributed to the teacher who asked.
    const audit = lastAudit(mock);
    assert.deepEqual(
      [audit.category, audit.action, audit.outcome, audit.actorId, audit.targetType, audit.targetId, audit.targetLabel, audit.model, audit.durationMs, audit.error],
      ["AI", "lesson_plan.generate", "ok", "usr_anna", "User", "usr_timur", "Тимур Новиков", "gpt-6.1-sol", 5000, null],
    );
    assert.equal(audit.summary, "Подбор набора на занятие для ученика Тимур Новиков");
    assert.ok((audit.inputTokens ?? 0) > 0 && (audit.outputTokens ?? 0) > 0 && Number(audit.costRub) > 0);
    // A generation keeps its budget slot.
    assert.equal(budgetHits(mock), 1);
  });

  it("scales the minutes by the speed (lesson override, else the profile) and honours the duration", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // One lesson at a time: the numbers of an existing set are excluded from the next selection.
    const shape = async (input: { durationMinutes?: number; speed?: number | null }) => {
      const { lessonId } = await newLesson(mock, "usr_timur", input);
      mock.clock.advance(5000);
      const items = (await p.getLessonBoard(lessonId)).participants[0]!.items;
      await p.deleteLesson(lessonId);
      return [items.filter((item) => !item.isExtra).length, items.filter((item) => item.isExtra).length, items[0]!.minutes];
    };

    // Speed 10: 4 minutes each — all eight numbers fit into the hour.
    assert.deepEqual(await shape({ speed: 10 }), [8, 0, 4]);
    // Speed 1: 11 minutes each — five fit, two more go to the extra part.
    assert.deepEqual(await shape({ speed: 1 }), [5, 2, 11]);
    // 15 minutes: one number, two extra.
    assert.deepEqual(await shape({ durationMinutes: 15 }), [1, 2, 8]);
    // An out-of-range override is clamped to 1..10.
    assert.deepEqual(await shape({ speed: 99 }), [8, 0, 4]);

    // Without an override the profile speed is used (Илья: 6 → 7 minutes).
    const profile = await newLesson(mock, "usr_ilya", { topicIds: ["top_word"] });
    mock.clock.advance(5000);
    const items = (await p.getLessonBoard(profile.lessonId)).participants[0]!.items;
    assert.equal(items[0]!.minutes, 7);
    // 501 … 504 are solved, 505 … 512 sit in an active homework and 505 … 508 in the manual lesson.
    assert.deepEqual(items.map((item) => item.number).slice(0, 3), ["513", "514", "515"]);
    assert.deepEqual([items.filter((item) => !item.isExtra).length, items.filter((item) => item.isExtra).length], [8, 2]);
  });

  it("puts gaps first and writes the model's texts in the teacher's language", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Даша, linear: 118 GREEN and 120 YELLOW are solved, 112 and 113 sit in an active homework,
    // 121 and 124 were "not reached" at a lesson (normal candidates), 127 is RED (a gap), 130 is untouched.
    const { lessonId, participantId } = await newLesson(mock, "usr_dasha");
    mock.clock.advance(5000);
    const russian = (await p.getLessonBoard(lessonId)).participants[0]!;
    assert.deepEqual(russian.items.map((item) => [item.number, item.reason, item.comment, item.studentStatus]), [
      ["127", "GAP", GAP_COMMENT_RU, "RED"],
      ["121", "NEW", null, null],
      ["124", "NEW", null, null],
      ["130", "NEW", null, null],
    ]);
    assert.equal(russian.planSummary, SUMMARY_MIXED_RU);

    // A generation started by a user action uses the language of THAT request, not the stored one.
    mock.setLocale("en");
    await p.regenerateParticipant(lessonId, participantId);
    mock.clock.advance(5000);
    const english = (await p.getLessonBoard(lessonId)).participants[0]!;
    // Nobody has touched the set yet, so its numbers are offered again: the same set in the language of the request.
    assert.equal(english.planError, null);
    assert.deepEqual(english.items.map((item) => item.number), ["127", "121", "124", "130"]);
    assert.equal(english.items[0]?.comment, GAP_COMMENT_EN);
    assert.equal(mock.store.lessons.get(lessonId)?.planParams?.outputLocale, "ru");

    const fresh = await newLesson(mock, "usr_timur");
    mock.clock.advance(5000);
    assert.equal((await p.getLessonBoard(fresh.lessonId)).participants[0]!.planSummary, SUMMARY_NEW_EN);
    const gaps = await p.createLesson({ startsAt: iso(DAY_MS), studentIds: ["usr_kirill"], topicIds: ["top_word"] });
    mock.clock.advance(5000);
    const kirill = (await p.getLessonBoard(gaps.lessonId)).participants[0]!;
    assert.deepEqual(kirill.items.slice(0, 2).map((item) => [item.number, item.reason, item.comment]), [
      ["502", "GAP", GAP_COMMENT_EN],
      ["503", "GAP", GAP_COMMENT_EN],
    ]);
  });

  it("picks from the whole bank without a topic filter and respects the item caps", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const all = await newLesson(mock, "usr_timur", { topicIds: [] });
    mock.store.patchSettings({ lessonPlanMaxItems: 5 });
    const capped = await newLesson(mock, "usr_timur", { topicIds: [], durationMinutes: 240 });
    mock.clock.advance(5000);

    // The first read runs both generations; the cap in force at generation time applies to both.
    const first = (await p.getLessonBoard(all.lessonId)).participants[0]!.items;
    assert.deepEqual(first.map((item) => item.number), ["112", "113", "118", "120", "121", "124", "127"]);
    const second = (await p.getLessonBoard(capped.lessonId)).participants[0]!.items;
    // Main: at most `lessonPlanMaxItems`; the numbers of the first lesson's set are excluded now.
    assert.deepEqual([second.filter((item) => !item.isExtra).length, second.filter((item) => item.isExtra).length], [5, 2]);
    assert.deepEqual(second.map((item) => item.number), ["130", "204", "207", "211", "215", "218", "220"]);
  });

  it("stores a plan error when nothing can be picked — no model call, only the `ai.plan_failed` row", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Артём, quadratic: six numbers are solved, 220 and 226 sit in an active homework.
    const participantId = pid("les_unscheduled", "artem");
    const audits = mock.store.auditLogs.size;
    await p.regenerateParticipant("les_unscheduled", participantId);
    mock.clock.advance(5000);
    const status = await p.getLessonStatus("les_unscheduled");
    assert.equal(status.participants[0]!.planError, "plan-error:noCandidates");
    // `auditPlanError`: one row about the student, no model-call row.
    assert.equal(mock.store.auditLogs.size, audits + 1);
    const row = mock.store.auditLogs.all().at(-1)!;
    assert.deepEqual([row.category, row.action, row.outcome, row.targetType, row.targetId], ["AI", "ai.plan_failed", "failed", "LessonParticipant", participantId]);
    assert.equal(planErrorText(status.participants[0]!.planError!, ru.planner.planErrors), ru.planner.planErrors.noCandidates);
    // The failed generation keeps its slot.
    assert.equal(budgetHits(mock), 1);
  });

  it("resolves a seeded pending generation with its script, counted from the first read", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Time passes before anybody looks at the lesson.
    mock.clock.advance(10 * MINUTE_MS);
    assert.deepEqual((await p.getLessonStatus("les_ilya_tomorrow")).pending, 1);
    mock.clock.advance(4999);
    assert.deepEqual((await p.getLessonStatus("les_ilya_tomorrow")).pending, 1);
    mock.clock.advance(1);
    assert.deepEqual((await p.getLessonStatus("les_ilya_tomorrow")).ready, 1);

    const participant = (await p.getLessonBoard("les_ilya_tomorrow")).participants[0]!;
    assert.deepEqual(participant.items.map((item) => [item.number, item.isExtra, item.reason]), [
      // The extra part reaches into the log topic (93-sync-student F5: the lesson spans two topics).
      ["211", false, "NEW"], ["218", false, "NEW"], ["220", false, "NEW"], ["226", false, "GAP"], ["215", true, "NEW"], ["010211", true, "GAP"],
    ]);
    assert.equal(participant.planSummary, "Разминка по прошлой теме, затем новые номера с нарастающей сложностью.");
    assert.equal(mock.store.planScripts.has(pid("les_ilya_tomorrow", "ilya")), false);
    // A seeded job carries no requester: the journal row goes to the lesson's teacher.
    assert.deepEqual([lastAudit(mock).action, lastAudit(mock).actorId], ["lesson_plan.generate", "usr_anna"]);
  });

  it("journals the shortlist call before the plan call when the trimmed pool exceeds the shortlist size", async () => {
    const mock = await signedIn(ANNA);
    const size = mock.store.settings.lessonPlanShortlistSize;
    // The job runs when the clock passes its delay and somebody reads the lesson.
    const generated = async ({ lessonId }: { lessonId: string }) => {
      mock.clock.advance(5000);
      assert.equal((await mock.api.planner.getLessonStatus(lessonId)).ready, 1);
    };
    const rows = () => mock.store.auditLogs.all().filter((row) => row.category === "AI" && row.targetId === "usr_timur");

    // Every topic: far more numbers than the shortlist size even after the per-topic trim (site: two calls).
    const before = rows().length;
    await generated(await newLesson(mock, "usr_timur", { topicIds: [] }));
    const all = rows().slice(before);
    assert.deepEqual(all.map((row) => [row.action, row.model]), [["lesson_plan.shortlist", "gpt-6-luna"], ["lesson_plan.generate", "gpt-6.1-sol"]]);
    assert.deepEqual([all[0]!.actorId, all[0]!.outcome, all[0]!.targetLabel], ["usr_anna", "ok", "Тимур Новиков"]);
    // The plan call sees at most `shortlistSize` candidates.
    assert.equal(all[1]!.inputTokens, 3200 + 140 * size);

    // One topic: the trim to the topic head leaves ≤ the shortlist size, so there is no shortlist call.
    const single = rows().length;
    await generated(await newLesson(mock, "usr_timur", { topicIds: ["top_systems"] }));
    assert.deepEqual(rows().slice(single).map((row) => row.action), ["lesson_plan.generate"]);

    // No shortlist model set: the site makes the call on the main model.
    mock.store.patchSettings({ aiShortlistModel: "" });
    const fallback = rows().length;
    await generated(await newLesson(mock, "usr_timur", { topicIds: [] }));
    assert.deepEqual(rows().slice(fallback).map((row) => [row.action, row.model]), [["lesson_plan.shortlist", "gpt-6.1-sol"], ["lesson_plan.generate", "gpt-6.1-sol"]]);
  });

  it("honours the one-shot nextPlanOutcome control", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const run = async () => {
      const { lessonId } = await newLesson(mock, "usr_timur", { topicIds: ["top_systems"] });
      mock.clock.advance(5000);
      const participant = (await p.getLessonBoard(lessonId)).participants[0]!;
      await p.deleteLesson(lessonId);
      return participant;
    };

    mock.api.controls.set("nextPlanOutcome", "failed");
    const failed = await run();
    assert.deepEqual([failed.planError, failed.planGeneratedAt, failed.items.length], ["plan-error:failed", null, 0]);
    assert.equal(mock.api.controls.get().nextPlanOutcome, null);
    // The model was called and did not answer: a failed AI row.
    assert.deepEqual([lastAiAudit(mock).action, lastAiAudit(mock).outcome, lastAiAudit(mock).error, lastAiAudit(mock).outputTokens], ["lesson_plan.generate", "failed", "Request timed out", null]);

    // One-shot: the next generation is a normal one.
    assert.equal((await run()).planError, null);

    mock.api.controls.set("nextPlanOutcome", "emptyPlan");
    assert.equal((await run()).planError, "plan-error:emptyPlan");
    assert.deepEqual([lastAiAudit(mock).action, lastAiAudit(mock).outcome], ["lesson_plan.generate", "ok"]);

    const audits = aiAuditCount(mock);
    mock.api.controls.set("nextPlanOutcome", "studentMissing");
    assert.equal((await run()).planError, "plan-error:studentMissing");
    // A code only the homework generator writes is translated for a lesson…
    mock.api.controls.set("nextPlanOutcome", "homeworkNoCandidates");
    assert.equal((await run()).planError, "plan-error:noCandidates");
    mock.api.controls.set("nextPlanOutcome", "unavailable");
    assert.equal((await run()).planError, "plan-error:unavailable");
    // No model call for these three; each writes only its `ai.plan_failed` row.
    assert.equal(aiAuditCount(mock), audits + 3);
    assert.ok(mock.store.auditLogs.filter((row) => row.category === "AI").slice(-3).every((row) => row.action === "ai.plan_failed"));
    // …and `homeworkParams` stays armed for the next draft generation.
    mock.api.controls.set("nextPlanOutcome", "homeworkParams");
    assert.equal((await run()).planError, null);
    assert.equal(mock.api.controls.get().nextPlanOutcome, "homeworkParams");
  });

  it("fails with `unavailable` when AI selection is switched off before the generation runs", async () => {
    const mock = await signedIn(ANNA);
    const { lessonId } = await newLesson(mock, "usr_timur");
    mock.api.controls.set("nextPlanOutcome", "failed");
    mock.store.patchSettings({ aiEnabled: false });
    mock.clock.advance(5000);
    const board = await mock.api.planner.getLessonBoard(lessonId);
    assert.deepEqual([board.aiAvailable, board.participants[0]!.planError], [false, "plan-error:unavailable"]);
    // The armed control was not spent on a generation that never reached the model.
    assert.equal(mock.api.controls.get().nextPlanOutcome, "failed");
  });

  it("resolves the participants one after another and survives an app restart", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const { lessonId } = await p.createLesson({ startsAt: iso(DAY_MS), studentIds: ["usr_artem", "usr_kirill", "usr_polina"], topicIds: ["top_word"] });
    const ready = async (api = p) => (await api.getLessonStatus(lessonId)).ready;
    mock.clock.advance(5000);
    assert.equal(await ready(), 1);
    mock.clock.advance(1000);
    assert.equal(await ready(), 2);

    // Jobs are rows of the persisted store: a second client on the same storage finishes the work.
    await mock.api.flush();
    const restarted = createTestMock({ storage: mock.storage, clock: mock.clock });
    await restarted.api.ready();
    await restarted.signIn(ANNA);
    assert.equal(await ready(restarted.api.planner), 2);
    mock.clock.advance(1000);
    assert.equal(await ready(restarted.api.planner), 3);
    assert.equal(restarted.ctx.jobs.lastError(), null);
  });

  it("attributes a developer's regenerate to the developer and stays quiet when the lesson is gone", async () => {
    const mock = await signedIn(DEV);
    await mock.api.planner.regenerateParticipant("les_dev_demo", pid("les_dev_demo", "orphan"));
    mock.clock.advance(5000);
    await mock.api.planner.getLessonStatus("les_dev_demo");
    assert.deepEqual([lastAudit(mock).action, lastAudit(mock).actorId, lastAudit(mock).actorRole], ["lesson_plan.generate", "usr_dev", "DEVELOPER"]);

    await mock.api.planner.regenerateParticipant("les_igor_1", pid("les_igor_1", "egor"));
    await mock.api.planner.deleteLesson("les_igor_1");
    mock.clock.advance(DAY_MS);
    await mock.api.planner.listLessons();
    assert.equal(mock.ctx.jobs.lastError(), null);
  });
});

describe("planner.regenerateParticipant: personal params, append and edit", () => {
  const APPEND_SUMMARY_RU = "Дописали номера к набору: сначала пробелы, затем новые по порядку задачника.";

  it("stores the leader's comment for one student; the topic named in it overrides the lesson's, a retry keeps it", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_unscheduled", "kirill");
    await p.regenerateParticipant("les_unscheduled", participantId, { teacherNote: "  логарифмические уравнения  " });
    assert.deepEqual(mock.store.participants.get(participantId)?.planParams, { topicIds: [], teacherNote: "логарифмические уравнения" });
    mock.clock.advance(10_000);
    const kirill = (await p.getLessonBoard("les_unscheduled")).participants.find((participant) => participant.id === participantId)!;
    assert.ok(kirill.items.length > 0 && kirill.items.every((item) => item.topicTitle === "Логарифмические уравнения"));

    // «Повторить» without a body keeps the stored personal params.
    await p.regenerateParticipant("les_unscheduled", participantId);
    assert.deepEqual(mock.store.participants.get(participantId)?.planParams, { topicIds: [], teacherNote: "логарифмические уравнения" });
    mock.clock.advance(10_000);
    const again = (await p.getLessonBoard("les_unscheduled")).participants.find((participant) => participant.id === participantId)!;
    assert.ok(again.items.every((item) => item.topicTitle === "Логарифмические уравнения"));
  });

  it("listens to the comment as the field's example puts it: «логарифмы, 2 уровень», and as many problems as it names", async () => {
    const mock = await signedIn(ANNA);
    const participantId = pid("les_unscheduled", "kirill");
    await mock.api.planner.regenerateParticipant("les_unscheduled", participantId, { teacherNote: "логарифмы, 2 уровень, 3 задачи" });
    mock.clock.advance(10_000);
    const { items } = (await mock.api.planner.getLessonBoard("les_unscheduled")).participants.find((participant) => participant.id === participantId)!;
    assert.deepEqual([items.filter((item) => !item.isExtra).length, new Set(items.map((item) => item.topicTitle))], [3, new Set(["Логарифмические уравнения"])]);
  });

  it("answers a repeat within 3 minutes of a pending pick with the same request, queueing nothing", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_unscheduled", "kirill");
    const first = await p.regenerateParticipant("les_unscheduled", participantId);
    mock.clock.advance(1000);
    assert.deepEqual(await p.regenerateParticipant("les_unscheduled", participantId, { teacherNote: "другое" }), { planRequestedAt: first.planRequestedAt, alreadyRunning: true });
    assert.equal(budgetHits(mock), 1);
    assert.equal(planJobs(mock, participantId).length, 1);
    // The personal params of the repeat are not taken.
    assert.equal(mock.store.participants.get(participantId)?.planParams, null);
  });

  it("refuses an edit that cannot run and an append to a full set, changing nothing", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // A draft is edited by the same rules (98 R21).
    await rejects(p.regenerateParticipant("hp_ready", pid("hp_ready", "ilya"), { edit: true, teacherNote: " " }), "editInstructionRequired", 400);
    await rejects(p.regenerateParticipant("hp_errors", pid("hp_errors", "artem"), { edit: true, teacherNote: "убери 010211" }), "editNeedsItems", 400);
    const live = pid("les_live", "kirill");
    const instruction = await rejects(p.regenerateParticipant("les_live", live, { edit: true, teacherNote: "   " }), "editInstructionRequired", 400);
    assert.equal(instruction.message, ru.apiPlanner.lessonItems.editInstructionRequired);
    const empty = await rejects(p.regenerateParticipant("les_unscheduled", pid("les_unscheduled", "kirill"), { edit: true, teacherNote: "убери 010203" }), "editNeedsItems", 400);
    assert.equal(empty.message, ru.apiPlanner.lessonItems.editNeedsItems);

    // The set holds 7 numbers: with a cap of 7 an append is refused before the budget is touched.
    mock.store.patchSettings({ lessonPlanMaxItems: 7 });
    const full = await rejects(p.regenerateParticipant("les_tomorrow_group", pid("les_tomorrow_group", "kirill"), { teacherNote: "", addCount: 2 }), "setFull", 409);
    assert.equal(full.message, ru.planner.planErrors.setFull);
    assert.equal(budgetHits(mock), undefined);
    assert.equal(planJobs(mock).filter((job) => job.refId === live || job.refId === pid("les_tomorrow_group", "kirill")).length, 0);
    assert.notEqual(mock.store.participants.get(pid("les_tomorrow_group", "kirill"))?.planGeneratedAt, null);
  });

  it("appends the asked number of problems after the set without removing anything", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_tomorrow_group", "kirill");
    const before = mock.ctx.q.items(participantId).map((item) => item.id);
    await p.regenerateParticipant("les_tomorrow_group", participantId, { teacherNote: "", addCount: 2 });
    assert.deepEqual(mock.store.participants.get(participantId)?.planParams, { topicIds: [], teacherNote: "", addCount: 2 });
    mock.clock.advance(10_000);
    await p.getLessonStatus("les_tomorrow_group");

    const rows = mock.ctx.q.items(participantId);
    assert.equal(rows.length, 9);
    assert.deepEqual(rows.slice(0, 7).map((item) => item.id), before);
    const added = rows.slice(7);
    assert.ok(added.every((item) => !item.isExtra && !before.includes(item.id)));
    assert.ok(Math.min(...added.map((item) => item.order)) > Math.max(...rows.slice(0, 7).map((item) => item.order)));
    const row = mock.store.participants.get(participantId)!;
    assert.deepEqual([row.planError, row.planSummary, row.planGeneratedAt !== null], [null, APPEND_SUMMARY_RU, true]);
  });

  it("an edit removes a named untouched number and puts a replacement in; nothing to change → editNoChanges", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_live", "kirill");
    await p.regenerateParticipant("les_live", participantId, { edit: true, teacherNote: "убери 010205, он слишком длинный" });
    assert.deepEqual(mock.store.participants.get(participantId)?.planParams, { topicIds: [], teacherNote: "убери 010205, он слишком длинный", edit: true });
    mock.clock.advance(10_000);
    await p.getLessonStatus("les_live");

    const labels = labelsOf(mock, participantId);
    assert.equal(labels.includes("010205"), false);
    assert.equal(labels.length, 7);
    // The other rows keep their ids.
    for (const label of ["010203", "010204", "010206", "010207", "010208", "010209"]) assert.ok(mock.store.lessonItems.has(iid("les_live", "kirill", label)), label);
    const row = mock.store.participants.get(participantId)!;
    assert.deepEqual([row.planError, row.planSummary], [null, format("Набор поправлен по просьбе: убрано {removed}, добавлено {added}.", { removed: 1, added: 1 })]);

    // A number that is in no set and does not exist: nothing to change, the set stays.
    const kept = mock.ctx.q.items(participantId).map((item) => item.id);
    await p.regenerateParticipant("les_live", participantId, { edit: true, teacherNote: "убери 999999" });
    mock.clock.advance(10_000);
    await p.getLessonStatus("les_live");
    assert.equal(mock.store.participants.get(participantId)?.planError, "plan-error:editNoChanges");
    assert.deepEqual(mock.ctx.q.items(participantId).map((item) => item.id), kept);
    assert.equal(planErrorText("plan-error:editNoChanges", ru.planner.planErrors), ru.planner.planErrors.editNoChanges);
  });

  it("an edit follows the verb: «убери» never brings a number in, «добавь» never takes one out", async () => {
    const set = ["401", "402", "403", "404"];
    const edited = async (teacherNote: string, lessonId = "les_dasha_soon", student = "dasha") => {
      const mock = await signedIn(ANNA);
      const participantId = pid(lessonId, student);
      await mock.api.planner.regenerateParticipant(lessonId, participantId, { edit: true, teacherNote });
      mock.clock.advance(10_000);
      const row = (await mock.api.planner.getLessonBoard(lessonId)).participants.find((participant) => participant.id === participantId)!;
      return { numbers: row.items.map((item) => item.number), error: row.planError };
    };
    // Not in the set — a wrong code, or a number that is out already: there is nothing to do.
    assert.deepEqual(await edited("убери 010206"), { numbers: set, error: "plan-error:editNoChanges" });
    assert.deepEqual(await edited("remove 010206"), { numbers: set, error: "plan-error:editNoChanges" });
    assert.deepEqual(await edited("добавь 402"), { numbers: set, error: "plan-error:editNoChanges" });
    assert.deepEqual(await edited("добавь 010206"), { numbers: [...set, "010206"], error: null });
    assert.deepEqual(await edited("замени 402 на 010206"), { numbers: ["401", "403", "404", "010206"], error: null });
    // A number the request leaves alone stays.
    const kept = await edited("убери 401, а 403 оставь");
    assert.deepEqual([kept.numbers.includes("401"), kept.numbers.includes("403"), kept.error], [false, true, null]);
    // A code without a verb: the one of the set is replaced, one outside it comes in.
    assert.deepEqual(await edited("010206, пожалуйста"), { numbers: [...set, "010206"], error: null });
    const mentioned = await edited("010205 слишком длинный", "les_live", "kirill");
    assert.deepEqual([mentioned.numbers.length, mentioned.numbers.includes("010205"), mentioned.error], [7, false, null]);
  });

  it("an edit keeps a named number the student has already handed in", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("les_live", "polina");
    const before = mock.ctx.q.items(participantId).map((item) => item.id);
    await p.regenerateParticipant("les_live", participantId, { edit: true, teacherNote: "убери 010203" });
    mock.clock.advance(10_000);
    await p.getLessonStatus("les_live");
    assert.ok(mock.store.lessonItems.has(iid("les_live", "polina", "010203")));
    assert.deepEqual(mock.ctx.q.items(participantId).map((item) => item.id), before);
    assert.equal(mock.store.participants.get(participantId)?.planError, "plan-error:editNoChanges");
  });
});

describe("«Изменить с ИИ» of a homework draft (98 R21, 97-sync-staff §3.5 rule 6)", () => {
  const ILYA = pid("hp_solo", "ilya");
  const edit = async (mock: TestMock, teacherNote: string, planId = "hp_solo", participantId = ILYA) => {
    await mock.api.planner.regenerateParticipant(planId, participantId, { edit: true, teacherNote });
    mock.clock.advance(10_000);
    const board = await mock.api.planner.getHomeworkPlanBoard(planId);
    return board.participants.find((participant) => participant.id === participantId)!;
  };
  const numbersOf = (participant: { items: { number: string }[] }) => participant.items.map((item) => item.number);

  it("removes and adds only what is asked; the other rows keep their ids; the journal names the edit", async () => {
    const mock = await signedIn(ANNA);
    const kept = mock.ctx.q.items(ILYA).filter((item) => item.homeworkNumberId !== num("010206")).map((item) => item.id);
    const ilya = await edit(mock, "убери 010206");
    assert.deepEqual(numbersOf(ilya), ["010208", "010213", "010214"]);
    assert.deepEqual(mock.ctx.q.items(ILYA).map((item) => item.id), kept);
    assert.deepEqual([ilya.planError, ilya.planSummary, ilya.editedAfterPlan], [null, "Набор поправлен по просьбе: убрано 1.", false]);
    const row = mock.store.auditLogs.filter((entry) => entry.category === "AI").at(-1)!;
    assert.deepEqual([row.action, row.outcome, row.targetId, row.summary], ["homework_plan.edit", "ok", "usr_ilya", "Правка ДЗ по просьбе учителя для ученика Илья Смирнов"]);

    // «добавь два номера по …»: of the named topic, nothing the student has solved.
    const more = await edit(mock, "добавь два номера по линейным уравнениям");
    assert.equal(more.items.length, 5);
    const added = numbersOf(more).filter((number) => !["010208", "010213", "010214"].includes(number));
    assert.ok(added.every((number) => mock.ctx.q.number(num(number))?.topicId === "top_linear"));
    assert.ok(added.every((number) => !["GREEN", "YELLOW"].includes(mock.ctx.q.status("usr_ilya", num(number))?.status ?? "")));
  });

  it("finds a problem by the words of its statement, in the current set only", async () => {
    const mock = await signedIn(ANNA);
    // Words of the statements of the set: the stem is looked for in them, not in the bank.
    mock.store.numbers.update(num("010213"), { conditionLatex: "Найдите все значения параметра $a$, при которых уравнение имеет корень." });
    mock.store.numbers.update(num("010211"), { conditionLatex: "Решите уравнение с параметром $b$." });
    const ilya = await edit(mock, "убери задачу с параметром");
    assert.deepEqual(numbersOf(ilya), ["010206", "010208", "010214"]);
  });

  it("«добавь ещё две» and «замени … на …» change the set in the topic of the draft, as in an issued homework and a lesson", async () => {
    const added = async (mock: TestMock, request: string) => numbersOf(await edit(mock, request)).filter((number) => !["010206", "010208", "010213", "010214"].includes(number));
    const two = await added(await signedIn(ANNA), "добавь ещё две");
    assert.deepEqual([two.length, two.every((number) => number.startsWith("0102"))], [2, true]);
    // The word «задачи» is not the topic «Текстовые задачи».
    assert.deepEqual(await added(await signedIn(ANNA), "добавь две задачи"), two);
    const swapped = await edit(await signedIn(ANNA), "Замени номер 010206 на 010211");
    assert.deepEqual([numbersOf(swapped), swapped.planError], [["010208", "010211", "010213", "010214"], null]);

    const mock = await signedIn(ANNA);
    const topicsOf = () => mock.ctx.q.homeworkNumbers("hw_ilya_later").map((number) => number.topicId);
    const before = topicsOf();
    await mock.api.teacherStudents.requestHomeworkAiEdit("hw_ilya_later", "добавь две задачи");
    mock.clock.advance(60_000);
    await mock.api.teacherStudents.getStudentHomeworks("usr_ilya");
    assert.deepEqual([topicsOf().length, new Set(topicsOf())], [before.length + 2, new Set(before)]);

    const lesson = pid("les_live", "kirill");
    await mock.api.planner.regenerateParticipant("les_live", lesson, { edit: true, teacherNote: "замени 010205 на 010211" });
    mock.clock.advance(10_000);
    await mock.api.planner.getLessonStatus("les_live");
    assert.deepEqual([labelsOf(mock, lesson).includes("010205"), labelsOf(mock, lesson).includes("010211"), labelsOf(mock, lesson).length], [false, true, 7]);
  });

  it("never adds a counted number; nothing to change → editNoChanges and the set stays; «Повторить» asks for the same", async () => {
    const mock = await signedIn(ANNA);
    await mock.api.planner.saveLessonItems("hp_solo", ILYA, ["010213", "010214"].map(num));
    assert.equal(mock.ctx.q.status("usr_ilya", num("010206"))?.status, "GREEN");
    const refused = await edit(mock, "добавь 010206");
    assert.deepEqual([refused.planError, numbersOf(refused)], ["plan-error:editNoChanges", ["010213", "010214"]]);
    assert.equal(refused.planGeneratedAt, null);
    assert.equal(mock.store.auditLogs.filter((entry) => entry.action === "homework_plan.edit").length > 0, true);

    await mock.api.planner.regenerateParticipant("hp_solo", ILYA);
    assert.deepEqual(mock.store.participants.get(ILYA)?.planParams, { topicIds: [], teacherNote: "добавь 010206", edit: true });
  });

  it("keeps the set within the size of a homework; «добавить к набору» is a lesson's mode", async () => {
    const mock = await signedIn(ANNA);
    mock.store.patchSettings({ homeworkPlanMaxItems: 5 });
    const full = await edit(mock, "добавь 010210, 010211, 010212");
    assert.deepEqual(numbersOf(full), ["010206", "010208", "010210", "010213", "010214"]);
    await mock.api.planner.regenerateParticipant("hp_manual", pid("hp_manual", "maria"), { teacherNote: "", addCount: 3 });
    assert.deepEqual(mock.store.participants.get(pid("hp_manual", "maria"))?.planParams, { topicIds: [], teacherNote: "" });
  });

  it("a manual change after the pick is remembered for a draft too («Набор изменён вручную»)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const participantId = pid("hp_ready", "ilya");
    const edited = async () => (await p.getHomeworkPlanBoard("hp_ready")).participants.find((participant) => participant.id === participantId)!.editedAfterPlan;
    assert.equal(await edited(), false);
    // The same set again is no change.
    await p.saveLessonItems("hp_ready", participantId, ["010211", "010212", "010213", "010214"].map(num));
    assert.equal(await edited(), false);
    await p.saveLessonItems("hp_ready", participantId, ["010211", "010212", "010213"].map(num));
    assert.equal(await edited(), true);
    // The deadline and the other params of the draft are kept.
    assert.deepEqual((mock.store.lessons.get("hp_ready")!.planParams as { dailyMinutes?: number }).dailyMinutes, 45);
  });
});

describe("planner.getSchedule: who is named on a staff row (93-sync-lessons §2.8)", () => {
  const IGOR = "teacher2@example.com";
  const names = (mock: TestMock, ...ids: string[]) => ids.map((id) => mock.store.users.get(id)!.name);
  const rowOf = async (mock: TestMock, lessonId: string) => (await mock.api.planner.getSchedule()).lessons.find((lesson) => lesson.id === lessonId)!;
  /** The developer's row of the same lesson: his calendar is another read. */
  const devRowOf = async (mock: TestMock, lessonId: string) => {
    const page = await mock.api.planner.getPlatformSchedule({ day: "2026-11-16" });
    return [...page.lessons, ...page.upcoming.lessons].find((lesson) => lesson.id === lessonId)!;
  };

  it("a teacher sees the other leaders only; an open lesson names no students, an individual one names them", async () => {
    const anna = await signedIn(ANNA);
    const coLed = await rowOf(anna, "les_open_few");
    assert.deepEqual([coLed.otherTeacherNames, coLed.studentNames, coLed.teacherNames], [names(anna, "usr_igor"), [], names(anna, "usr_anna", "usr_igor")]);
    const own = await rowOf(anna, "les_anna_sofia");
    // She leads alone: nobody else to name; the student of the lesson is named instead of the seats.
    assert.deepEqual([own.isOpen, own.otherTeacherNames, own.studentNames], [false, [], names(anna, "usr_sofia")]);
    // An open lesson with signed-up students still names none of them (its seats say how many).
    assert.deepEqual((await rowOf(anna, "les_tomorrow_group")).studentNames, []);

    const igor = await signedIn(IGOR);
    assert.deepEqual((await rowOf(igor, "les_open_few")).otherTeacherNames, names(igor, "usr_anna"));
    // An open lesson he does not lead: every leader is "another" one.
    assert.deepEqual((await rowOf(igor, "les_open_mine")).otherTeacherNames, names(igor, "usr_anna"));
  });

  it("the developer leads nothing: every leader is named, a leaderless lesson names nobody", async () => {
    const dev = await signedIn(DEV);
    assert.deepEqual((await devRowOf(dev, "les_open_few")).otherTeacherNames, names(dev, "usr_anna", "usr_igor"));
    const free = await devRowOf(dev, "les_open_free");
    assert.deepEqual([free.otherTeacherNames, free.hasTeacher, free.studentNames], [[], false, []]);
    assert.deepEqual((await devRowOf(dev, "les_anna_sofia")).studentNames, names(dev, "usr_sofia"));
  });
});
