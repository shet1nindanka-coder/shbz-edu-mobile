// `teacherStudents` member of the mock backend after the sync of 23.12.2026 (docs/spec/95-sync-teacher-students.md §2,
// §3.5 rules 5–9, 12, §7; 96 R14, R31, R37): solutions nobody checked in «Требует внимания», every homework in «ДЗ за 2
// месяца», creating a student once per press, passwords made from a name, the limits and the repeat of an issue, the
// teacher's personal share of the AI. Deleting a student: tests/mock-student-delete.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError, type AnyApiErrorCode } from "../src/api/errors";
import { AI_PERSONAL_SCOPES, AI_QUEUES, LIMITS } from "../src/api/types";
import { CHECK_SKIPPED } from "../src/domain/lesson-live";
import type { StudentAttention } from "../src/domain/teacher-attention";
import { DAY_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { getDictionary } from "../src/i18n/get-dictionary";
import { USER } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (ms: number) => new Date(ms).toISOString();
const ru = getDictionary("ru");

const ANNA = "teacher@example.com";
const OLGA = "teacher3@example.com";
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

async function signedIn(login = ANNA): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn(login);
  return mock;
}

type StudentRow = Extract<Awaited<ReturnType<TestMock["api"]["teacherStudents"]["getTeacherHome"]>>["attention"][number], { kind: "student" }>;

/** № 226 of Саша: accepted without an AI check at a lesson Анна led, without a mark. */
function uncheckedItem(mock: TestMock) {
  const participant = mock.ctx.q.participantOf("les_held_coled", USER.sasha)!;
  const [item, ...rest] = mock.ctx.q.items(participant.id).filter((row) => row.result === null);
  assert.ok(item);
  assert.equal(rest.length, 0);
  return item;
}

async function attentionOf(mock: TestMock, studentId: string): Promise<StudentRow | undefined> {
  const { attention } = await mock.api.teacherStudents.getTeacherHome();
  return attention.flatMap((item) => (item.kind === "student" && item.id === studentId ? [item] : []))[0];
}

describe("getTeacherHome — solutions nobody checked (§2.5)", () => {
  it("shows a student outside the focus with this one reason, and leads to the board of the lesson", async () => {
    const mock = await signedIn();
    assert.equal(mock.ctx.q.focusStudentIds(mock.store.users.get(USER.anna)!).has(USER.sasha), false);
    const row = await attentionOf(mock, USER.sasha);
    assert.deepEqual(
      row && { reason: row.reason, level: row.level, review: row.review, lesson: row.reviewLessonId, red: row.red, overdue: row.overdue, inProgress: row.inProgress },
      // Саша has red numbers and homework in work: neither is said about a student the teacher does not follow.
      { reason: "review", level: "warn", review: 1, lesson: "les_held_coled", red: 0, overdue: null, inProgress: 0 } satisfies Partial<StudentAttention> & { lesson: string },
    );
    // The co-leader of the lesson sees it too; a teacher who does not lead it does not.
    await mock.signIn("teacher2@example.com");
    assert.equal((await attentionOf(mock, USER.sasha))?.reviewLessonId, "les_held_coled");
    await mock.signIn(OLGA);
    assert.equal(await attentionOf(mock, USER.sasha), undefined);
  });

  it("leaves the pulse and the line about calls to the focus students", async () => {
    const mock = await signedIn();
    const { pulse, attention } = await mock.api.teacherStudents.getTeacherHome();
    assert.equal(pulse.rows.some((row) => row.id === USER.sasha), false);
    const calls = attention.find((item) => item.kind === "calls");
    assert.equal(calls?.kind === "calls" && calls.names.includes("Саша"), false);
  });

  it("drops it 14 days after the start of the lesson, or with the mark of the teacher", async () => {
    const mock = await signedIn();
    const startsAt = Date.parse(mock.store.lessons.get("les_held_coled")!.startsAt!);
    mock.clock.advance(startsAt + 14 * DAY_MS - T0);
    assert.ok(await attentionOf(mock, USER.sasha), "the last moment of the fortnight");
    mock.clock.advance(MINUTE_MS);
    assert.equal(await attentionOf(mock, USER.sasha), undefined);

    const marked = await signedIn();
    marked.store.lessonItems.update(uncheckedItem(marked).id, { result: "SOLVED" });
    assert.equal(await attentionOf(marked, USER.sasha), undefined);
  });

  it("a plain «не уверен» of a student outside the focus stays out of the queue", async () => {
    const mock = await signedIn();
    const submission = mock.ctx.q.latestSubmission(uncheckedItem(mock).id)!;
    assert.equal(submission.error, CHECK_SKIPPED);
    mock.store.submissions.update(submission.id, { error: null });
    assert.equal(await attentionOf(mock, USER.sasha), undefined);
    // An inscription for the AI on the photo makes it the teacher's again.
    mock.store.submissions.update(submission.id, { injectionSuspected: true });
    assert.equal((await attentionOf(mock, USER.sasha))?.review, 1);
  });

  it("reaches a teacher without favorites and without lessons this week (§7 item 1)", async () => {
    const mock = await signedIn(OLGA);
    const { store } = mock;
    // Ольга follows nobody; a lesson she held ten days ago has one solution nobody checked.
    for (const row of store.favorites.by("teacherId", USER.olga)) store.favorites.delete(row.id);
    for (const lesson of store.lessons.by("teacherId", USER.olga)) store.lessons.update(lesson.id, { teacherId: null });
    for (const row of store.coTeachers.by("teacherId", USER.olga)) store.coTeachers.delete(row.id);
    store.lessons.update("les_held_coled", { teacherId: USER.olga, startsAt: iso(T0 - 10 * DAY_MS), finishedAt: iso(T0 - 10 * DAY_MS + 45 * MINUTE_MS) });
    const home = await mock.api.teacherStudents.getTeacherHome();
    assert.deepEqual(home.pulse, { total: 0, rows: [] });
    assert.deepEqual(home.attention.map((item) => (item.kind === "student" ? [item.id, item.review] : item.kind)), [[USER.sasha, 1]]);

    store.lessons.update("les_held_coled", { startsAt: iso(T0 - 15 * DAY_MS) });
    assert.deepEqual((await mock.api.teacherStudents.getTeacherHome()).attention, []);
  });
});

