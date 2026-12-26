// When a student was active last — one definition for the platform (99 §5.1, `src/mock/rules/student-activity.ts`): the scenario of
// the site's `tests/progress-write.integration.ts` («автозакрытие урока и пропуск не считаются»), the moments of the seeded
// students, and every place that names the moment.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { IsoDateTime, ProgressSource } from "../src/api/types";
import { DAY_MS, HOUR_MS } from "../src/domain/moscow-time";
import { activityRows, activityTimesOf } from "../src/mock/rules/student-activity";
import { TEST_T0, createTestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const hoursAgo = (hours: number): IsoDateTime => new Date(T0 - hours * HOUR_MS).toISOString();

describe("what counts as activity", () => {
  it("a lesson that closes itself and an absence do not count, everything else does", async () => {
    const mock = createTestMock();
    const { store, ctx } = mock;
    const pupil = "usr_timur";
    // A clean pupil: only the rows of this scenario are his.
    for (const row of store.statuses.by("studentId", pupil)) store.statuses.delete(row.id);
    for (const row of store.participants.by("studentId", pupil)) store.participants.delete(row.id);
    const last = () => ctx.q.lastActivityAt(pupil);
    let events = 0;
    const event = (source: ProgressSource, createdAt: IsoDateTime) =>
      store.progressEvents.insert({
        id: `pse_test_${(events += 1)}`,
        createdAt,
        studentId: pupil,
        homeworkNumberId: "num_112",
        source,
        previousStatus: null,
        requestedStatus: null,
        status: null,
        decision: "no_status",
        actorId: null,
        actorName: null,
        actorRole: null,
        context: {},
      });
    const mark = (homeworkNumberId: string, statusChangedAt: IsoDateTime | null, updatedAt = hoursAgo(90)) =>
      store.statuses.insert({ id: `st_test_${homeworkNumberId}`, studentId: pupil, homeworkNumberId, status: "RED", note: null, deadlineAt: null, statusChangedAt, createdAt: updatedAt, updatedAt });
    const lesson = store.lessons.find((row) => row.kind === "LESSON" && !row.isOpen)!;
    store.lessons.update(lesson.id, { startsAt: hoursAgo(2) });
    const participant = store.participants.insert({ ...store.participants.by("lessonId", lesson.id)[0]!, id: "lp_test", studentId: pupil, attendance: "ABSENT" });

    event("lesson_end", hoursAgo(1));
    // The colour the lesson gave by closing is no work of the student, even when he has no other history.
    mark("num_112", hoursAgo(1));
    assert.equal(last(), null);
    // A mark of the time before the history: there are no events about the number.
    mark("num_113", null);
    assert.equal(last(), hoursAgo(90));
    // A check that did not change the colour is work all the same.
    event("homework_check", hoursAgo(50));
    assert.equal(last(), hoursAgo(50));
    store.homeworks.insert({ ...store.homeworks.all()[0]!, id: "hw_test", studentId: pupil });
    store.homeworkChecks.insert({ id: "chk_test", assignmentId: "hw_test", status: "FAILED", activeSlot: null, modelUsed: null, error: null, createdAt: hoursAgo(40), checkedAt: null });
    assert.equal(last(), hoursAgo(40));
    store.homeworkPhotos.insert({ id: "hwp_test", assignmentId: "hw_test", fileId: "file_test", createdAt: hoursAgo(30) });
    assert.equal(last(), hoursAgo(30));
    store.participants.update(participant.id, { attendance: "LATE" });
    assert.equal(last(), hoursAgo(2));
    // A row dated ahead of now is not a past activity.
    event("teacher", hoursAgo(-1));
    assert.equal(last(), hoursAgo(2));

    // The rows of a window (the statistics, the days with activity) say the same.
    assert.equal(Math.max(...activityRows(store, T0 - 80 * HOUR_MS, T0).filter((row) => row.studentId === pupil).map((row) => row.at)), T0 - 2 * HOUR_MS);
    assert.deepEqual(
      activityTimesOf(store, pupil, T0 - 45 * HOUR_MS, T0).sort((left, right) => left - right),
      [40, 30, 2].map((hours) => T0 - hours * HOUR_MS),
    );
  });
});

describe("the seeded students", () => {
  /** Moscow time of the last activity at the seed, `YYYY-MM-DD HH:mm`; null — never (99 §5.1). */
  const EXPECTED: Record<string, string | null> = {
    usr_artem: "2026-11-16 11:59",
    usr_vera: null,
    usr_dasha: "2026-11-15 19:05",
    usr_egor: "2026-10-29 18:00",
    usr_egor2: null,
    usr_zakhar: "2026-09-03 18:00",
    usr_ilya: "2026-11-16 11:00",
    // A lesson closed itself without him: the list said «сегодня», the overview «9 дней назад».
    usr_kirill: "2026-11-12 17:00",
    usr_orphan: "2026-11-16 11:20",
    usr_maria: "2026-11-16 10:00",
    usr_nikita: null,
    usr_polina: "2026-11-16 11:51",
    usr_sasha: "2026-11-16 10:30",
    usr_sofia: "2026-11-16 11:45",
    usr_timur: null,
  };
  const msk = (iso: IsoDateTime | null) => (iso ? new Date(Date.parse(iso) + 3 * HOUR_MS).toISOString().slice(0, 16).replace("T", " ") : null);

  it("the list, the filter, the overview, «Об ученике», the accounts and the statistics name one moment for every student", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    // The lazy closing of les_g_unfinalized: from here on nothing about the students changes.
    await mock.api.planner.listLessons();
    const api = mock.api.teacherStudents;
    const list = (await api.listStudents({ scope: "all", show: 300 })).students;
    assert.equal(list.length, 15);
    assert.deepEqual(Object.fromEntries(list.map((row) => [row.id, msk(row.lastActiveAt)])), EXPECTED);
    const byId = new Map(list.map((row) => [row.id, row.lastActiveAt] as const));

    const ids = async (activity: "active" | "inactive") => (await api.listStudents({ scope: "all", show: 300, activity })).students.map((row) => row.id).sort();
    const at = (id: string) => (byId.get(id) ? Date.parse(byId.get(id)!) : Number.NEGATIVE_INFINITY);
    const all = [...byId.keys()].sort();
    assert.deepEqual(await ids("active"), all.filter((id) => at(id) >= T0 - 7 * DAY_MS));
    assert.deepEqual(await ids("inactive"), all.filter((id) => at(id) < T0 - 14 * DAY_MS));

    for (const login of ["teacher@example.com", "teacher2@example.com"]) {
      await mock.signIn(login);
      const { pulse } = await api.getTeacherHome({ students: "all" });
      assert.equal(pulse.rows.length, pulse.total);
      for (const row of pulse.rows) assert.equal(row.lastActiveAt, byId.get(row.id), `${login} ${row.id}`);
    }
    for (const id of all) assert.equal((await api.getStudentOverview(id)).overview.discipline.lastActivityAt, byId.get(id), id);

    await mock.signIn("dev@example.com");
    const accounts = await mock.api.accounts.listAccounts({ scope: "all" });
    for (const row of accounts.rows) if ("lastActiveAt" in row) assert.equal(row.lastActiveAt, byId.get(row.id), row.id);
    // The statistics read a window; none of the seeded students was active before it.
    const met = new Set<string>();
    for (const { name } of list) {
      for (const row of (await mock.api.stats.listStatisticsStudents({ q: name })).rows) {
        met.add(row.id);
        assert.equal(row.lastActiveAt, byId.get(row.id), row.id);
      }
    }
    assert.deepEqual([...met].sort(), all);
  });
});
