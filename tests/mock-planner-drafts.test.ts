// `planner` member of the mock backend — homework drafts: list, new-draft form, creation, board, status,
// issue, delete (docs/spec/05-teacher-lessons-plans.md §1.5 – §1.7, §3.13 – §3.16, §4.10; 90-addendum-6 §6.2, §6.4).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { CreateHomeworkPlanInput, HomeworkPlanParams } from "../src/api/types";
import { PLAN_ERROR_CODES } from "../src/api/types";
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

const ANNA = "teacher@example.com";
const IGOR = "teacher2@example.com";
const DEV = "dev@example.com";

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

const pid = (planId: string, student: string) => `lp_${planId}_${student}`;
const num = (label: string) => `num_${label}`;
const statusOf = (mock: TestMock, studentId: string, label: string) => mock.ctx.q.status(studentId, num(label));
const planJobs = (mock: TestMock, refId?: string) => mock.store.jobs.filter((job) => job.kind === "planGeneration" && (refId === undefined || job.refId === refId));
const budgetHits = (mock: TestMock) => mock.store.limiterBuckets.get("api:ai-plans:global|global")?.hits;
const labelsOf = (mock: TestMock, participantId: string) => mock.ctx.q.items(participantId).map((item) => mock.store.numbers.get(item.homeworkNumberId)!.number);
const lastAudit = (mock: TestMock) => mock.store.auditLogs.all().at(-1)!;
const draftInput = (input: Partial<CreateHomeworkPlanInput> = {}): CreateHomeworkPlanInput => ({ topicId: "top_linear", deadlineAt: iso(3 * DAY_MS), studentIds: ["usr_timur"], ...input });

describe("planner.listHomeworkPlans", () => {
  it("lists own drafts, newest first; those issued to everybody are folded and read when asked (98 §4.1)", async () => {
    const mock = await signedIn(ANNA);
    const folded = await mock.api.planner.listHomeworkPlans();
    assert.deepEqual(folded.drafts.map((plan) => plan.id), [
      "hp_generating", "hp_stale", "hp_manual", "hp_solo", "hp_queue", "hp_ready", "hp_errors", "hp_conflict", "hp_issued", "hp_past",
    ]);
    // Folded: the rows are not read, the button of the fold knows their number.
    assert.deepEqual([folded.issued, folded.draftsTotal, folded.issuedTotal, folded.serverNow], [[], 10, 1, TEST_T0]);
    const open = await mock.api.planner.listHomeworkPlans({ drafts: 30, issued: 30 });
    assert.deepEqual(open.issued.map((plan) => plan.id), ["hp_full"]);
    const plans = [...open.drafts, ...open.issued];
    const by = (id: string) => plans.find((plan) => plan.id === id)!;

    assert.deepEqual(by("hp_ready"), {
      id: "hp_ready",
      title: "Логарифмы к пятнице",
      deadlineAt: iso(4 * DAY_MS + 8 * HOUR_MS),
      createdAt: mock.store.lessons.get("hp_ready")!.createdAt,
      topicTitle: "Логарифмические уравнения",
      participantsCount: 2,
      studentNames: ["Илья Смирнов", "Мария Волкова"],
      readyCount: 2,
      failedCount: 0,
      issuedCount: 0,
      pendingCount: 0,
      soloStudentName: null,
      soloItemsCount: null,
    });
    assert.deepEqual([by("hp_generating").pendingCount, by("hp_errors").pendingCount], [3, 0]);
    // Who a draft is for, in the order of names: two drafts of «3 ученика» on one topic are told apart (102 · 2.1).
    for (const plan of plans) {
      const people = mock.ctx.q.participants(plan.id).map((row) => mock.store.users.get(row.studentId)!.name);
      assert.deepEqual(plan.studentNames, people, plan.id);
      assert.deepEqual(plan.studentNames, [...plan.studentNames].sort((left, right) => left.localeCompare(right, "ru")), plan.id);
      assert.equal(plan.studentNames.length, plan.participantsCount, plan.id);
    }
    assert.deepEqual(by("hp_solo").studentNames, ["Илья Смирнов"]);
    // One student: his name and the size of his set.
    assert.deepEqual([by("hp_solo").soloStudentName, by("hp_solo").soloItemsCount], ["Илья Смирнов", 4]);
    assert.deepEqual([by("hp_stale").soloStudentName, by("hp_stale").soloItemsCount, by("hp_stale").pendingCount], ["Даша Белова", 0, 1]);
    assert.deepEqual([by("hp_generating").readyCount, by("hp_generating").failedCount, by("hp_generating").participantsCount], [0, 0, 3]);
    assert.deepEqual([by("hp_errors").readyCount, by("hp_errors").failedCount, by("hp_errors").participantsCount], [0, 3, 3]);
    // Полина's homework was cancelled: partly issued, among the prepared ones (98 R20).
    assert.deepEqual([by("hp_issued").issuedCount, by("hp_issued").participantsCount], [1, 2]);
    assert.deepEqual([by("hp_full").issuedCount, by("hp_full").participantsCount], [1, 1]);
    assert.ok(Date.parse(by("hp_past").deadlineAt!) < T0);
    // Auto-title «ДЗ · Тема».
    assert.equal(by("hp_full").title, format(ru.apiPlanner.homeworkPlans.draftAutoTitle, { topic: "Квадратные функции" }));

    // A list read does not start the seeded generations.
    mock.clock.advance(MINUTE_MS);
    assert.equal((await mock.api.planner.listHomeworkPlans()).drafts[0]!.readyCount, 0);

    const igor = await signedIn(IGOR);
    const nothing = await igor.api.planner.listHomeworkPlans({ issued: 30 });
    assert.deepEqual([nothing.drafts, nothing.issued, nothing.draftsTotal, nothing.issuedTotal], [[], [], 0, 0]);
    const dev = await signedIn(DEV);
    assert.equal((await dev.api.planner.listHomeworkPlans()).draftsTotal, 10);
  });
});

describe("planner.getHomeworkPlanNewForm", () => {
  it("from a lesson: its participants; no topic and no title (the pick finds them)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const title = "Открытое занятие · Квадратные функции";
    const form = await p.getHomeworkPlanNewForm({ lessonId: "les_g4" });
    const { topics, ...rest } = form;
    assert.deepEqual(rest, {
      kicker: `По итогам занятия «${title}»`,
      members: [
        { id: "usr_artem", name: "Артём Кузнецов", login: null, aiByNoteOnly: false },
        { id: "usr_kirill", name: "Кирилл Зайцев", login: null, aiByNoteOnly: false },
        { id: "usr_polina", name: "Полина Морозова", login: null, aiByNoteOnly: false },
      ],
      sourceLessonId: "les_g4",
      aiAvailable: true,
    });
    // Several students: the whole bank for the picker, without anybody's marks.
    assert.equal(topics.length, mock.store.topics.size);
    assert.ok(topics.every((topic) => topic.numbers.every((number) => number.status === null && number.lessonMark === null && number.inHomeworkUntil === null)));
    assert.deepEqual(topics.map((topic) => topic.conditionsLoaded).filter(Boolean).length, 1);

    // Entry from a student card: homework for that participant only.
    const single = await p.getHomeworkPlanNewForm({ lessonId: "les_g4", studentId: "usr_polina" });
    assert.deepEqual(single.members, [{ id: "usr_polina", name: "Полина Морозова", login: null, aiByNoteOnly: false }]);
    await rejects(p.getHomeworkPlanNewForm({ lessonId: "les_g4", studentId: "usr_ilya" }), "studentNotFound", 404);
    assert.equal((await p.getHomeworkPlanNewForm({ lessonId: "les_unscheduled" })).members.length, 3);

    const english = await signedIn(ANNA, { locale: "en" });
    const translated = await english.api.planner.getHomeworkPlanNewForm({ lessonId: "les_g4" });
    assert.equal(translated.kicker, format(en.planner.homeworkPlans.new.afterLesson, { title }));
  });

  it("from a student: that student only, no source lesson; every student is shared", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const student = await p.getHomeworkPlanNewForm({ studentId: "usr_dasha" });
    // The student stands in the field «Ученик», not over the title.
    assert.deepEqual([student.kicker, student.members, student.sourceLessonId], [null, [{ id: "usr_dasha", name: "Даша Белова", login: null, aiByNoteOnly: false }], null]);
    // The only student: the picker has his marks — the same grid as «Новое занятие».
    assert.deepEqual(student.topics, (await p.getLessonNewForm({ studentId: "usr_dasha" })).composeTopics);
    assert.ok(student.topics.some((topic) => topic.numbers.some((number) => number.status !== null)));
    // Not Анна's favorite — still a student of the platform.
    assert.equal((await p.getHomeworkPlanNewForm({ studentId: "usr_egor" })).members[0]!.name, "Егор Лебедев");
  });

  it("answers 404 for a draft as the lesson, a lesson the teacher does not lead and a missing source", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    await rejects(p.getHomeworkPlanNewForm({ lessonId: "hp_ready" }), "lessonNotFound", 404);
    await rejects(p.getHomeworkPlanNewForm({ lessonId: "les_igor_1" }), "lessonNotFound", 404);
    await rejects(p.getHomeworkPlanNewForm({ studentId: "usr_missing" }), "studentNotFound", 404);
    await rejects(p.getHomeworkPlanNewForm({} as { studentId: string }), "lessonNotFound", 404);
    // A co-leader composes homework from the lesson he co-leads.
    const igor = await signedIn(IGOR);
    assert.equal((await igor.api.planner.getHomeworkPlanNewForm({ lessonId: "les_live" })).members.length, 3);

    const dev = await signedIn(DEV);
    assert.equal((await dev.api.planner.getHomeworkPlanNewForm({ lessonId: "les_igor_1" })).members.length, 2);
  });
});