describe("getStudentOverview (§2.6)", () => {
  it("counts every homework in «ДЗ за 2 месяца»; «Решает сейчас» shows the last three", async () => {
    const mock = await signedIn();
    const { overview } = await mock.api.teacherStudents.getStudentOverview(USER.ilya);
    assert.equal(overview.discipline.homework.total, 10);
    assert.equal(overview.current.homeworks.length, 3);
  });
});

describe("createStudent (§2.10)", () => {
  const input = { name: "Мария Смирнова", login: "smirnova.mariya", password: "Zebra-beku4725", loginAuto: true };

  it("the same press after a lost answer gets the first student: one account, one journal row, one slot", async () => {
    const mock = await signedIn();
    const api = mock.api.teacherStudents;
    const users = mock.store.users.size;
    const audits = mock.store.auditLogs.size;
    const hits = () => mock.api.controls.listLimiters().find((bucket) => bucket.scope === "create-student")?.hits ?? 0;

    const first = await api.createStudent(input);
    assert.equal(hits(), 1);
    mock.clock.advance(2 * MINUTE_MS);
    // `loginAuto` is not a part of what was typed.
    const second = await api.createStudent({ ...input, loginAuto: false });
    assert.deepEqual(second, first);
    assert.equal(mock.store.users.size, users + 1);
    assert.equal(mock.store.auditLogs.size, audits + 1);
    assert.equal(hits(), 1);

    // Two at the same time are one as well.
    const [left, right] = await Promise.all([api.createStudent({ ...input, name: "Пётр Белый", login: "petr" }), api.createStudent({ ...input, name: "Пётр Белый", login: "petr" })]);
    assert.equal(left.student.id, right.student.id);

    // Later it is a new wish: the login is taken, the next free one is given.
    mock.clock.advance(3 * MINUTE_MS);
    assert.equal((await api.createStudent(input)).student.email, "smirnova.mariya2");
  });

  it("remembers successes only, and nothing between two teachers", async () => {
    const mock = await signedIn();
    const api = mock.api.teacherStudents;
    await rejects(api.createStudent({ ...input, login: "ilya@example.com", loginAuto: false }), "exists", 409);
    mock.store.users.update(USER.ilya, { email: "ilya.smirnov" });
    assert.equal((await api.createStudent({ ...input, login: "ilya@example.com", loginAuto: false })).student.email, "ilya@example.com");
    await mock.signIn(OLGA);
    await rejects(api.createStudent({ ...input, login: "ilya@example.com", loginAuto: false }), "exists", 409);
  });

  it("refuses a password made from the name or the login, and a dictionary word with digits", async () => {
    const mock = await signedIn();
    const api = mock.api.teacherStudents;
    for (const password of ["Smirnova-472", "smirnova2010", "Мария2010", "qwerty12", "student1", "Parol2026"]) {
      const error = await rejects(api.createStudent({ ...input, password }), "invalidData", 400);
      assert.equal(error.message, ru.students.actions.createStudent.invalid, password);
    }
    // The one the form suggests passes.
    assert.ok(await api.createStudent({ ...input, password: "Smirnova-beku4725" }));
  });

  it("cuts invisible characters out of the name; a name of nothing else is empty", async () => {
    const mock = await signedIn();
    const { student } = await mock.api.teacherStudents.createStudent({ ...input, name: "  Мария\u200b   Смир\u00adнова " });
    assert.equal(student.name, "Мария Смирнова");
    await rejects(mock.api.teacherStudents.createStudent({ ...input, name: "\u200b\u2060" }), "invalidData", 400);
  });
});

