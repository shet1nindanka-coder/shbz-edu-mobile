// Mock member `stats` — statistics, a page of the developer panel (06 §4.5 – §4.7 as changed by
// docs/spec/91-sync-developer.md C9 and §3.3 rule 9).
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { deriveScheduledLessonStatus } from "../src/domain/lesson-status";
import { DAY_MS } from "../src/domain/moscow-time";
import { TEACHER_STATS_RECENT_LESSONS, TEACHER_STATS_WEEKS } from "../src/mock/members/stats";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);

async function developer(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  return mock;
}

/** Leaders of a stored lesson: the primary teacher and the co-leaders. */
function leadersOf(mock: TestMock, lessonId: string): string[] {
  const lesson = mock.store.lessons.get(lessonId)!;
  return [...new Set([...(lesson.teacherId ? [lesson.teacherId] : []), ...mock.store.coTeachers.by("lessonId", lessonId).map((row) => row.teacherId)])];
}

describe("stats: access", () => {
  it("is developer-only (a teacher gets 403 developerRightsRequired)", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    for (const call of [
      () => mock.api.stats.getStatisticsTeachers(),
      () => mock.api.stats.getStatisticsPlatform(),
      () => mock.api.stats.getStatisticsProgress(),
    ]) {
      await assert.rejects(call(), (error: unknown) => error instanceof ApiError && error.code === "developerRightsRequired" && error.status === 403);
    }
  });
});

describe("stats.getStatisticsTeachers", () => {
  it("attributes lessons to every leader, «проведено» by schedule, and keeps the rest in «вне карточек»", async () => {
    const mock = await developer();
    const { store } = mock;
    const result = await mock.api.stats.getStatisticsTeachers();
    assert.deepEqual(result.teachers.map((entry) => entry.teacherId), ["usr_anna", "usr_igor", "usr_olga"]);
    assert.equal(result.weekStarts.length, TEACHER_STATS_WEEKS);

    const lessons = store.lessons.filter((lesson) => lesson.kind === "LESSON");
    for (const entry of result.teachers) {
      const led = lessons.filter((lesson) => leadersOf(mock, lesson.id).includes(entry.teacherId));
      assert.equal(entry.lessonsTotal, led.length, entry.teacherId);
      // The stored status does not decide: only the schedule.
      assert.equal(entry.lessonsFinished, led.filter((lesson) => deriveScheduledLessonStatus(lesson, T0) === "FINISHED").length, entry.teacherId);
      assert.equal(entry.lessonsOpen, led.filter((lesson) => lesson.isOpen).length, entry.teacherId);
      assert.equal(entry.lessonsByWeek.length, TEACHER_STATS_WEEKS);
      assert.ok(entry.recentLessons.length <= TEACHER_STATS_RECENT_LESSONS);
      assert.ok(entry.topTopics.length <= 5);
      // Students: distinct participants of his lessons. Homework: by the issuer. Favorites: his stars.
      const students = new Set(led.flatMap((lesson) => store.participants.by("lessonId", lesson.id).map((row) => row.studentId)));
      assert.equal(entry.studentsCount, students.size, entry.teacherId);
      assert.equal(entry.homeworkTotal, store.homeworks.by("issuedById", entry.teacherId).length);
      assert.equal(entry.favoritesCount, store.favorites.by("teacherId", entry.teacherId).length);
      const calls = store.parentCalls.by("teacherId", entry.teacherId);
      assert.deepEqual([entry.callsReached, entry.callsNoAnswer], [calls.filter((call) => call.outcome === "REACHED").length, calls.filter((call) => call.outcome !== "REACHED").length]);
    }
    // Igor co-leads lessons of Anna: they count for both.
    const coLed = store.coTeachers.by("teacherId", "usr_igor").map((row) => row.lessonId);
    assert.ok(coLed.length > 0);
    assert.ok(result.teachers[1]!.lessonsTotal > store.lessons.filter((lesson) => lesson.kind === "LESSON" && lesson.teacherId === "usr_igor").length);

    // Lessons without a TEACHER leader; homework without an issuer; calls without a teacher; students never in a lesson.
    const withoutLeader = lessons.filter((lesson) => !leadersOf(mock, lesson.id).some((id) => store.users.get(id)?.role === "TEACHER")).length;
    const isTeacher = (id: string) => store.users.get(id)?.role === "TEACHER";
    const taught = new Set(lessons.filter((lesson) => leadersOf(mock, lesson.id).some(isTeacher)).flatMap((lesson) => store.participants.by("lessonId", lesson.id).map((row) => row.studentId)));
    assert.deepEqual(result.unattributed, {
      students: store.users.by("role", "STUDENT").length - taught.size,
      homework: store.homeworks.filter((homework) => homework.issuedById === null).length,
      calls: store.parentCalls.filter((call) => call.teacherId === null).length,
      lessons: withoutLeader,
    });
    assert.ok(result.unattributed.lessons > 0);
  });

  it("lists recent lessons that already happened, newest first, with the derived status and no group", async () => {
    const mock = await developer();
    const anna = (await mock.api.stats.getStatisticsTeachers()).teachers[0]!;
    assert.ok(anna.recentLessons.length > 0);
    let previous = Number.POSITIVE_INFINITY;
    for (const lesson of anna.recentLessons) {
      assert.deepEqual(Object.keys(lesson).sort(), ["createdAt", "id", "participantsCount", "startsAt", "status", "title", "topicTitle"]);
      const at = Date.parse(lesson.startsAt ?? lesson.createdAt);
      assert.ok(at <= T0 && at <= previous);
      previous = at;
      assert.equal(lesson.status, deriveScheduledLessonStatus(mock.store.lessons.get(lesson.id)!, T0));
      assert.equal(lesson.participantsCount, mock.store.participants.by("lessonId", lesson.id).length);
    }
  });

  it("counts a deleted teacher's work as unattributed", async () => {
    const mock = await developer();
    const before = await mock.api.stats.getStatisticsTeachers();
    const issued = mock.store.homeworks.by("issuedById", "usr_igor").length;
    await mock.api.accounts.deleteTeacher("usr_igor");
    const after = await mock.api.stats.getStatisticsTeachers();
    assert.deepEqual(after.teachers.map((entry) => entry.teacherId), ["usr_anna", "usr_olga"]);
    assert.equal(after.unattributed.homework, before.unattributed.homework + issued);
    assert.ok(after.unattributed.calls > before.unattributed.calls);
  });
});

