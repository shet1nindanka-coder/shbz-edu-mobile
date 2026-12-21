// Mock member `stats` — the platform statistics page of the developer panel (93-sync-developer C1, §3.3.1, §6;
// 94 R23: one method, `getPlatformStatistics`). The rules are the ported `src/domain/platform-statistics.ts`
// (tests/domain-platform-statistics.test.ts); these cases check the reads over the fixtures (§3.4).
// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { PlatformStatisticsQuery, PlatformStatisticsResponse, StatsPeriod, TeacherSort } from "../src/api/types";
import { DAY_MS } from "../src/domain/moscow-time";
import { isIdleTeacher } from "../src/domain/platform-statistics";
import { createTestMock, type TestMock } from "../src/mock/testing";

async function asDeveloper(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  return mock;
}

async function read(mock: TestMock, query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse> {
  return mock.api.stats.getPlatformStatistics(query);
}

describe("stats: access", () => {
  it("is developer-only (a teacher and a student get 403 developerRightsRequired)", async () => {
    for (const login of ["teacher@example.com", "ilya@example.com"]) {
      const mock = createTestMock();
      await mock.signIn(login);
      await assert.rejects(
        mock.api.stats.getPlatformStatistics(),
        (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === "developerRightsRequired",
      );
    }
  });

  it("has exactly one method", () => {
    const mock = createTestMock();
    assert.deepEqual(Object.keys(mock.api.stats), ["getPlatformStatistics"]);
  });
});

describe("stats.getPlatformStatistics: period and sort", () => {
  it("defaults to the week sorted by lessons; unknown values fall back", async () => {
    const mock = await asDeveloper();
    const plain = await read(mock);
    assert.equal(plain.period, "week");
    assert.equal(plain.sort, "lessons");
    const bogus = await read(mock, { period: "7d" as StatsPeriod, sort: "bogus" as TeacherSort });
    assert.equal(bogus.period, "week");
    assert.equal(bogus.sort, "lessons");
  });

  it("week: from the Moscow Monday to now, compared with the same stretch a week ago", async () => {
    const mock = await asDeveloper();
    const { ranges } = await read(mock, { period: "week" });
    const now = mock.ctx.now();
    // TEST_T0 is Monday 16 November 2026, 12:00 Moscow.
    assert.equal(ranges.current.from, "2026-11-15T21:00:00.000Z");
    assert.equal(Date.parse(ranges.current.to), now);
    assert.equal(Date.parse(ranges.previous.from), Date.parse(ranges.current.from) - 7 * DAY_MS);
    assert.equal(Date.parse(ranges.previous.to), now - 7 * DAY_MS);
  });

  it("30 days: two adjacent 30-day windows", async () => {
    const mock = await asDeveloper();
    const { ranges } = await read(mock, { period: "30d" });
    assert.equal(Date.parse(ranges.current.to) - Date.parse(ranges.current.from), 30 * DAY_MS);
    assert.equal(ranges.previous.to, ranges.current.from);
    assert.equal(Date.parse(ranges.previous.to) - Date.parse(ranges.previous.from), 30 * DAY_MS);
  });
});

describe("stats.getPlatformStatistics: pulse", () => {
  it("both periods are non-empty and do not contradict each other", async () => {
    const mock = await asDeveloper();
    for (const period of ["week", "30d"] as const) {
      const { pulse } = await read(mock, { period });
      assert.ok(pulse.students > 0, period);
      assert.ok(pulse.active.current > 0 && pulse.active.current <= pulse.students, period);
      assert.ok(pulse.active30 <= pulse.students, period);
      assert.ok(pulse.homeworkSent.current > 0, period);
      assert.ok(pulse.homeworkChecked.current > 0, period);
      assert.ok(pulse.homeworkIssued.current > 0, period);
      assert.ok(pulse.lessonsHeld.current > 0, period);
      assert.ok(pulse.lessonsHeldOpen <= pulse.lessonsHeld.current, period);
      for (const trend of [pulse.active, pulse.homeworkSent, pulse.homeworkChecked, pulse.homeworkIssued, pulse.lessonsHeld]) {
        assert.equal(trend.delta, trend.current - trend.previous, period);
        assert.equal(trend.direction, trend.delta > 0 ? "up" : trend.delta < 0 ? "down" : "same", period);
      }
    }
    // The week compares with last week's stretch: the leaderless lesson held a week ago is there.
    const week = await read(mock, { period: "week" });
    assert.ok(week.pulse.lessonsHeld.previous >= 1);
    // «За 30 дней» under the week is the 30-day figure.
    const month = await read(mock, { period: "30d" });
    assert.equal(week.pulse.active30, month.pulse.active.current);
  });

  it("week lessons: four held this morning (one open), the empty open lesson is not held, one is live", async () => {
    const mock = await asDeveloper();
    const { pulse, teachers } = await read(mock, { period: "week" });
    assert.equal(pulse.lessonsHeld.current, 4);
    assert.equal(pulse.lessonsHeldOpen, 1);
    assert.equal(pulse.lessonsLive, 1);
    assert.deepEqual(
      pulse.liveLessons.map((lesson) => lesson.id),
      ["les_live"],
    );
    // A rendered title only (94 R1): no `autoTitle` / `subject` on the wire.
    assert.deepEqual(Object.keys(pulse.liveLessons[0]).sort(), ["id", "startsAt", "title"]);
    assert.ok(pulse.liveLessons[0].title.length > 0);
    // The co-led lesson counts for both leaders: the teachers' sum exceeds «Проведено занятий».
    const byId = new Map(teachers.rows.map((row) => [row.id, row]));
    assert.equal(byId.get("usr_anna")?.lessonsHeld, 3);
    assert.equal(byId.get("usr_igor")?.lessonsHeld, 2);
    assert.ok(teachers.liveLeaderIds.includes("usr_anna"));
  });

  it("the live lesson's title is rendered in the request language", async () => {
    const mock = await asDeveloper();
    const ru = (await read(mock)).pulse.liveLessons[0];
    mock.setLocale("en");
    const en = (await read(mock)).pulse.liveLessons[0];
    assert.equal(en.id, ru.id);
    assert.equal(en.title, mock.ctx.titles.lesson(mock.store.lessons.get("les_live")!));
  });

  it("counts a newly sent photo and a newly issued homework in the current period", async () => {
    const mock = await asDeveloper();
    const before = await read(mock, { period: "week" });
    const now = mock.ctx.nowIso();
    const assignment = mock.store.homeworks.all().find((row) => mock.store.homeworkPhotos.by("assignmentId", row.id).length === 0 && mock.store.homeworkChecks.by("assignmentId", row.id).length === 0)!;
    mock.store.homeworkPhotos.insert({ id: "hwp_probe", assignmentId: assignment.id, fileId: "file_probe", createdAt: now });
    mock.store.homeworks.insert({ ...assignment, id: "hw_probe", createdAt: now, updatedAt: now });
    mock.clock.advance(1000);
    const after = await read(mock, { period: "week" });
    assert.equal(after.pulse.homeworkSent.current, before.pulse.homeworkSent.current + 1);
    assert.equal(after.pulse.homeworkIssued.current, before.pulse.homeworkIssued.current + 1);
  });
});

describe("stats.getPlatformStatistics: teachers", () => {
  it("are the TEACHER accounts only (the developer is not a row), sorted by the requested figure", async () => {
    const mock = await asDeveloper();
    const teacherIds = mock.store.users.by("role", "TEACHER").map((user) => user.id).sort();
    for (const sort of ["lessons", "homework", "checked", "calls", "students", "active"] as const) {
      const { teachers } = await read(mock, { period: "30d", sort });
      assert.deepEqual(teachers.rows.map((row) => row.id).sort(), teacherIds, sort);
      const value = (row: (typeof teachers.rows)[number]) =>
        sort === "lessons" ? row.lessonsHeld
        : sort === "homework" ? row.homeworkIssued
        : sort === "checked" ? row.homeworkChecked
        : sort === "calls" ? row.calls
        : sort === "students" ? row.students
        : row.lastActiveAt ? Date.parse(row.lastActiveAt) : Number.NEGATIVE_INFINITY;
      for (let index = 1; index < teachers.rows.length; index += 1) {
        assert.ok(value(teachers.rows[index - 1]) >= value(teachers.rows[index]), sort);
      }
    }
  });

  it("the second teacher with nothing in the period is idle; calls and checks are the teacher's own", async () => {
    const mock = await asDeveloper();
    const { teachers } = await read(mock, { period: "week" });
    const byId = new Map(teachers.rows.map((row) => [row.id, row]));
    const olga = byId.get("usr_olga")!;
    assert.ok(isIdleTeacher({ ...olga, lastActiveAt: null }));
    assert.equal(olga.lastActiveAt, null);
    assert.ok(byId.get("usr_anna")!.calls >= 1);
    // Игорь marked the solved homework himself this week (checked without photos).
    assert.ok(byId.get("usr_igor")!.homeworkChecked >= 1);
    assert.ok(byId.get("usr_anna")!.students > 0);
  });

  it("lessons held without a teacher-leader are counted apart (30 days)", async () => {
    const mock = await asDeveloper();
    const month = await read(mock, { period: "30d" });
    assert.ok(month.teachers.lessonsWithoutTeacher >= 1);
    const week = await read(mock, { period: "week" });
    assert.equal(week.teachers.lessonsWithoutTeacher, 0);
  });
});

describe("stats.getPlatformStatistics: students at risk", () => {
  it("the overdue student first; each reason kind present; gone counted, not listed; newcomers apart", async () => {
    const mock = await asDeveloper();
    const { risk } = await read(mock);
    assert.equal(risk.rows[0].id, "usr_kirill");
    assert.deepEqual(risk.rows[0].reasons.map((reason) => reason.kind), ["overdue"]);
    assert.equal(risk.rows[0].level, "danger");
    const reasonOf = (id: string) => risk.rows.find((row) => row.id === id)?.reasons[0]?.kind;
    assert.equal(reasonOf("usr_sasha"), "notSolved");
    assert.equal(reasonOf("usr_egor"), "inactive");
    assert.equal(reasonOf("usr_nikita"), "neverStarted");
    assert.ok(!risk.rows.some((row) => row.id === "usr_zakhar"));
    assert.ok(risk.gone >= 1);
    assert.ok(risk.newcomers.some((row) => row.id === "usr_vera"));
    assert.ok(!risk.rows.some((row) => row.id === "usr_vera"));
    assert.equal(risk.total, risk.rows.length);
    assert.equal(risk.newcomersTotal, risk.newcomers.length);
    // Most urgent first.
    for (let index = 1; index < risk.rows.length; index += 1) assert.ok(risk.rows[index - 1].urgency >= risk.rows[index].urgency);
  });

  it("dates go out as ISO instants", async () => {
    const mock = await asDeveloper();
    const { risk } = await read(mock);
    const overdue = risk.rows[0].reasons[0];
    assert.equal(overdue.kind, "overdue");
    if (overdue.kind === "overdue") assert.ok(Number.isFinite(Date.parse(overdue.oldestDeadline)));
    for (const newcomer of risk.newcomers) assert.match(newcomer.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("stats.getPlatformStatistics: footer", () => {
  it("AI runs exclude the `ai.*` rows (refusals, failed selections); their cost is not summed either", async () => {
    const mock = await asDeveloper();
    const before = (await read(mock, { period: "30d" })).footer.ai;
    assert.ok(before.totalRuns > 0);
    const dev = mock.store.users.get("usr_dev") ?? mock.store.users.by("role", "DEVELOPER")[0];
    mock.ctx.audit.write({ category: "AI", action: "ai.refused", actor: dev, summary: "probe", costRub: "5.00" });
    mock.ctx.audit.write({ category: "AI", action: "ai.plan_failed", outcome: "failed", actor: dev, summary: "probe" });
    mock.clock.advance(1000);
    const refusals = (await read(mock, { period: "30d" })).footer.ai;
    assert.equal(refusals.totalRuns, before.totalRuns);
    assert.equal(refusals.totalCostRub, before.totalCostRub);
    mock.ctx.audit.write({ category: "AI", action: "solution.check", outcome: "failed", actor: dev, summary: "probe", costRub: "1.50" });
    mock.clock.advance(1000);
    const run = (await read(mock, { period: "30d" })).footer.ai;
    assert.equal(run.totalRuns, before.totalRuns + 1);
    assert.ok(Math.abs(run.totalCostRub - (before.totalCostRub + 1.5)) < 1e-9);
    const checks = run.entries.find((entry) => entry.kind === "homeworkChecks");
    const checksBefore = before.entries.find((entry) => entry.kind === "homeworkChecks");
    assert.equal(checks?.failed, (checksBefore?.failed ?? 0) + 1);
  });

  it("the bank counts numbers with a non-blank condition and answer", async () => {
    const mock = await asDeveloper();
    const { bank } = (await read(mock)).footer;
    const numbers = mock.store.numbers.all();
    assert.equal(bank.total, numbers.length);
    assert.ok(bank.withCondition > 0 && bank.withCondition < bank.total);
    assert.ok(bank.withAnswer > 0 && bank.withAnswer <= bank.total);
  });
});