describe("planner.createHomeworkPlan", () => {
  it("creates a draft with one topic and a deadline, queues the generation and fills the time budget", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const events = captureEvents(mock);
    const deadlineAt = iso(3 * DAY_MS);
    const { planId, plan } = await p.createHomeworkPlan(draftInput({ deadlineAt: "2026-11-19T12:00:00+03:00", teacherNote: " без параметра " }));
    assert.equal(plan, "queued");

    // Auto-title «ДЗ · Тема».
    const title = format(ru.apiPlanner.homeworkPlans.draftAutoTitle, { topic: "Линейные уравнения" });
    assert.equal(title, "ДЗ · Линейные уравнения");
    const row = mock.store.lessons.get(planId)!;
    assert.deepEqual(
      [row.kind, row.title, row.autoTitle, row.teacherId, row.isOpen, row.topicId, row.deadlineAt, row.status, row.startsAt, row.subject],
      ["HOMEWORK", title, true, "usr_anna", false, "top_linear", deadlineAt, "PLANNED", null, "MATH"],
    );
    // The params keep only a title the teacher typed: an issued homework gets no automatic one.
    assert.deepEqual(row.planParams, { title: "", topicId: "top_linear", topicIds: ["top_linear"], deadlineAt, teacherNote: "без параметра", sourceLessonId: null, dailyMinutes: 60, outputLocale: "ru" });
    const participant = mock.store.participants.by("lessonId", planId)[0]!;
    assert.deepEqual([participant.studentId, participant.speed, participant.planGeneratedAt, participant.planError, participant.issuedAssignmentId], ["usr_timur", null, null, null, null]);
    assert.deepEqual(planJobs(mock, participant.id).map((job) => job.delayMs), [5000]);
    assert.equal(budgetHits(mock), 1);
    // A draft has no schedule: nobody is notified.
    assert.deepEqual(events, []);

    const pending = await p.getHomeworkPlanStatus(planId);
    assert.deepEqual([pending.total, pending.ready, pending.failed, pending.issued, pending.pending], [1, 0, 0, 0, 1]);
    mock.clock.advance(5000);
    const board = await p.getHomeworkPlanBoard(planId);
    assert.deepEqual([board.title, board.topicId, board.deadlineAt, board.topicIds, board.sourceLesson], [title, "top_linear", deadlineAt, ["top_linear"], null]);
    // 60 minutes a day × 3 days: the whole topic fits. Main part only, never a comment.
    assert.deepEqual(board.participants[0]!.items.map((item) => [item.number, item.reason]), [
      ["112", "NEW"], ["113", "NEW"], ["118", "NEW"], ["120", "NEW"], ["121", "NEW"], ["124", "NEW"], ["127", "NEW"], ["130", "NEW"],
    ]);
    assert.ok(mock.ctx.q.items(participant.id).every((item) => !item.isExtra && item.comment === null));
    assert.equal(board.participants[0]!.planSummary, "Новые номера темы по порядку — объём рассчитан на время до срока.");
    assert.deepEqual([lastAudit(mock).category, lastAudit(mock).action, lastAudit(mock).actorId, lastAudit(mock).summary], ["AI", "homework_plan.generate", "usr_anna", "Подбор домашнего задания для ученика Тимур Новиков"]);

    assert.equal((await p.listHomeworkPlans()).drafts[0]!.id, planId);
  });

  it("normalises the daily minutes and sizes the set by minutes × days until the deadline", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const params = (planId: string) => mock.store.lessons.get(planId)!.planParams as HomeworkPlanParams;

    // 15 minutes × 1 day (a deadline in two hours is "one day"): one number.
    const small = await p.createHomeworkPlan(draftInput({ deadlineAt: iso(2 * HOUR_MS), dailyMinutes: 5, title: "  Коротко  " }));
    assert.deepEqual([params(small.planId).dailyMinutes, params(small.planId).title, mock.store.lessons.get(small.planId)?.title], [15, "Коротко", "Коротко"]);
    mock.clock.advance(5000);
    const board = await p.getHomeworkPlanBoard(small.planId);
    assert.deepEqual(board.participants[0]!.items.map((item) => item.number), ["112"]);
    await p.deleteHomeworkPlan(small.planId);

    assert.equal(params((await p.createHomeworkPlan(draftInput({ dailyMinutes: 15 }))).planId).dailyMinutes, 15);
    assert.equal(params((await p.createHomeworkPlan(draftInput({ dailyMinutes: 240 }))).planId).dailyMinutes, 240);
    assert.equal(params((await p.createHomeworkPlan(draftInput({ dailyMinutes: 999 }))).planId).dailyMinutes, 240);
    const long = await p.createHomeworkPlan(draftInput({ title: "д".repeat(250), teacherNote: "н".repeat(600) }));
    assert.deepEqual([params(long.planId).title.length, params(long.planId).teacherNote.length], [200, 500]);
  });

  it("puts gaps first for homework too, without comments; stores generation errors of the draft kind", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const dasha = await p.createHomeworkPlan(draftInput({ studentIds: ["usr_dasha"] }));
    // Кирилл has closed every number of the topic.
    const kirill = await p.createHomeworkPlan(draftInput({ topicId: "top_systems", studentIds: ["usr_kirill"] }));
    // The deadline passes while the generation is waiting.
    const late = await p.createHomeworkPlan(draftInput({ deadlineAt: iso(3000) }));
    const audits = mock.store.auditLogs.size;
    mock.clock.advance(5000);

    const set = (await p.getHomeworkPlanBoard(dasha.planId)).participants[0]!;
    // The gap was picked first; the board shows the set in the order of the numbers, as the student will see it.
    assert.deepEqual(labelsOf(mock, set.id), ["127", "121", "124", "130"]);
    assert.deepEqual(set.items.map((item) => [item.number, item.reason, item.studentStatus]), [
      ["121", "NEW", null], ["124", "NEW", null], ["127", "GAP", "RED"], ["130", "NEW", null],
    ]);
    assert.ok(mock.ctx.q.items(set.id).every((item) => item.comment === null));
    assert.equal(set.planSummary, "Дома добиваем номера, которые не получились, и закрепляем новые по теме.");
    assert.equal((await p.getHomeworkPlanBoard(kirill.planId)).participants[0]!.planError, "plan-error:homeworkNoCandidates");
    assert.equal((await p.getHomeworkPlanBoard(late.planId)).participants[0]!.planError, "plan-error:homeworkParams");
    // Only the successful generation called the model; each pick error the teacher sees has its `ai.plan_failed` row.
    assert.equal(mock.store.auditLogs.size, audits + 3);
    assert.deepEqual(
      mock.store.auditLogs.filter((row) => row.action === "ai.plan_failed").slice(-2).map((row) => [row.outcome, (row.meta as { kind?: unknown; reason?: unknown }).kind, (row.meta as { reason?: unknown }).reason]),
      [["failed", "homework", "homeworkNoCandidates"], ["failed", "homework", "homeworkParams"]],
    );

    // The one-shot control: `homeworkParams` applies to a draft, `noCandidates` is translated.
    mock.api.controls.set("nextPlanOutcome", "homeworkParams");
    const forced = await p.createHomeworkPlan(draftInput({ topicId: "top_word" }));
    mock.clock.advance(5000);
    assert.equal((await p.getHomeworkPlanStatus(forced.planId)).participants[0]!.planError, "plan-error:homeworkParams");
    assert.equal(mock.api.controls.get().nextPlanOutcome, null);
    mock.api.controls.set("nextPlanOutcome", "noCandidates");
    await p.regenerateParticipant(forced.planId, mock.store.participants.by("lessonId", forced.planId)[0]!.id);
    mock.clock.advance(5000);
    assert.equal((await p.getHomeworkPlanStatus(forced.planId)).participants[0]!.planError, "plan-error:homeworkNoCandidates");
  });

  it("keeps the source lesson only when it is the caller's own lesson", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const source = async (sourceLessonId: string) => {
      const { planId } = await p.createHomeworkPlan(draftInput({ sourceLessonId, studentIds: ["usr_artem"], title: "По итогам" }));
      return [(mock.store.lessons.get(planId)!.planParams as HomeworkPlanParams).sourceLessonId, (await p.getHomeworkPlanBoard(planId)).sourceLesson];
    };
    assert.deepEqual(await source("les_g4"), ["les_g4", { id: "les_g4", title: "Открытое занятие · Квадратные функции" }]);
    assert.deepEqual(await source("les_igor_1"), [null, null]);
    assert.deepEqual(await source("hp_ready"), [null, null]);
    assert.deepEqual(await source("nope"), [null, null]);

    const dev = await signedIn(DEV);
    const any = await dev.api.planner.createHomeworkPlan(draftInput({ topicId: "top_derivative", studentIds: ["usr_sofia"], sourceLessonId: "les_igor_1" }));
    assert.equal(dev.store.lessons.get(any.planId)?.teacherId, "usr_dev");
    assert.equal((await dev.api.planner.getHomeworkPlanBoard(any.planId)).sourceLesson?.id, "les_igor_1");
  });

  it("validates the deadline, legacy topics and students; no topic is needed", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const before = mock.store.lessons.size;
    const required = ru.apiPlanner.homeworkPlans.topicAndDeadlineRequired;

    assert.equal((await rejects(p.createHomeworkPlan(draftInput({ deadlineAt: "" })), "topicAndDeadlineRequired", 400)).message, required);
    await rejects(p.createHomeworkPlan(draftInput({ deadlineAt: "в пятницу" })), "topicAndDeadlineRequired", 400);
    await rejects(p.createHomeworkPlan(draftInput({ deadlineAt: iso(-DAY_MS) })), "topicAndDeadlineRequired", 400);
    // A year outside 2000–2100 is no deadline at all.
    await rejects(p.createHomeworkPlan(draftInput({ deadlineAt: "2101-01-01T00:00:00.000Z" })), "topicAndDeadlineRequired", 400);
    // "In the future" is strict: now itself is refused, one millisecond later is fine.
    await rejects(p.createHomeworkPlan(draftInput({ deadlineAt: iso(0) })), "topicAndDeadlineRequired", 400);
    assert.equal((await p.createHomeworkPlan(draftInput({ deadlineAt: iso(1) }))).plan, "queued");

    // A legacy topic that is gone is refused, not dropped.
    assert.equal((await rejects(p.createHomeworkPlan(draftInput({ topicId: "top_missing" })), "topicNotFound", 404)).message, ru.apiCommon.topicNotFound);
    await rejects(p.createHomeworkPlan(draftInput({ topicId: undefined, topicIds: ["top_linear", "top_missing"] })), "topicNotFound", 404);

    // A new minute: the create limit is 10 per minute.
    mock.clock.advance(MINUTE_MS);
    // The site's handler order: the body (400), then the topics (404), then the students.
    await rejects(p.createHomeworkPlan(draftInput({ topicId: "top_missing", deadlineAt: iso(-DAY_MS) })), "topicAndDeadlineRequired", 400);
    await rejects(p.createHomeworkPlan(draftInput({ topicId: "top_missing", studentIds: [] })), "topicNotFound", 404);
    const nobody = await rejects(p.createHomeworkPlan(draftInput({ studentIds: [] })), "selectAtLeastOneStudent", 400);
    assert.equal(nobody.message, ru.apiPlanner.lessons.selectAtLeastOneStudent);
    await rejects(p.createHomeworkPlan(draftInput({ studentIds: ["usr_igor", "usr_anna"] })), "selectAtLeastOneStudent", 400);
    // No topic at all: the pick finds it in the comment; the title waits for it.
    const untitled = await p.createHomeworkPlan(draftInput({ topicId: undefined, teacherNote: "логарифмы" }));
    assert.deepEqual([mock.store.lessons.get(untitled.planId)?.topicId, mock.store.lessons.get(untitled.planId)?.title], [null, ru.apiPlanner.homeworkPlans.draftAutoTitleNoTopic]);

    const extra: string[] = [];
    for (let index = 0; index < 21; index += 1) {
      const id = `usr_extra_${index}`;
      mock.store.users.insert({ id, name: `Ученик ${index}`, email: `extra${index}@example.com`, role: "STUDENT", createdAt: iso(0), updatedAt: iso(0), password: "student123" });
      extra.push(id);
    }
    const own = ["usr_ilya", "usr_maria", "usr_artem", "usr_polina", "usr_kirill", "usr_dasha", "usr_timur", "usr_sofia", "usr_egor", "usr_orphan"];
    const tooMany = await rejects(p.createHomeworkPlan(draftInput({ studentIds: [...own, ...extra] })), "tooManyStudents", 400);
    assert.deepEqual([tooMany.message, tooMany.params], ["Не больше 30 учеников за раз.", { max: 30 }]);
    assert.equal(mock.store.lessons.size, before + 2);

    // Exactly 30 students: one draft, 30 generations from the daily budget.
    const thirty = await p.createHomeworkPlan(draftInput({ studentIds: [...own, ...extra.slice(0, 20)] }));
    assert.equal(mock.store.participants.by("lessonId", thirty.planId).length, 30);
    assert.equal(budgetHits(mock), 32);
  });

  it("the pick listens to the wish: as many problems as it names, of the topic it means", async () => {
    const mock = await signedIn(ANNA);
    const picked = async (teacherNote: string) => {
      const { planId } = await mock.api.planner.createHomeworkPlan(draftInput({ topicId: undefined, teacherNote }));
      mock.clock.advance(MINUTE_MS);
      const board = await mock.api.planner.getHomeworkPlanBoard(planId);
      const items = board.participants[0]!.items;
      return { title: board.title, count: items.length, topics: new Set(items.map((item) => mock.ctx.q.number(item.homeworkNumberId)?.topicId)) };
    };
    const logarithms = { title: "ДЗ · Логарифмические уравнения", count: 4, topics: new Set(["top_log"]) };
    assert.deepEqual(await picked("4 задачи по логарифмам"), logarithms);
    // More than the minutes until the deadline would take.
    assert.ok((await picked("логарифмы")).count > 4);
    // The examples of the field itself: no topic is named, and «задачи» is not the name of «Текстовые задачи».
    for (const example of [ru.planner.homeworkPlans.createForm.notePlaceholder, en.planner.homeworkPlans.createForm.notePlaceholder]) {
      const { count, topics } = await picked(example.replace(/^[^:]+: /, ""));
      assert.deepEqual([count, topics.has("top_word")], [4, false], example);
    }
  });

  it("creates the draft even when the planner is off, the budget is used up or the queue is full", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const errorOf = (planId: string) => mock.store.participants.by("lessonId", planId).map((participant) => participant.planError);

    mock.store.patchSettings({ homeworkPlanEnabled: false });
    const off = await p.createHomeworkPlan(draftInput({ studentIds: ["usr_artem", "usr_kirill"] }));
    assert.equal(off.plan, "unavailable");
    assert.deepEqual(errorOf(off.planId), ["plan-error:unavailable", "plan-error:unavailable"]);
    assert.equal((await p.getHomeworkPlanBoard(off.planId)).aiAvailable, false);
    // The lesson switch is a different one.
    assert.equal((await p.createLesson({ startsAt: iso(DAY_MS), studentIds: ["usr_timur"] })).plan, "queued");
    mock.store.patchSettings({ homeworkPlanEnabled: true, lessonPlanEnabled: false });
    assert.equal((await p.createHomeworkPlan(draftInput())).plan, "queued");
    assert.equal(budgetHits(mock), 2);

    // One budget for lessons and drafts.
    mock.api.controls.exhaust("api:ai-plans:global", "global");
    const budget = await p.createHomeworkPlan(draftInput());
    assert.equal(budget.plan, "budgetExhausted");
    assert.deepEqual(errorOf(budget.planId), ["plan-error:budgetExhausted"]);
    assert.equal(budgetHits(mock), 300);
    mock.api.controls.clearLimiters();

    mock.api.controls.set("planQueueFull", true);
    const queue = await p.createHomeworkPlan(draftInput());
    assert.equal(queue.plan, "queueFull");
    assert.deepEqual(errorOf(queue.planId), ["plan-error:queueFull"]);
    assert.equal(planJobs(mock, mock.store.participants.by("lessonId", queue.planId)[0]!.id).length, 0);
  });

  it("is limited to 10 creates per minute; issue and delete share the bucket with a limit of 30", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    for (let index = 0; index < 10; index += 1) await p.createHomeworkPlan(draftInput());
    const refused = await rejects(p.createHomeworkPlan(draftInput()), "rateLimited", 429);
    assert.deepEqual([refused.message, refused.retryAfterSeconds], [ru.apiCommon.rateLimited, 60]);
    // The same bucket, the higher limit: issue and delete still pass.
    assert.equal((await p.issueHomeworkPlan("hp_full")).issued.length, 0);
    await p.deleteHomeworkPlan("hp_queue");

    mock.api.controls.exhaust("api:homework-plan#issue-delete", "usr_anna");
    await rejects(p.issueHomeworkPlan("hp_ready"), "rateLimited", 429);
    await rejects(p.deleteHomeworkPlan("hp_ready"), "rateLimited", 429);
    assert.ok(mock.store.lessons.has("hp_ready"));
    mock.clock.advance(MINUTE_MS);
    assert.equal((await p.createHomeworkPlan(draftInput())).plan, "queued");
  });
});