describe("stats.getStatisticsProgress", () => {
  it("adds the lessons of the last 30 days: held by schedule, attendance, results, submissions", async () => {
    const mock = await developer();
    const { lessons } = await mock.api.stats.getStatisticsProgress();
    const inWindow = mock.store.lessons.filter(
      (lesson) => lesson.kind === "LESSON" && lesson.startsAt !== null && Date.parse(lesson.startsAt) >= T0 - 30 * DAY_MS && Date.parse(lesson.startsAt) <= T0,
    );
    assert.equal(lessons.held, inWindow.filter((lesson) => deriveScheduledLessonStatus(lesson, T0) === "FINISHED").length);
    assert.ok(lessons.heldOpen <= lessons.held);
    const { attended, absent } = lessons.attendance;
    assert.equal(lessons.attendance.percent, attended + absent > 0 ? Math.round((attended / (attended + absent)) * 100) : null);
    assert.equal(lessons.items.total, lessons.items.solved + lessons.items.partial + lessons.items.notSolved + lessons.items.skipped);
    assert.equal(lessons.lessonSubmissions, mock.store.submissions.filter((row) => Date.parse(row.submittedAt) >= T0 - 30 * DAY_MS).length);
    assert.equal(lessons.homeworkChecks, mock.store.homeworkChecks.filter((row) => Date.parse(row.createdAt) >= T0 - 30 * DAY_MS).length);
  });
});

describe("stats.getStatisticsPlatform", () => {
  it("sums AI usage of 30 days by kind, unknown actions under «other», and counts the bank by level", async () => {
    const mock = await developer();
    mock.ctx.audit.write({ category: "AI", action: "homework_plan.edit", text: { key: "developer.caches_flushed" }, costRub: "3.0000" });
    mock.ctx.audit.write({ category: "AI", action: "student_portrait.generate", outcome: "failed", text: { key: "developer.caches_flushed" }, costRub: "1.5000" });
    mock.ctx.audit.write({ category: "AI", action: "something.new", text: { key: "developer.caches_flushed" }, costRub: "0.5000" });
    mock.store.numbers.insert({ ...mock.store.numbers.all()[0]!, id: "num_test_level", number: "123001" });

    const { aiUsage, bankLevels } = await mock.api.stats.getStatisticsPlatform();
    const kinds = aiUsage.entries.map((entry) => entry.kind);
    assert.ok(kinds.includes("homeworkEdits") && kinds.includes("portraits") && kinds.includes("other"));
    assert.equal(kinds.at(-1), "other");
    assert.deepEqual(aiUsage.entries.find((entry) => entry.kind === "portraits"), { kind: "portraits", runs: 1, failed: 1, costRub: 1.5 });
    assert.equal(aiUsage.totalRuns, aiUsage.entries.reduce((sum, entry) => sum + entry.runs, 0));
    // The fixture bank is mostly short codes; a six-digit code «123001» is level 3.
    assert.deepEqual(bankLevels.levels.find((entry) => entry.level === 3)?.count, 1);
    assert.equal(bankLevels.other + bankLevels.levels.reduce((sum, entry) => sum + entry.count, 0), mock.store.numbers.count());
  });
});