describe("resetStudentPassword (§2.10 item 3)", () => {
  it("refuses a password made from the student's name or login once the student is known", async () => {
    const mock = await signedIn();
    const api = mock.api.teacherStudents;
    for (const password of ["Smirnov-472", "smirnov2010"]) {
      const error = await rejects(api.resetStudentPassword(USER.ilya, password), "invalidData", 400);
      assert.equal(error.message, ru.students.list.notices.passwordInvalid);
    }
    assert.equal(mock.store.users.get(USER.ilya)!.password, "student123");
    // About another student it says nothing.
    await api.resetStudentPassword(USER.maria, "Smirnov-472");
    assert.equal(mock.store.users.get(USER.maria)!.password, "Smirnov-472");
    // The refusal comes after the student was found: an unknown one is a 404, not a 400.
    await rejects(api.resetStudentPassword("usr_nobody", "Smirnov-472"), "studentNotFound", 404);
  });
});

describe("issueHomework (§2.8)", () => {
  const deadlineAt = iso(T0 + 3 * DAY_MS);
  const homeworksOf = (mock: TestMock, studentId: string) => mock.store.homeworks.by("studentId", studentId).length;
  const bellOf = (mock: TestMock, studentId: string) => mock.store.notifications.by("userId", studentId).length;

  it("refuses more than 100 numbers with the limit, and creates nothing", async () => {
    const mock = await signedIn();
    const [sample] = mock.store.numbers.all();
    const ids = Array.from({ length: 101 }, (_, index) => {
      const id = `num_extra_${index}`;
      mock.store.numbers.insert({ ...sample!, id, number: `9${String(index).padStart(3, "0")}`, displayOrder: 1000 + index, answerFileId: null });
      return id;
    });
    const before = homeworksOf(mock, USER.timur);
    const error = await rejects(mock.api.teacherStudents.issueHomework({ studentId: USER.timur, homeworkNumberIds: ids, deadlineAt }), "tooManyHomeworkNumbers", 400);
    assert.equal(error.params?.max, LIMITS.homeworkMaxNumbers);
    assert.ok(error.message.includes("100"));
    assert.equal(homeworksOf(mock, USER.timur), before);
    // Exactly 100 (a repeated id counts once).
    await mock.api.teacherStudents.issueHomework({ studentId: USER.timur, homeworkNumberIds: [...ids.slice(0, 100), ids[0]!], deadlineAt });
    assert.equal(homeworksOf(mock, USER.timur), before + 1);
  });

  it("the same homework within a minute is one homework, in any order of numbers, whoever presses", async () => {
    const mock = await signedIn();
    const issue = (ids: string[], at = deadlineAt) => mock.api.teacherStudents.issueHomework({ studentId: USER.timur, homeworkNumberIds: ids, deadlineAt: at });
    const before = homeworksOf(mock, USER.timur);
    const bell = bellOf(mock, USER.timur);
    const audits = mock.store.auditLogs.size;
    const first = await issue(["num_112", "num_113"]);
    mock.clock.advance(MINUTE_MS);
    const second = await issue(["num_113", "num_112"]);
    assert.equal(second.assignmentId, first.assignmentId);
    assert.equal(homeworksOf(mock, USER.timur), before + 1);
    assert.equal(bellOf(mock, USER.timur), bell + 1);
    assert.equal(mock.store.auditLogs.size, audits + 1);
    // Another deadline is another homework; so is the same one a minute later.
    assert.notEqual((await issue(["num_112", "num_113"], iso(T0 + 4 * DAY_MS))).assignmentId, first.assignmentId);
    mock.clock.advance(1000);
    assert.notEqual((await issue(["num_112", "num_113"])).assignmentId, first.assignmentId);
    assert.equal(homeworksOf(mock, USER.timur), before + 3);
  });

  it("refuses a deadline outside the years 2000 – 2100", async () => {
    const mock = await signedIn();
    for (const at of ["2101-02-01T10:00:00.000Z", "1999-02-01T10:00:00.000Z"]) {
      await rejects(mock.api.teacherStudents.issueHomework({ studentId: USER.timur, homeworkNumberIds: ["num_112"], deadlineAt: at }), "invalidData", 400);
    }
  });
});