describe("planner.createHomeworkPlan: a set picked by hand (98 §4.1)", () => {
  const manual = (numberIds: string[], input: Partial<CreateHomeworkPlanInput> = {}) => draftInput({ topicId: undefined, numberIds, ...input });

  it("is ready at once for everybody, in the order of the numbers; no job, no budget, no journal row of the AI", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const audits = mock.store.auditLogs.filter((row) => row.category === "AI").length;
    // Twice the same, an unknown one, blanks: dropped; the order of the taps does not matter.
    const { planId, plan } = await p.createHomeworkPlan(manual([num("010204"), num("118"), " num_010203 ", num("010204"), "num_nope", ""], { studentIds: ["usr_timur", "usr_dasha"] }));
    assert.equal(plan, "skipped");
    assert.equal(budgetHits(mock), undefined);
    const board = await p.getHomeworkPlanBoard(planId);
    assert.deepEqual(board.participants.map((participant) => participant.items.map((item) => [item.number, item.reason])), [
      [["118", "NEW"], ["010203", "NEW"], ["010204", "NEW"]],
      [["118", "NEW"], ["010203", "NEW"], ["010204", "NEW"]],
    ]);
    assert.ok(board.participants.every((participant) => participant.planGeneratedAt === TEST_T0 && participant.planSummary === null && participant.planError === null && !participant.editedAfterPlan));
    assert.deepEqual(board.participants.flatMap((participant) => planJobs(mock, participant.id)), []);
    assert.equal(mock.store.auditLogs.filter((row) => row.category === "AI").length, audits);
    // The topic of most numbers names the draft.
    assert.deepEqual([board.title, board.topicId, board.topicIds], ["ДЗ · Логарифмические уравнения", "top_log", ["top_log", "top_linear"]]);
    const item = (await p.listHomeworkPlans()).drafts[0]!;
    assert.deepEqual([item.id, item.readyCount, item.pendingCount, item.topicTitle], [planId, 2, 0, "Логарифмические уравнения"]);
  });

  // 102 · 2.1: a set for several holds a number that one of them has counted; the app takes it out of his set before the page opens, by the calls
  // there are. Without it «Выдать всем» refused him altogether.
  it("for several: a counted number leaves the set of the one who has it, and everybody gets his homework", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const studentIds = ["usr_timur", "usr_dasha"];
    for (const label of ["112", "118"]) await mock.api.teacherStudents.setNumberStatus("usr_dasha", num(label), label === "112" ? "GREEN" : null);
    const { planId } = await p.createHomeworkPlan(manual(["112", "118"].map(num), { studentIds }));
    for (const participant of (await p.getHomeworkPlanBoard(planId)).participants) {
      const known = participant.items.map((item) => item.homeworkNumberId);
      const rest = known.filter((id) => participant.statuses[id] !== "GREEN" && participant.statuses[id] !== "YELLOW");
      if (rest.length < known.length) await p.saveLessonItems(planId, participant.id, rest, [], known);
    }
    assert.deepEqual((await p.getHomeworkPlanBoard(planId)).participants.map((participant) => [participant.studentId, participant.items.map((item) => item.number)]), [
      ["usr_dasha", ["118"]],
      ["usr_timur", ["112", "118"]],
    ]);
    const { issued, failed } = await p.issueHomeworkPlan(planId);
    assert.deepEqual([issued.length, failed], [2, []]);
    assert.deepEqual((await p.listHomeworkPlans({ issued: 30 })).issued.find((plan) => plan.id === planId)?.studentNames, ["Даша Белова", "Тимур Новиков"]);
  });

  // 102 · 10.6: the form sends them with a set made by hand, too, so that «Подобрать ИИ» of this draft later does not count by 60.
  it("keeps the minutes a day for the AI that may pick it anew", async () => {
    const mock = await signedIn(ANNA);
    const { planId } = await mock.api.planner.createHomeworkPlan(manual([num("112")], { dailyMinutes: 30 }));
    const minutesOf = (id: string) => (mock.store.lessons.get(id)?.planParams as { dailyMinutes?: number } | null)?.dailyMinutes;
    assert.equal(minutesOf(planId), 30);
    assert.equal(minutesOf((await mock.api.planner.createHomeworkPlan(manual([num("113")]))).planId), 60, "nothing sent: the server's own default");
  });

  it("works with the AI off, and keeps a title the teacher typed", async () => {
    const mock = await signedIn(ANNA);
    mock.store.patchSettings({ aiEnabled: false });
    const { planId, plan } = await mock.api.planner.createHomeworkPlan(manual([num("112")], { title: "Разминка" }));
    assert.equal(plan, "skipped");
    const board = await mock.api.planner.getHomeworkPlanBoard(planId);
    assert.deepEqual([board.title, board.topicId, board.aiAvailable, board.participants[0]!.planError], ["Разминка", "top_linear", false, null]);
    const { issued } = await mock.api.planner.issueHomeworkPlan(planId);
    assert.equal(mock.store.homeworks.get(issued[0]!.assignmentId)?.title, "Разминка");
  });

  it("refuses nothing known and more than 40 — never cut; the deadline and the students are checked first", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const plans = mock.store.lessons.size;
    const known = mock.store.numbers.all().map((number) => number.id);
    assert.ok(known.length > 40);
    const none = await rejects(p.createHomeworkPlan(manual([])), "pickNumbers", 400);
    assert.equal(none.message, ru.apiPlanner.homeworkPlans.pickNumbers);
    await rejects(p.createHomeworkPlan(manual(["num_nope", " "])), "pickNumbers", 400);
    const many = await rejects(p.createHomeworkPlan(manual(known.slice(0, 41))), "tooManyMain", 400);
    assert.deepEqual([many.message, many.params], [format(ru.apiPlanner.lessonItems.tooManyMain, { max: 40 }), { max: 40 }]);
    await rejects(p.createHomeworkPlan(manual([], { deadlineAt: iso(-1) })), "topicAndDeadlineRequired", 400);
    await rejects(p.createHomeworkPlan(manual([], { studentIds: ["nope"] })), "selectAtLeastOneStudent", 400);
    assert.equal(mock.store.lessons.size, plans);
    const { planId } = await p.createHomeworkPlan(manual(known.slice(0, 40)));
    assert.equal((await p.getHomeworkPlanBoard(planId)).participants[0]!.items.length, 40);
  });
});

