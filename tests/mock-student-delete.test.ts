// Deleting a student with the whole history (docs/spec/95-sync-teacher-students.md §2.11, §3.5 rules 10–11; 96 R30;
// `src/mock/rules/student-delete.ts`): the facts of the confirmation, what is erased, what stays held, who is told.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { RealtimeEvent } from "../src/api/types";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { USER } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (ms: number) => new Date(ms).toISOString();

const ANNA = "teacher@example.com";
const DEV = "dev@example.com";

/** Илья's five upcoming one-to-one lessons; Игорь leads one of them, Анна the rest. */
const UPCOMING = ["les_ilya_tomorrow", "les_budget", "les_manual", "les_igor_ilya", "les_ilya_auto"];
/** Started and past ones, with the mark Илья has there. */
const HELD = ["les_d1", "les_d2", "les_open_past"];

async function asDeveloper(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn(DEV);
  return mock;
}

async function listen(mock: TestMock): Promise<RealtimeEvent[]> {
  const events: RealtimeEvent[] = [];
  mock.api.shell.subscribeRealtime((event) => events.push(event));
  await settle();
  return events;
}

async function settle(turns = 20): Promise<void> {
  for (let index = 0; index < turns; index += 1) await Promise.resolve();
}

describe("getStudentCard — the facts of a deletion", () => {
  it("counts homeworks, photos, upcoming one-to-one and held lessons for a developer", async () => {
    const mock = await asDeveloper();
    const { deletion } = await mock.api.teacherStudents.getStudentCard(USER.ilya);
    assert.deepEqual(deletion, { homeworks: 10, photos: 27, upcomingLessons: 5, heldLessons: 3 });
    // A new account: nothing to lose, so the dialog has nothing to list.
    const empty = await mock.api.teacherStudents.getStudentCard(USER.egor2);
    assert.deepEqual(empty.deletion, { homeworks: 0, photos: 0, upcomingLessons: 0, heldLessons: 0 });
  });

  it("is null for a teacher: he does not delete students", async () => {
    const mock = createTestMock();
    await mock.signIn(ANNA);
    assert.equal((await mock.api.teacherStudents.getStudentCard(USER.ilya)).deletion, null);
  });

  it("follows the clock: a lesson that has begun is held, no longer upcoming", async () => {
    const mock = await asDeveloper();
    mock.clock.advance(Date.parse(mock.store.lessons.get("les_ilya_tomorrow")!.startsAt!) - T0);
    const { deletion } = await mock.api.teacherStudents.getStudentCard(USER.ilya);
    assert.equal(deletion?.upcomingLessons, 4);
    assert.equal(deletion?.heldLessons, 4);
  });
});