describe("requestHomeworkAiEdit — the teacher's share of the AI (§3.5 rule 12, 96 R14)", () => {
  const shareOf = (mock: TestMock, userId: string) => mock.api.controls.listLimiters().find((bucket) => bucket.scope === AI_PERSONAL_SCOPES.plans && bucket.identifier === userId)?.hits ?? 0;
  /** A homework of Илья issued by Анна, whose checks are over. */
  const HOMEWORK = "hw_ilya_far";

  it("draws on the share of a teacher, not on that of a developer; a portrait has none", async () => {
    const mock = await signedIn();
    await mock.api.teacherStudents.requestHomeworkAiEdit(HOMEWORK, "убери 112");
    assert.equal(shareOf(mock, USER.anna), 1);
    await mock.api.teacherStudents.requestStudentPortrait(USER.ilya, true);
    assert.equal(shareOf(mock, USER.anna), 1);

    const developer = await signedIn(DEV);
    await developer.api.teacherStudents.requestHomeworkAiEdit(HOMEWORK, "убери 112");
    assert.equal(shareOf(developer, USER.dev), 0);
  });

  it("answers budgetExhausted when the share is over, without touching the school's budget; the homework stays as it was", async () => {
    const mock = await signedIn();
    mock.api.controls.exhaust(AI_PERSONAL_SCOPES.plans, USER.anna);
    const budget = () => mock.api.controls.listLimiters().find((bucket) => bucket.scope === "api:ai-plans:global")?.hits ?? 0;
    const before = budget();
    const error = await rejects(mock.api.teacherStudents.requestHomeworkAiEdit(HOMEWORK, "убери 112"), "budgetExhausted", 429);
    assert.equal(error.message, ru.planner.planErrors.budgetExhausted);
    assert.equal(budget(), before);
    assert.equal(mock.store.homeworks.get(HOMEWORK)!.aiEdit, null);
    // Игорь has his own.
    await mock.signIn("teacher2@example.com");
    mock.store.homeworks.update(HOMEWORK, { issuedById: USER.igor });
    assert.equal((await mock.api.teacherStudents.requestHomeworkAiEdit(HOMEWORK, "убери 112")).edit.status, "pending");
  });

  it("gives the share back when the school's budget refuses", async () => {
    const mock = await signedIn();
    mock.api.controls.exhaust("api:ai-plans:global", "global");
    await rejects(mock.api.teacherStudents.requestHomeworkAiEdit(HOMEWORK, "убери 112"), "budgetExhausted", 429);
    assert.equal(shareOf(mock, USER.anna), 0);
  });

  it("one teacher takes at most 90 of the 150 places of the queue", async () => {
    const mock = await signedIn();
    const queue = (actorId: string, count: number) => {
      for (let index = 0; index < count; index += 1) mock.ctx.jobs.schedule("planGeneration", `lp_${actorId}_${index}`, 60 * MINUTE_MS, { locale: "ru", actorId });
    };
    queue(USER.igor, AI_QUEUES.planQueueMaxPerTeacher);
    assert.equal((await mock.api.teacherStudents.requestHomeworkAiEdit(HOMEWORK, "убери 112")).edit.status, "pending");
    await mock.signIn("teacher2@example.com");
    mock.store.homeworks.update("hw_ilya_overdue", { issuedById: USER.igor });
    await rejects(mock.api.teacherStudents.requestHomeworkAiEdit("hw_ilya_overdue", "убери 118"), "queueFull", 503);
  });
});