describe("planner.setHomeworkPlanDeadline (98 §4.1)", () => {
  it("moves the deadline of a draft; homework already issued keeps its own; nothing is journalled or sent", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const audits = mock.store.auditLogs.size;
    const events = captureEvents(mock);
    const issuedDeadline = mock.store.homeworks.get("hw_artem_issued")!.deadlineAt;
    assert.deepEqual(await p.setHomeworkPlanDeadline("hp_issued", "2026-11-21T20:00:00+03:00"), { deadlineAt: "2026-11-21T17:00:00.000Z" });
    assert.equal((await p.getHomeworkPlanBoard("hp_issued")).deadlineAt, "2026-11-21T17:00:00.000Z");
    assert.equal(mock.store.homeworks.get("hw_artem_issued")!.deadlineAt, issuedDeadline);
    assert.deepEqual([mock.store.auditLogs.size, events], [audits, []]);
    // Полина's part is issued with the new deadline.
    const { issued } = await p.issueHomeworkPlan("hp_issued");
    assert.equal(mock.store.homeworks.get(issued[0]!.assignmentId)!.deadlineAt, "2026-11-21T17:00:00.000Z");
  });

  it("brings a draft whose deadline has passed back: the retry finds numbers and the homework can be issued", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    await rejects(p.issueHomeworkPlan("hp_past"), "deadlinePassed", 400);
    await p.setHomeworkPlanDeadline("hp_past", iso(4 * DAY_MS));
    await p.regenerateParticipant("hp_past", pid("hp_past", "ilya"));
    mock.clock.advance(5000);
    const ilya = (await p.getHomeworkPlanBoard("hp_past")).participants[0]!;
    assert.deepEqual([ilya.planError, ilya.items.length > 0], [null, true]);
    assert.equal((await p.issueHomeworkPlan("hp_past")).issued.length, 1);
  });

  it("refuses a missing, unreadable, unstorable or passed deadline and a foreign draft; shares the bucket of issue and delete", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    for (const bad of ["", "завтра", "9999-01-01T00:00:00Z", iso(-1), TEST_T0]) {
      const error = await rejects(p.setHomeworkPlanDeadline("hp_ready", bad), "topicAndDeadlineRequired", 400);
      assert.equal(error.message, "Укажите срок сдачи в будущем.");
    }
    await rejects(p.setHomeworkPlanDeadline("hp_ready", null as unknown as string), "topicAndDeadlineRequired", 400);
    await rejects(p.setHomeworkPlanDeadline("les_live", iso(DAY_MS)), "draftNotFound", 404);
    const igor = await signedIn(IGOR);
    await rejects(igor.api.planner.setHomeworkPlanDeadline("hp_ready", iso(DAY_MS)), "draftNotFound", 404);
    const dev = await signedIn(DEV);
    assert.deepEqual(await dev.api.planner.setHomeworkPlanDeadline("hp_ready", iso(DAY_MS)), { deadlineAt: iso(DAY_MS) });

    const limited = await signedIn(ANNA);
    for (let index = 0; index < 29; index += 1) await limited.api.planner.setHomeworkPlanDeadline("hp_ready", iso(DAY_MS));
    await limited.api.planner.issueHomeworkPlan("hp_full");
    const error = await rejects(limited.api.planner.setHomeworkPlanDeadline("hp_ready", iso(DAY_MS)), "rateLimited", 429);
    assert.equal(error.retryAfterSeconds !== undefined, true);
  });
});