describe("deleteStudent", () => {
  it("deletes the upcoming one-to-one lessons, keeps the held ones with the mark and the open ones without him", async () => {
    const mock = await asDeveloper();
    const { store } = mock;
    const marks = HELD.map((id) => store.participants.by("lessonId", id).find((row) => row.studentId === USER.ilya)!.attendance);
    const before = HELD.map((id) => [...store.lessons.get(id)!.goneAttendance]);

    await mock.api.teacherStudents.deleteStudent(USER.ilya);

    for (const id of UPCOMING) assert.equal(store.lessons.has(id), false, id);
    for (const [index, id] of HELD.entries()) {
      // The hours of the teacher do not change: the mark went into the lesson.
      assert.deepEqual(store.lessons.get(id)?.goneAttendance, [...before[index]!, marks[index]], id);
      assert.equal(store.participants.by("lessonId", id).some((row) => row.studentId === USER.ilya), false, id);
    }
    // An open lesson and one he shared with others go on without him, and nothing is written into them.
    for (const id of ["les_open_few", "les_open_mine"]) assert.deepEqual(store.lessons.get(id)?.goneAttendance, [], id);
    // Homework drafts are not lessons: no attendance to keep.
    assert.ok(store.lessons.filter((lesson) => lesson.kind === "HOMEWORK").every((lesson) => lesson.goneAttendance.length === 0));

    // Nothing is left of the student himself.
    assert.equal(store.users.has(USER.ilya), false);
    assert.equal(store.homeworks.by("studentId", USER.ilya).length, 0);
    assert.equal(store.participants.by("studentId", USER.ilya).length, 0);
    assert.equal(store.files.by("uploadedById", USER.ilya).length, 0);
    assert.equal(store.parentCalls.by("studentId", USER.ilya).length, 0);
    assert.equal(store.statuses.by("studentId", USER.ilya).length, 0);
    assert.equal(store.progressEvents.by("studentId", USER.ilya).length, 0);
  });

  it("keeps an upcoming lesson that has another student, and one that has already begun", async () => {
    const mock = await asDeveloper();
    const { store } = mock;
    // «Завтра» becomes a lesson for two; «Бюджет» starts right now.
    const own = store.participants.by("lessonId", "les_ilya_tomorrow")[0]!;
    store.participants.insert({ ...own, id: "lp_second", studentId: USER.timur });
    store.lessons.update("les_budget", { startsAt: iso(T0) });

    await mock.api.teacherStudents.deleteStudent(USER.ilya);

    assert.equal(store.lessons.has("les_ilya_tomorrow"), true);
    assert.deepEqual(store.participants.by("lessonId", "les_ilya_tomorrow").map((row) => row.studentId), [USER.timur]);
    assert.deepEqual(store.lessons.get("les_ilya_tomorrow")?.goneAttendance, []);
    assert.deepEqual(store.lessons.get("les_budget")?.goneAttendance, ["UNKNOWN"]);
  });

  it("counts a lesson without a time as held only when it was finished", async () => {
    const mock = await asDeveloper();
    mock.store.lessons.update("les_manual", { startsAt: null, finishedAt: iso(T0 - MINUTE_MS) });
    mock.store.lessons.update("les_budget", { startsAt: null, finishedAt: null });
    const { deletion } = await mock.api.teacherStudents.getStudentCard(USER.ilya);
    assert.equal(deletion?.heldLessons, 4);
    assert.equal(deletion?.upcomingLessons, 3);
    await mock.api.teacherStudents.deleteStudent(USER.ilya);
    // Never planned and never held: it is neither, and it stays without him (as on the site).
    assert.equal(mock.store.lessons.has("les_budget"), true);
    assert.deepEqual(mock.store.lessons.get("les_budget")?.goneAttendance, []);
  });

  it("writes the journal with the login and the number of deleted lessons", async () => {
    const mock = await asDeveloper();
    await mock.api.teacherStudents.deleteStudent(USER.ilya);
    const row = mock.store.auditLogs.all().at(-1)!;
    assert.equal(row.action, "student.delete");
    assert.equal(row.summary, "Удалён ученик Илья Смирнов со всеми работами; предстоящих занятий удалено: 5");
    assert.deepEqual([row.meta?.studentLogin, row.meta?.lessonsDeleted], ["ilya@example.com", 5]);

    await mock.api.teacherStudents.deleteStudent(USER.egor2);
    const quiet = mock.store.auditLogs.all().at(-1)!;
    assert.equal(quiet.summary, "Удалён ученик Егор Лебедев со всеми работами");
    assert.deepEqual([quiet.meta?.studentLogin, quiet.meta?.lessonsDeleted], ["lebedev.egor2@example.com", 0]);
  });

  it("tells each leader of a deleted lesson once, then the schedule, then the lists of students", async () => {
    const mock = await asDeveloper();
    const events = await listen(mock);
    await mock.api.teacherStudents.deleteStudent(USER.ilya);
    await settle();
    assert.deepEqual(events.map((event) => event.kind), ["lesson-activity", "lesson-activity", "schedule-changed", "students-changed"]);
    const leaders = events.flatMap((event) => (event.kind === "lesson-activity" ? [event.teacherId] : []));
    assert.deepEqual([...leaders].sort(), [USER.anna, USER.igor].sort());

    events.length = 0;
    await mock.api.teacherStudents.deleteStudent(USER.egor2);
    await settle();
    // No lesson went with him: the schedule did not change.
    assert.deepEqual(events.map((event) => event.kind), ["students-changed"]);
  });

  it("closes the whiteboard and the call of a deleted lesson and ends his place in a call", async () => {
    const mock = await asDeveloper();
    const forgotten: string[] = [];
    const closed: string[] = [];
    const removed: string[] = [];
    const { board, lessonCalls } = mock.ctx;
    const forget = board.forget.bind(board);
    board.forget = (lessonId, change) => {
      assert.equal(change, "cancelled");
      forgotten.push(lessonId);
      forget(lessonId, change);
    };
    lessonCalls.close = (lessonId) => void closed.push(lessonId);
    lessonCalls.removeUser = (userId) => void removed.push(userId);
    await mock.api.teacherStudents.deleteStudent(USER.ilya);
    // With the drafts of his homework he was alone in: they go the same way (100 O14).
    const gone = [...UPCOMING, "hp_past", "hp_solo"].sort();
    assert.deepEqual([...forgotten].sort(), gone);
    assert.deepEqual([...closed].sort(), gone);
    assert.deepEqual(removed, [USER.ilya]);
  });
});