describe("a draft is named by its numbers (97-sync-staff §3.5 rule 4)", () => {
  it("a manual save, an AI edit and a new pick move the topic and the auto-title; an own title and an emptied set stay", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const { planId } = await p.createHomeworkPlan(draftInput({ topicId: undefined, numberIds: [num("010203"), num("010204")] }));
    const participant = mock.store.participants.by("lessonId", planId)[0]!.id;
    const state = async () => {
      const board = await p.getHomeworkPlanBoard(planId);
      return [board.title, board.topicId];
    };
    assert.deepEqual(await state(), ["ДЗ · Логарифмические уравнения", "top_log"]);
    // More linear equations than logarithms now.
    await p.saveLessonItems(planId, participant, ["010213", "112", "113"].map(num));
    assert.deepEqual(await state(), ["ДЗ · Линейные уравнения", "top_linear"]);
    // Emptied: the topic stays — the next pick goes by it.
    await p.saveLessonItems(planId, participant, []);
    assert.deepEqual(await state(), ["ДЗ · Линейные уравнения", "top_linear"]);
    // «Изменить по просьбе»: two of another topic come.
    await p.saveLessonItems(planId, participant, [num("112")]);
    await p.regenerateParticipant(planId, participant, { teacherNote: "добавь 204 и 207", edit: true });
    mock.clock.advance(5000);
    assert.deepEqual(await state(), ["ДЗ · Квадратные функции", "top_quadratic"]);
    // «Подобрать заново» with a new request: another topic.
    await p.regenerateParticipant(planId, participant, { teacherNote: "логарифмические уравнения" });
    mock.clock.advance(5000);
    assert.deepEqual(await state(), ["ДЗ · Логарифмические уравнения", "top_log"]);

    await p.saveLessonItems("hp_ready", pid("hp_ready", "ilya"), ["112", "113", "118"].map(num));
    await p.saveLessonItems("hp_ready", pid("hp_ready", "maria"), ["112", "113", "118"].map(num));
    const own = await p.getHomeworkPlanBoard("hp_ready");
    assert.deepEqual([own.title, own.topicId], ["Логарифмы к пятнице", "top_linear"]);
  });

  it("«Подобрать заново» without a request stays with the topic the draft has", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const { planId } = await p.createHomeworkPlan(draftInput({ topicId: undefined, numberIds: [num("010203"), num("010204")] }));
    await p.regenerateParticipant(planId, mock.store.participants.by("lessonId", planId)[0]!.id, { teacherNote: "" });
    mock.clock.advance(5000);
    const board = await p.getHomeworkPlanBoard(planId);
    assert.deepEqual([board.title, board.topicIds], ["ДЗ · Логарифмические уравнения", ["top_log"]]);
  });
});

describe("planner.getHomeworkPlanBoard", () => {
  it("returns the draft with its topic, deadline and sets (no bank: manual additions use getNumberBank)", async () => {
    const mock = await signedIn(ANNA);
    const board = await mock.api.planner.getHomeworkPlanBoard("hp_ready");
    assert.deepEqual(Object.keys(board).sort(), [
      "aiAvailable", "deadlineAt", "id", "participants", "serverNow", "sourceLesson", "title", "topicId", "topicIds",
    ]);
    assert.deepEqual(
      [board.serverNow, board.id, board.title, board.topicId, board.topicIds, board.deadlineAt, board.sourceLesson, board.aiAvailable],
      [TEST_T0, "hp_ready", "Логарифмы к пятнице", "top_log", ["top_log"], iso(4 * DAY_MS + 8 * HOUR_MS), null, true],
    );

    assert.deepEqual(board.participants.map((participant) => participant.studentName), ["Илья Смирнов", "Мария Волкова"]);
    const ilya = board.participants[0]!;
    assert.deepEqual(Object.keys(ilya).sort(), [
      "aiByNoteOnly", "createdAt", "editedAfterPlan", "id", "inHomeworkUntil", "issuedAssignmentId", "issuedAt", "items", "planError", "planGeneratedAt", "planRequestedAt", "planSummary",
      "statuses", "studentId", "studentLogin", "studentName",
    ]);
    // Every mark of the student and the numbers of his active homework: the picker blocks a counted number.
    assert.deepEqual([ilya.statuses[num("010204")], ilya.statuses[num("010208")]], ["GREEN", undefined]);
    assert.deepEqual(ilya.inHomeworkUntil, mock.ctx.q.activeHomeworkUntil("usr_ilya"));
    assert.deepEqual([ilya.studentLogin, ilya.editedAfterPlan, ilya.planRequestedAt], [null, false, mock.store.participants.get(ilya.id)!.updatedAt]);
    assert.equal((await mock.api.planner.getHomeworkPlanBoard("hp_solo")).participants[0]!.editedAfterPlan, true);
    assert.deepEqual([ilya.id, ilya.issuedAssignmentId, ilya.issuedAt, ilya.planError], [pid("hp_ready", "ilya"), null, null, null]);
    assert.deepEqual(Object.keys(ilya.items[0]!).sort(), ["conditionLatex", "homeworkNumberId", "id", "number", "reason", "studentStatus"]);
    assert.deepEqual(ilya.items.map((item) => [item.number, item.studentStatus]), [["010211", "RED"], ["010212", null], ["010213", null], ["010214", null]]);
    assert.equal(ilya.items[0]!.conditionLatex, mock.store.numbers.get(num("010211"))!.conditionLatex);
    assert.equal(JSON.stringify(board).includes("answerLatex"), false);

    // The extra part does not exist for homework: such items are filtered out of the board.
    await mock.api.planner.saveLessonItems("hp_ready", ilya.id, ["010211", "010212"].map(num), [num("010203")]);
    assert.deepEqual((await mock.api.planner.getHomeworkPlanBoard("hp_ready")).participants[0]!.items.map((item) => item.number), ["010211", "010212"]);
    assert.equal((await mock.api.planner.getHomeworkPlanStatus("hp_ready")).participants[0]!.itemsCount, 3);
  });

  it("a cancelled homework is a draft again on the board, and the source lesson", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    // Coverage "draft.issued.partly.deadlinePassed".
    const issued = await p.getHomeworkPlanBoard("hp_issued");
    assert.deepEqual(issued.sourceLesson, { id: "les_g4", title: "Открытое занятие · Квадратные функции" });
    const [artem, polina] = issued.participants;
    assert.deepEqual([artem!.issuedAssignmentId, artem!.issuedAt], ["hw_artem_issued", mock.store.participants.get(pid("hp_issued", "artem"))!.issuedAt]);
    assert.deepEqual([polina!.issuedAssignmentId, polina!.issuedAt, polina!.items.length], [null, null, 2]);

    // Coverage "draft.issue.fullyIssued".
    const full = await p.getHomeworkPlanBoard("hp_full");
    assert.deepEqual(full.participants.map((participant) => participant.issuedAssignmentId), ["hw_maria_done3"]);

    const past = await p.getHomeworkPlanBoard("hp_past");
    assert.deepEqual([Date.parse(past.deadlineAt!) < T0, past.participants[0]!.planError], [true, "plan-error:homeworkParams"]);

    // The source lesson disappears with the lesson.
    await p.deleteLesson("les_g4");
    assert.equal((await p.getHomeworkPlanBoard("hp_issued")).sourceLesson, null);
  });

  it("shows every stored plan error raw; the dictionary renders each code", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const stored = new Set<string>();
    for (const id of ["hp_errors", "hp_queue", "hp_past"]) for (const participant of (await p.getHomeworkPlanBoard(id)).participants) stored.add(participant.planError ?? "");
    for (const id of ["les_unscheduled", "les_ai_off", "les_budget"]) for (const participant of (await p.getLessonBoard(id)).participants) stored.add(participant.planError ?? "");
    // Coverage "plan.error.everyCodeStored": the nine generation codes reach the client (emptyPlan also as the legacy
    // sentence). The three codes of the edit modes are written only by a pick on the board.
    const editCodes: readonly string[] = ["setFull", "editNoChanges", "editWhileChecking"];
    for (const code of PLAN_ERROR_CODES) {
      if (editCodes.includes(code)) {
        assert.equal(planErrorText(`plan-error:${code}`, ru.planner.planErrors), ru.planner.planErrors[code]);
        continue;
      }
      assert.ok(stored.has(`plan-error:${code}`), code);
      assert.equal(planErrorText(`plan-error:${code}`, ru.planner.planErrors), ru.planner.planErrors[code]);
    }
    assert.deepEqual(
      (await p.getHomeworkPlanBoard("hp_errors")).participants.map((participant) => [participant.studentName, participant.planError, participant.items.length]),
      [
        ["Артём Кузнецов", "plan-error:emptyPlan", 0],
        ["Кирилл Зайцев", "plan-error:homeworkNoCandidates", 0],
        ["Полина Морозова", "plan-error:studentMissing", 0],
      ],
    );
  });

  it("resolves the seeded generation one participant after another, counted from the first read", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    mock.clock.advance(HOUR_MS);
    const states = async () => (await p.getHomeworkPlanBoard("hp_generating")).participants.map((participant) => (participant.planGeneratedAt ? "ready" : participant.planError ? "failed" : "pending"));
    assert.deepEqual(await states(), ["pending", "pending", "pending"]);
    mock.clock.advance(4999);
    assert.deepEqual(await states(), ["pending", "pending", "pending"]);
    mock.clock.advance(1);
    assert.deepEqual(await states(), ["ready", "pending", "pending"]);
    mock.clock.advance(1000);
    assert.deepEqual(await states(), ["ready", "failed", "pending"]);
    const status = await p.getHomeworkPlanStatus("hp_generating");
    assert.deepEqual([status.total, status.ready, status.failed, status.issued, status.pending], [3, 1, 1, 0, 1]);
    mock.clock.advance(1000);
    assert.deepEqual(await states(), ["ready", "failed", "ready"]);

    const board = await p.getHomeworkPlanBoard("hp_generating");
    assert.deepEqual(board.participants.map((participant) => [participant.studentName, participant.planError, participant.items.map((item) => item.number).join()]), [
      ["Артём Кузнецов", null, "401,402,403,404,405"],
      ["Кирилл Зайцев", "plan-error:homeworkNoCandidates", ""],
      ["Полина Морозова", null, "401,402,403,404"],
    ]);
    assert.equal(board.participants[0]!.planSummary, "Системы по нарастающей: подстановка, затем сложение.");
    assert.equal(planJobs(mock).some((job) => job.refId.startsWith("lp_hp_generating_")), false);
  });

  it("leaves a stale draft pending until somebody retries", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    mock.clock.advance(HOUR_MS);
    const stale = (await p.getHomeworkPlanBoard("hp_stale")).participants[0]!;
    assert.deepEqual([stale.planGeneratedAt, stale.planError, stale.createdAt], [null, null, iso(-20 * MINUTE_MS)]);
    assert.equal((await p.getHomeworkPlanStatus("hp_stale")).pending, 1);

    assert.deepEqual(await p.regenerateParticipant("hp_stale", stale.id), { planRequestedAt: iso(HOUR_MS) });
    mock.clock.advance(5000);
    const ready = (await p.getHomeworkPlanBoard("hp_stale")).participants[0]!;
    assert.ok(ready.planGeneratedAt !== null && ready.items.length > 0);
    assert.ok(ready.items.every((item) => mock.store.numbers.get(item.homeworkNumberId)?.topicId === "top_word"));
  });

  it("answers 404 for a lesson id and a foreign or missing draft; a draft without a topic yet is shown", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    assert.equal((await rejects(p.getHomeworkPlanBoard("les_live"), "draftNotFound", 404)).message, ru.apiCommon.draftNotFound);
    await rejects(p.getHomeworkPlanBoard("nope"), "draftNotFound", 404);
    await rejects(p.getHomeworkPlanStatus("les_live"), "draftNotFound", 404);
    await rejects(p.getHomeworkPlanStatus("nope"), "draftNotFound", 404);

    // Before the first generation a draft has no main topic: the board shows it all the same.
    mock.store.lessons.update("hp_ready", { topicId: null });
    assert.equal((await p.getHomeworkPlanBoard("hp_ready")).topicId, null);

    const igor = await signedIn(IGOR);
    await rejects(igor.api.planner.getHomeworkPlanBoard("hp_ready"), "draftNotFound", 404);
    await rejects(igor.api.planner.getHomeworkPlanStatus("hp_ready"), "draftNotFound", 404);
    const dev = await signedIn(DEV);
    assert.equal((await dev.api.planner.getHomeworkPlanBoard("hp_ready")).participants.length, 2);
  });
});

describe("planner.getHomeworkPlanStatus", () => {
  it("counts who has the homework, whose set is ready and whose failed", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const issued = await p.getHomeworkPlanStatus("hp_issued");
    assert.deepEqual([issued.total, issued.ready, issued.failed, issued.issued, issued.pending], [2, 2, 0, 1, 0]);
    assert.deepEqual(issued.participants[1], {
      participantId: pid("hp_issued", "polina"),
      studentId: "usr_polina",
      name: "Полина Морозова",
      planGeneratedAt: mock.store.participants.get(pid("hp_issued", "polina"))!.planGeneratedAt,
      planError: null,
      // Her homework was cancelled: a draft again (98 R20).
      issuedAssignmentId: null,
      issuedAt: null,
      itemsCount: 2,
    });

    const errors = await p.getHomeworkPlanStatus("hp_errors");
    assert.deepEqual([errors.total, errors.ready, errors.failed, errors.issued, errors.pending], [3, 0, 3, 0, 0]);
    const conflict = await p.getHomeworkPlanStatus("hp_conflict");
    assert.deepEqual([conflict.ready, conflict.participants.map((participant) => participant.itemsCount)], [3, [4, 3, 0]]);
  });
});

describe("planner.issueHomeworkPlan", () => {
  it("issues to everyone who can receive it and reports the rest (draft.issue.mixed … draft.issue.fix)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const plan = mock.store.lessons.get("hp_conflict")!;
    const events = captureEvents(mock);
    const homeworks = mock.store.homeworks.size;

    // draft.issue.mixed
    const mixed = await p.issueHomeworkPlan("hp_conflict");
    assert.equal(mixed.issued.length, 1);
    const kirill = mixed.issued[0]!;
    assert.deepEqual([kirill.participantId, kirill.studentId, kirill.name], [pid("hp_conflict", "kirill"), "usr_kirill", "Кирилл Зайцев"]);
    assert.deepEqual(mixed.failed, [
      {
        participantId: pid("hp_conflict", "artem"),
        studentId: "usr_artem",
        name: "Артём Кузнецов",
        code: "solvedConflict",
        message: format(ru.apiPlanner.homeworkIssue.solvedConflictMany, { numbers: "127, 130" }),
        conflictNumbers: ["127", "130"],
      },
      { participantId: pid("hp_conflict", "polina"), studentId: "usr_polina", name: "Полина Морозова", code: "emptySet", message: "Набор пуст — добавьте номера." },
    ]);

    // Кирилл got a normal homework: the draft's deadline, the numbers of his set; an auto-title stays with the draft — the
    // homework is shown as «ДЗ N · Тема» (97-sync-staff §3.5 rule 7).
    const assignment = mock.store.homeworks.get(kirill.assignmentId)!;
    assert.deepEqual([assignment.studentId, assignment.topicId, assignment.title, assignment.deadlineAt], ["usr_kirill", "top_linear", null, plan.deadlineAt]);
    assert.deepEqual(mock.ctx.q.homeworkNumbers(assignment.id).map((number) => number.number), ["112", "113", "118"]);
    assert.equal(mock.store.homeworks.size, homeworks + 1);
    // Status rows exist for every number and carry the mirrored deadline; colours are untouched.
    assert.deepEqual(
      ["112", "113", "118"].map((label) => [statusOf(mock, "usr_kirill", label)?.status, statusOf(mock, "usr_kirill", label)?.deadlineAt]),
      [["RED", plan.deadlineAt], [null, plan.deadlineAt], [null, plan.deadlineAt]],
    );
    const stamp = mock.store.participants.get(pid("hp_conflict", "kirill"))!;
    assert.deepEqual([stamp.issuedAssignmentId, stamp.issuedAt], [assignment.id, TEST_T0]);
    const notification = mock.store.notifications.by("userId", "usr_kirill").at(-1)!;
    assert.deepEqual([notification.type, notification.href, notification.readAt], ["homework-assigned", `/student/homeworks/${assignment.id}`, null]);
    assert.deepEqual(events, [{ kind: "student-deadlines-changed", studentId: "usr_kirill", topicId: "top_linear" }]);
    // Nothing was created for the refused participants.
    assert.equal(mock.store.participants.get(pid("hp_conflict", "artem"))?.issuedAssignmentId, null);
    assert.equal(mock.store.notifications.by("userId", "usr_artem").some((row) => row.createdAt === TEST_T0), false);

    const status = await p.getHomeworkPlanStatus("hp_conflict");
    assert.deepEqual([status.issued, status.total], [1, 3]);
    assert.equal((await p.listHomeworkPlans()).drafts.find((entry) => entry.id === "hp_conflict")?.issuedCount, 1);

    // draft.issue.repeat: Кирилл is skipped silently, only the failures come back, nothing is created.
    const repeat = await p.issueHomeworkPlan("hp_conflict", []);
    assert.deepEqual([repeat.issued, repeat.failed.map((entry) => entry.code)], [[], ["solvedConflict", "emptySet"]]);
    assert.equal(mock.store.homeworks.size, homeworks + 1);

    // draft.issue.single
    const single = await p.issueHomeworkPlan("hp_conflict", [pid("hp_conflict", "artem")]);
    assert.deepEqual([single.issued, single.failed.map((entry) => [entry.name, entry.code])], [[], [["Артём Кузнецов", "solvedConflict"]]]);

    // The issued participant is frozen.
    await rejects(p.saveLessonItems("hp_conflict", pid("hp_conflict", "kirill"), []), "homeworkAlreadyIssued", 409);
    await rejects(p.regenerateParticipant("hp_conflict", pid("hp_conflict", "kirill")), "homeworkAlreadyIssued", 409);
    const board = await p.getHomeworkPlanBoard("hp_conflict");
    assert.deepEqual(board.participants.map((participant) => participant.issuedAssignmentId), [null, assignment.id, null]);

    // draft.issue.fix: remove the solved numbers from Артём's set, then issue.
    await p.saveLessonItems("hp_conflict", pid("hp_conflict", "artem"), ["120", "124"].map(num));
    const fixed = await p.issueHomeworkPlan("hp_conflict", [pid("hp_conflict", "artem")]);
    assert.deepEqual([fixed.issued.map((entry) => entry.name), fixed.failed], [["Артём Кузнецов"], []]);
    assert.deepEqual(mock.ctx.q.homeworkNumbers(fixed.issued[0]!.assignmentId).map((number) => number.number), ["120", "124"]);
    assert.equal((await p.getHomeworkPlanStatus("hp_conflict")).issued, 2);
  });

  it("issues after the conflicting statuses were cleared (draft.issue.fixByStatus)", async () => {
    const mock = await signedIn(ANNA);
    const anna = mock.store.users.get("usr_anna")!;
    for (const label of ["127", "130"]) mock.ctx.progress.write({ source: "teacher", status: null, studentId: "usr_artem", homeworkNumberId: num(label), actor: anna });
    const result = await mock.api.planner.issueHomeworkPlan("hp_conflict", [pid("hp_conflict", "artem")]);
    assert.deepEqual(result.failed, []);
    assert.deepEqual(mock.ctx.q.homeworkNumbers(result.issued[0]!.assignmentId).map((number) => number.number), ["120", "124", "127", "130"]);
  });

  it("an undone issue is a draft again: in the list, on the board, and it can be changed and issued anew", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const ids = () => p.listHomeworkPlans({ issued: 30 }).then((list) => [list.drafts.some((plan) => plan.id === "hp_manual"), list.issued.some((plan) => plan.id === "hp_manual")]);
    const { issued } = await p.issueHomeworkPlan("hp_manual");
    assert.deepEqual(await ids(), [false, true]);
    // «Отменить» of the notice: `cancelHomework` of every homework the press has issued.
    for (const entry of issued) await mock.api.teacherStudents.cancelHomework(entry.assignmentId);
    assert.deepEqual(await ids(), [true, false]);
    const maria = (await p.getHomeworkPlanBoard("hp_manual")).participants[0]!;
    assert.deepEqual([maria.issuedAssignmentId, maria.issuedAt, maria.items.map((item) => item.number)], [null, null, ["513", "514", "515", "517"]]);
    await p.saveLessonItems("hp_manual", maria.id, ["513", "514"].map(num));
    assert.equal((await p.issueHomeworkPlan("hp_manual")).issued.length, 1);
  });

  it("reports one solved number with the singular text, in the caller's language", async () => {
    const mock = await signedIn(ANNA, { locale: "en" });
    await mock.api.planner.saveLessonItems("hp_conflict", pid("hp_conflict", "artem"), ["120", "127"].map(num));
    const { failed } = await mock.api.planner.issueHomeworkPlan("hp_conflict", [pid("hp_conflict", "artem"), pid("hp_conflict", "polina")]);
    assert.deepEqual(failed.map((entry) => [entry.code, entry.message, entry.conflictNumbers]), [
      ["solvedConflict", format(en.apiPlanner.homeworkIssue.solvedConflictOne, { numbers: "127" }), ["127"]],
      ["emptySet", en.apiPlanner.homeworkPlanIssue.emptySet, undefined],
    ]);
  });

  it("issues a whole draft and is idempotent; a cancelled homework is issued anew", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const first = await p.issueHomeworkPlan("hp_ready");
    assert.deepEqual([first.issued.map((entry) => entry.name), first.failed], [["Илья Смирнов", "Мария Волкова"], []]);
    // The title the teacher typed goes onto the homework.
    assert.ok(first.issued.every((entry) => mock.store.homeworks.get(entry.assignmentId)?.title === "Логарифмы к пятнице"));
    // A RED number can be assigned again.
    assert.deepEqual(mock.ctx.q.homeworkNumbers(first.issued[0]!.assignmentId).map((number) => number.number), ["010211", "010212", "010213", "010214"]);
    const homeworks = mock.store.homeworks.size;
    assert.deepEqual(await p.issueHomeworkPlan("hp_ready"), { issued: [], failed: [] });
    assert.equal(mock.store.homeworks.size, homeworks);

    // Fully issued draft.
    assert.deepEqual(await p.issueHomeworkPlan("hp_full"), { issued: [], failed: [] });
    // Полина's homework was cancelled, her part is a draft again: she gets it, Артём (who has his) is skipped.
    const again = await p.issueHomeworkPlan("hp_issued");
    assert.deepEqual([again.issued.map((entry) => entry.name), again.failed], [["Полина Морозова"], []]);
    assert.equal(mock.store.homeworks.size, homeworks + 1);
    // Cancelled once more: the stamp goes with the homework, and the draft is prepared again in the list.
    await mock.api.teacherStudents.cancelHomework(again.issued[0]!.assignmentId);
    const participant = mock.store.participants.get(pid("hp_issued", "polina"))!;
    assert.deepEqual([participant.issuedAssignmentId, participant.issuedAt], [null, null]);
    assert.equal((await p.listHomeworkPlans()).drafts.find((plan) => plan.id === "hp_issued")?.issuedCount, 1);
    // Ids that are not participants of the draft select nobody.
    assert.deepEqual(await p.issueHomeworkPlan("hp_conflict", ["lp_nope", pid("hp_ready", "ilya")]), { issued: [], failed: [] });
  });

  it("fails per participant for an empty set; a set from several topics and any student issue fine", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const empty = await p.issueHomeworkPlan("hp_errors");
    assert.deepEqual([empty.issued, empty.failed.map((entry) => [entry.name, entry.code])], [[], [["Артём Кузнецов", "emptySet"], ["Кирилл Зайцев", "emptySet"], ["Полина Морозова", "emptySet"]]]);

    // One homework may hold numbers of several topics; students are shared, so nobody is refused for a teacher link.
    await p.saveLessonItems("hp_ready", pid("hp_ready", "ilya"), [num("010212"), num("118"), num("124")]);
    const { issued, failed } = await p.issueHomeworkPlan("hp_ready");
    assert.deepEqual([issued.map((entry) => entry.name), failed], [["Илья Смирнов", "Мария Волкова"], []]);
    const ilya = mock.store.homeworks.get(issued[0]!.assignmentId)!;
    assert.deepEqual(mock.ctx.q.homeworkNumbers(ilya.id).map((number) => number.number), ["118", "124", "010212"]);
    // The draft's topic stays the main one while a number of the set belongs to it, even when other topics have more.
    assert.equal(ilya.topicId, "top_log");
  });

  it("does not generate for a participant that was issued while the generation was waiting", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const { planId } = await p.createHomeworkPlan(draftInput());
    const participant = mock.store.participants.by("lessonId", planId)[0]!;
    await p.saveLessonItems(planId, participant.id, [num("112")]);
    // «Выдать» refuses such a one (below), so he is stamped here.
    mock.store.participants.update(participant.id, { issuedAssignmentId: "hw_elsewhere", issuedAt: mock.ctx.nowIso() });
    mock.clock.advance(5000);
    const status = await p.getHomeworkPlanStatus(planId);
    assert.deepEqual([status.issued, status.participants[0]!.planGeneratedAt, status.participants[0]!.planError, status.participants[0]!.itemsCount], [1, null, null, 1]);
    assert.deepEqual(labelsOf(mock, participant.id), ["112"]);
  });

  it("«Выдать всем» passes over a pupil whose numbers are being picked anew and says so; done, failed or lost — he gets his set (101 R24)", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const ilya = pid("hp_ready", "ilya");
    const before = labelsOf(mock, ilya);
    await p.regenerateParticipant("hp_ready", ilya);
    const first = await p.issueHomeworkPlan("hp_ready");
    assert.deepEqual(first.issued.map((entry) => entry.name), ["Мария Волкова"]);
    assert.deepEqual(first.failed, [
      { participantId: ilya, studentId: "usr_ilya", name: "Илья Смирнов", code: "planRunning", message: "ИИ ещё подбирает номера — выдайте, когда закончит." },
    ]);
    assert.deepEqual(labelsOf(mock, ilya), before, "the old numbers lie there still");

    // A first pick that still runs says this too, not «Набор пуст».
    const { planId } = await p.createHomeworkPlan(draftInput());
    assert.deepEqual([...new Set((await p.issueHomeworkPlan(planId)).failed.map((entry) => entry.code))], ["planRunning"]);

    // The pick is done.
    mock.clock.advance(MINUTE_MS);
    assert.deepEqual((await p.issueHomeworkPlan("hp_ready")).issued.map((entry) => entry.name), ["Илья Смирнов"]);

    // Failed, or silent for more than a quarter of an hour: nobody is picking any more.
    for (const [planError, ago] of [["failed", 0], [null, 15 * MINUTE_MS + 1]] as const) {
      const other = await signedIn(ANNA);
      other.store.participants.update(ilya, { planGeneratedAt: null, planError, updatedAt: new Date(other.ctx.now() - ago).toISOString() });
      assert.equal((await other.api.planner.issueHomeworkPlan("hp_ready", [ilya])).issued.length, 1);
    }
  });

  it("refuses a draft without a deadline and one whose deadline has passed; a draft without a topic issues", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const passed = await rejects(p.issueHomeworkPlan("hp_past"), "deadlinePassed", 400);
    assert.equal(passed.message, ru.apiPlanner.homeworkPlanIssue.deadlinePassed);

    // The boundary: one millisecond before the deadline the issue works, at the deadline it does not.
    const deadline = Date.parse(mock.store.lessons.get("hp_ready")!.deadlineAt!);
    mock.clock.set(deadline - 1);
    assert.equal((await p.issueHomeworkPlan("hp_ready", [pid("hp_ready", "ilya")])).issued.length, 1);
    mock.clock.set(deadline);
    await rejects(p.issueHomeworkPlan("hp_ready"), "deadlinePassed", 400);
    assert.equal(mock.store.participants.get(pid("hp_ready", "maria"))?.issuedAssignmentId, null);

    mock.store.lessons.update("hp_conflict", { deadlineAt: null });
    const missing = await rejects(p.issueHomeworkPlan("hp_conflict"), "missingTopicOrDeadline", 400);
    assert.equal(missing.message, ru.apiPlanner.homeworkPlanIssue.missingTopicOrDeadline);
    // No main topic on the draft: the homework takes it from the numbers of the set.
    mock.store.lessons.update("hp_errors", { topicId: null });
    assert.deepEqual((await p.issueHomeworkPlan("hp_errors")).failed.map((entry) => entry.code), ["emptySet", "emptySet", "emptySet"]);

    await rejects(p.issueHomeworkPlan("les_live"), "draftNotFound", 404);
    await rejects(p.issueHomeworkPlan("nope"), "draftNotFound", 404);
    const igor = await signedIn(IGOR);
    assert.equal((await rejects(igor.api.planner.issueHomeworkPlan("hp_ready"), "draftNotFound", 404)).message, ru.apiCommon.draftNotFound);
    const dev = await signedIn(DEV);
    assert.equal((await dev.api.planner.issueHomeworkPlan("hp_ready")).issued.length, 2);
  });
});

describe("planner.deleteHomeworkPlan", () => {
  it("removes the draft with its sets; homework already issued stays with the students", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    const events = captureEvents(mock);
    assert.equal(await p.deleteHomeworkPlan("hp_issued"), undefined);
    assert.equal(mock.store.lessons.has("hp_issued"), false);
    assert.equal(mock.store.participants.by("lessonId", "hp_issued").length, 0);
    assert.equal(mock.store.lessonItems.filter((item) => item.id.startsWith("li_hp_issued_")).length, 0);
    assert.ok(mock.store.homeworks.has("hw_artem_issued"));
    assert.equal(mock.ctx.q.homeworkNumbers("hw_artem_issued").length, 2);
    assert.deepEqual(events, []);
    assert.equal((await p.listHomeworkPlans({ issued: 30 })).drafts.some((plan) => plan.id === "hp_issued"), false);
    await rejects(p.getHomeworkPlanBoard("hp_issued"), "draftNotFound", 404);
    await rejects(p.deleteHomeworkPlan("hp_issued"), "draftNotFound", 404);

    // Pending generations go with the draft.
    await p.deleteHomeworkPlan("hp_generating");
    assert.equal(planJobs(mock).some((job) => job.refId.startsWith("lp_hp_generating_")), false);
    assert.equal(mock.store.planScripts.all().some((script) => script.id.startsWith("lp_hp_generating_")), false);
    mock.clock.advance(MINUTE_MS);
    await p.listHomeworkPlans();
    assert.equal(mock.ctx.jobs.lastError(), null);
  });

  it("answers 404 for a lesson id, a foreign draft and a missing one", async () => {
    const mock = await signedIn(ANNA);
    const p = mock.api.planner;
    assert.equal((await rejects(p.deleteHomeworkPlan("les_manual"), "draftNotFound", 404)).message, ru.apiCommon.draftNotFound);
    await rejects(p.deleteHomeworkPlan("nope"), "draftNotFound", 404);
    assert.ok(mock.store.lessons.has("les_manual"));
    const igor = await signedIn(IGOR);
    await rejects(igor.api.planner.deleteHomeworkPlan("hp_ready"), "draftNotFound", 404);
    assert.ok(igor.store.lessons.has("hp_ready"));
    const dev = await signedIn(DEV);
    await dev.api.planner.deleteHomeworkPlan("hp_ready");
    assert.equal(dev.store.lessons.has("hp_ready"), false);
  });
});
