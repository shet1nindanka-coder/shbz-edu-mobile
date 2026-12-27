// Mock member `stats` — the developer's statistics, third version (95-sync-developer C1 – C4, §3.3.1, §6). The rules are the
// ported `src/domain/{stats-period,teacher-hours,topic-progress,platform-statistics}.ts` with tests of their own; these cases
// check the reads over the fixtures of revision 8 (§3.4) and the shape of the three answers. The Excel file —
// tests/mock-stats-export.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "@/api/errors";
import { TEACHER_SORTS, type PlatformStatisticsQuery, type StatsPreset, type TeacherSort } from "@/api/types";
import { DAY_MS } from "@/domain/moscow-time";
import { createTestMock, type TestMock } from "@/mock/testing";

async function asDeveloper(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  return mock;
}

const read = (mock: TestMock, query?: PlatformStatisticsQuery) => mock.api.stats.getPlatformStatistics(query);

describe("stats: access", () => {
  it("is developer-only: a teacher and a student get 403 from every method", async () => {
    for (const login of ["teacher@example.com", "ilya@example.com"]) {
      const mock = createTestMock();
      await mock.signIn(login);
      const { stats } = mock.api;
      for (const call of [() => stats.getPlatformStatistics(), () => stats.listStatisticsStudents(), () => stats.exportTeacherHours()]) {
        await assert.rejects(call(), (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === "developerRightsRequired");
      }
    }
  });

  it("has exactly three methods", () => {
    assert.deepEqual(Object.keys(createTestMock().api.stats).sort(), ["exportTeacherHours", "getPlatformStatistics", "listStatisticsStudents"]);
  });
});

describe("stats.getPlatformStatistics: period and sort", () => {
  it("defaults to this month by homework; what the old pages had falls back", async () => {
    const mock = await asDeveloper();
    const plain = await read(mock);
    assert.deepEqual(plain.selection, { preset: "month" });
    assert.equal(plain.sort, "homework");
    const legacy = await read(mock, { period: "30d" as StatsPreset, sort: "lessons" as TeacherSort });
    assert.deepEqual(legacy.selection, { preset: "month" });
    assert.equal(legacy.sort, "homework");
    assert.deepEqual(legacy.ranges, plain.ranges);
  });

  it("a running month is compared with the same stretch of the month before", async () => {
    const mock = await asDeveloper();
    const { ranges, now } = await read(mock);
    // TEST_T0 is Monday 16 November 2026, 12:00 Moscow.
    assert.deepEqual(ranges.current, { from: "2026-10-31T21:00:00.000Z", to: "2026-11-16T09:00:00.000Z" });
    assert.deepEqual(ranges.previous, { from: "2026-09-30T21:00:00.000Z", to: "2026-10-16T09:00:00.000Z" });
    assert.equal(ranges.running, true);
    assert.equal(now, "2026-11-16T09:00:00.000Z");
  });

  it("a closed period does not end at «now»", async () => {
    const mock = await asDeveloper();
    const { ranges, now } = await read(mock, { period: "prev-week" });
    assert.deepEqual(ranges.current, { from: "2026-11-08T21:00:00.000Z", to: "2026-11-15T21:00:00.000Z" });
    assert.equal(ranges.running, false);
    assert.notEqual(ranges.current.to, now);
  });

  it("own dates are clamped: swapped ends, the future, more than a year", async () => {
    const mock = await asDeveloper();
    assert.deepEqual((await read(mock, { period: "custom", from: "2026-11-10", to: "2026-11-02" })).selection, { preset: "custom", from: "2026-11-02", to: "2026-11-10" });
    assert.deepEqual((await read(mock, { period: "custom", from: "2026-11-10", to: "2026-12-24" })).selection, { preset: "custom", from: "2026-11-10", to: "2026-11-16" });
    const long = (await read(mock, { period: "custom", from: "2020-01-01", to: "2026-11-16" })).selection;
    assert.ok(long.preset === "custom" && long.from === "2025-11-16");
  });
});

describe("stats.getPlatformStatistics: «Часы занятий»", () => {
  it("the seed of this month: rows, the idle teacher, the developer's own row, no leader, not credited, live", async () => {
    const mock = await asDeveloper();
    const { hours } = await read(mock);
    assert.deepEqual(
      hours.rows.map((row) => [row.id, row.isDeveloper, row.group.minutes, row.individual.minutes, row.total.minutes, row.total.lessons]),
      [
        ["usr_anna", false, 360, 255, 615, 11],
        ["usr_igor", false, 0, 105, 105, 2],
        ["usr_dev", true, 0, 60, 60, 1],
      ],
    );
    assert.deepEqual(hours.idleTeachers.map((teacher) => teacher.id), ["usr_olga", "usr_svetlana"]);
    // A lesson nobody leads is in the platform total, once.
    assert.deepEqual(hours.withoutLeader, { minutes: 60, lessons: 1 });
    assert.deepEqual(hours.total.all, { minutes: 795, lessons: 14 });
    assert.deepEqual(hours.notCredited, { absent: { minutes: 60, lessons: 1 }, unmarked: { minutes: 45, lessons: 1 }, empty: { minutes: 60, lessons: 1 } });
    assert.equal(hours.live, 2);
  });

  it("the previous period is not empty, so a trend has something to say", async () => {
    const mock = await asDeveloper();
    const { hours } = await read(mock);
    assert.deepEqual(hours.previous.group, { minutes: 90, lessons: 1 });
    assert.deepEqual(hours.previous.individual, { minutes: 120, lessons: 2 });
    assert.deepEqual(hours.previous.all, { minutes: 210, lessons: 3 });
  });

  it("a co-led lesson is in both rows in full and once in the total", async () => {
    const mock = await asDeveloper();
    const { hours } = await read(mock, { period: "week" });
    const byId = new Map(hours.rows.map((row) => [row.id, row.total]));
    // This week: Анна 3 lessons, Игорь 2, one of them led together (45 min).
    assert.deepEqual([byId.get("usr_anna")?.lessons, byId.get("usr_igor")?.lessons, hours.total.all.lessons], [3, 2, 4]);
    const rowsSum = hours.rows.reduce((sum, row) => sum + row.total.minutes, 0);
    assert.equal(rowsSum - hours.total.all.minutes + hours.withoutLeader.minutes, 45);
  });

  it("a lesson credited after its end: nothing changes until then, then its minutes are added once", async () => {
    const mock = await asDeveloper();
    const before = (await read(mock)).hours;
    // The running lesson that ends first.
    const endOf = (lesson: { startsAt: string | null; durationMinutes: number }) => Date.parse(lesson.startsAt!) + lesson.durationMinutes * 60_000;
    const [first] = ["les_live", "les_live_igor"].map((id) => mock.store.lessons.get(id)!).sort((left, right) => endOf(left) - endOf(right));
    mock.clock.advance(endOf(first) - mock.ctx.now() - 60_000);
    assert.equal((await read(mock)).hours.total.all.minutes, before.total.all.minutes);
    mock.clock.advance(2 * 60_000);
    const after = (await read(mock)).hours;
    assert.equal(after.total.all.minutes, before.total.all.minutes + first.durationMinutes);
    assert.ok(after.live < before.live);
  });

  it("deleting a student leaves every figure of the hours as it was", async () => {
    const mock = await asDeveloper();
    const before = (await read(mock)).hours;
    await mock.api.teacherStudents.deleteStudent("usr_sofia");
    const after = (await read(mock)).hours;
    // Софья was in two lessons running or ahead; the past ones keep their marks (`Lesson.goneAttendance`).
    assert.deepEqual({ ...after, live: 0 }, { ...before, live: 0 });
  });
});

describe("stats.getPlatformStatistics: «Прогресс учеников»", () => {
  it("three figures with their trends", async () => {
    const mock = await asDeveloper();
    const { progress } = await read(mock);
    assert.equal(progress.studentsTotal, mock.store.users.by("role", "STUDENT").length);
    assert.ok(progress.active.current > progress.active.previous && progress.active.previous > 0);
    assert.ok(progress.active.current <= progress.studentsTotal);
    assert.ok(progress.startedTopic.current > 0);
    // Артём 1 → 2 and Полина 2 → 3 this month, Саша 1 → 2 a month before: a rise needs a level solved before the period.
    assert.deepEqual(progress.leveledUp, { current: 2, previous: 1, delta: 1, direction: "up" });
  });

  it("topics somebody worked on, in the bank's order; three students are stuck on the quadratics", async () => {
    const mock = await asDeveloper();
    const { topics } = (await read(mock)).progress;
    assert.deepEqual(topics.map((topic) => topic.order), topics.map((topic) => topic.order).sort((left, right) => left - right));
    for (const topic of topics) {
      assert.ok(topic.worked > 0, topic.title);
      assert.ok(Math.max(topic.current, topic.mastered, topic.stuck) <= topic.worked, topic.title);
    }
    assert.equal(topics.find((topic) => topic.topicId === "top_quadratic")?.stuck, 3);
    const levels = topics.find((topic) => topic.topicId === "top_exp")!;
    assert.deepEqual([levels.worked, levels.mastered, levels.stuck], [3, 1, 0]);
    // Every student is on one topic at most.
    const now = topics.reduce((sum, topic) => sum + topic.current, 0);
    assert.ok(now <= (await read(mock)).progress.studentsTotal);
  });

  it("«Требуют внимания»: homework first, then «не решено», then those who are gone; no newcomers; ≤ 8", async () => {
    const mock = await asDeveloper();
    const { attention } = (await read(mock)).progress;
    assert.deepEqual(
      attention.rows.map((row) => [row.id, row.attention[0]?.kind]),
      [
        ["usr_kirill", "overdue"],
        ["usr_ilya", "overdue"],
        // Лев sent it after the deadline. Артём, who was in time, is not here: it waits for the teacher (100 R22).
        ["usr_orphan", "overdue"],
        ["usr_sasha", "notSolved"],
        ["usr_nikita", "neverStarted"],
        ["usr_egor", "inactive"],
      ],
    );
    assert.equal(attention.total, attention.rows.length);
    assert.ok(attention.rows.length <= 8);
    // Захар was here more than 60 days ago: gone, not a reason to act. Вера came two days ago.
    for (const id of ["usr_zakhar", "usr_vera"]) assert.ok(!attention.rows.some((row) => row.id === id), id);
  });

  it("the preview stops at eight, the total does not", async () => {
    const mock = await asDeveloper();
    const template = mock.store.users.get("usr_nikita")!;
    for (let index = 0; index < 6; index += 1) {
      mock.store.users.insert({ ...template, id: `usr_probe_${index}`, email: `probe${index}@example.com`, name: `Проба ${index}` });
    }
    const { attention } = (await read(mock)).progress;
    assert.equal(attention.rows.length, 8);
    assert.equal(attention.total, 12);
  });
});

describe("stats.getPlatformStatistics: «Работа учителей»", () => {
  it("the TEACHER accounts only, sorted by the requested figure", async () => {
    const mock = await asDeveloper();
    const teacherIds = mock.store.users.by("role", "TEACHER").map((user) => user.id).sort();
    for (const sort of TEACHER_SORTS) {
      const { work } = await read(mock, { sort });
      assert.deepEqual(work.rows.map((row) => row.id).sort(), teacherIds, sort);
      const value = (row: (typeof work.rows)[number]) =>
        sort === "homework" ? row.homeworkIssued
        : sort === "checked" ? row.homeworkChecked
        : sort === "calls" ? row.calls
        : sort === "students" ? row.students
        : row.lastActiveAt ? Date.parse(row.lastActiveAt) : Number.NEGATIVE_INFINITY;
      for (let index = 1; index < work.rows.length; index += 1) assert.ok(value(work.rows[index - 1]) >= value(work.rows[index]), sort);
    }
  });

  it("counts what was done inside the period, not up to now", async () => {
    const mock = await asDeveloper();
    const teacher = (rows: { id: string; homeworkIssued: number }[]) => rows.find((row) => row.id === "usr_anna")!;
    const before = teacher((await read(mock, { period: "prev-week" })).work.rows);
    const assignment = mock.store.homeworks.all().find((row) => row.issuedById === "usr_anna")!;
    const now = mock.ctx.nowIso();
    mock.store.homeworks.insert({ ...assignment, id: "hw_probe", createdAt: now, updatedAt: now });
    mock.clock.advance(1000);
    assert.equal(teacher((await read(mock, { period: "prev-week" })).work.rows).homeworkIssued, before.homeworkIssued);
    const week = teacher((await read(mock, { period: "week" })).work.rows);
    assert.ok(week.homeworkIssued >= 1);
  });

  it("a teacher without a single action is there with zeros", async () => {
    const mock = await asDeveloper();
    const olga = (await read(mock)).work.rows.find((row) => row.id === "usr_olga")!;
    assert.deepEqual([olga.homeworkIssued, olga.homeworkChecked, olga.calls, olga.lastActiveAt], [0, 0, 0, null]);
  });
});

describe("stats.getPlatformStatistics: AI and the bank", () => {
  it("AI runs exclude the `ai.*` rows and cover the period only", async () => {
    const mock = await asDeveloper();
    const before = (await read(mock)).footer.ai;
    const closed = (await read(mock, { period: "prev-week" })).footer.ai;
    assert.ok(before.totalRuns > closed.totalRuns);
    const dev = mock.store.users.get("usr_dev")!;
    mock.ctx.audit.write({ category: "AI", action: "ai.refused", actor: dev, summary: "probe", costRub: "5.00" });
    mock.ctx.audit.write({ category: "AI", action: "solution.check", outcome: "failed", actor: dev, summary: "probe", costRub: "1.50" });
    mock.clock.advance(1000);
    const after = (await read(mock)).footer.ai;
    assert.equal(after.totalRuns, before.totalRuns + 1);
    assert.ok(Math.abs(after.totalCostRub - (before.totalCostRub + 1.5)) < 1e-9);
    // Today's rows belong to no closed period.
    assert.deepEqual((await read(mock, { period: "prev-week" })).footer.ai, closed);
  });

  it("a period older than the journal is kept: the spend is unknown, not zero", async () => {
    const mock = await asDeveloper();
    assert.equal((await read(mock)).footer.aiExpiredDays, null);
    assert.equal((await read(mock, { period: "custom", from: "2026-07-01", to: "2026-07-31" })).footer.aiExpiredDays, 90);
    const edge = new Date(mock.ctx.now() - 89 * DAY_MS).toISOString().slice(0, 10);
    assert.equal((await read(mock, { period: "custom", from: edge, to: edge })).footer.aiExpiredDays, null);
  });

  it("the bank counts numbers with a non-blank condition and answer", async () => {
    const mock = await asDeveloper();
    const { bank } = (await read(mock)).footer;
    assert.equal(bank.total, mock.store.numbers.all().length);
    assert.ok(bank.withCondition > 0 && bank.withCondition < bank.total);
    assert.ok(bank.withAnswer > 0 && bank.withAnswer <= bank.total);
  });
});

describe("stats.listStatisticsStudents", () => {
  const list = (mock: TestMock, query?: Parameters<TestMock["api"]["stats"]["listStatisticsStudents"]>[0]) => mock.api.stats.listStatisticsStudents(query);

  it("without a query it is «Требуют внимания», the same rows as on the page", async () => {
    const mock = await asDeveloper();
    const page = await list(mock);
    assert.equal(page.mode, "attention");
    assert.equal(page.topic, null);
    assert.deepEqual(page.rows, (await read(mock)).progress.attention.rows);
    assert.deepEqual([page.total, page.nextShow], [page.rows.length, null]);
    // An unknown topic is the attention list too.
    assert.equal((await list(mock, { topic: "top_nowhere" })).mode, "attention");
  });

  it("a topic: those who are on it first, then the stuck, then by level; its figures come along", async () => {
    const mock = await asDeveloper();
    const page = await list(mock, { topic: "top_exp" });
    assert.equal(page.mode, "topic");
    assert.deepEqual(page.topic, (await read(mock)).progress.topics.find((topic) => topic.topicId === "top_exp"));
    assert.deepEqual(page.rows.map((row) => [row.id, row.steps.find((step) => step.topicId === "top_exp")?.level]), [["usr_polina", 3], ["usr_artem", 2], ["usr_sasha", 2]]);
    const quadratics = await list(mock, { topic: "top_quadratic" });
    const marks = quadratics.rows.map((row) => row.steps.find((step) => step.topicId === "top_quadratic")!);
    const rank = (step: (typeof marks)[number]) => (step.isCurrent ? 2 : 0) + (step.trouble ? 1 : 0);
    for (let index = 1; index < marks.length; index += 1) assert.ok(rank(marks[index - 1]) >= rank(marks[index]));
    assert.equal(quadratics.rows.length, quadratics.topic?.worked);
  });

  it("a search beats the topic; no case and no «ё»; a blank one is no search", async () => {
    const mock = await asDeveloper();
    const page = await list(mock, { q: "  АРТЕМ ", topic: "top_exp" });
    assert.deepEqual([page.mode, page.query, page.topic], ["search", "АРТЕМ", null]);
    assert.deepEqual(page.rows.map((row) => row.name), ["Артём Кузнецов"]);
    assert.equal((await list(mock, { q: "   ", topic: "top_exp" })).mode, "topic");
    const nobody = await list(mock, { q: "Нет такого" });
    assert.deepEqual([nobody.rows, nobody.total], [[], 0]);
  });

  it("the way of a student: topics in the order of the first work, one of them current, no reason and no dates unknown", async () => {
    const mock = await asDeveloper();
    const [polina] = (await list(mock, { q: "Полина" })).rows;
    const starts = polina.steps.map((step) => Date.parse(step.firstAt!));
    assert.deepEqual(starts, [...starts].sort((left, right) => left - right));
    assert.equal(polina.steps.filter((step) => step.isCurrent).length, 1);
    const level = polina.steps.find((step) => step.topicId === "top_exp")!;
    assert.deepEqual([level.green, level.yellow, level.red, level.level], [2, 1, 0, 3]);
    // Solved numbers without a six-digit code: marks, but no level.
    const word = polina.steps.find((step) => step.topicId === "top_word")!;
    assert.ok(word.green > 0 && word.level === null);
    // What the site computes and never shows is not on the wire.
    assert.deepEqual(Object.keys(level).sort(), ["firstAt", "green", "isCurrent", "lastAt", "level", "numberCount", "red", "title", "topicId", "trouble", "yellow"]);
  });

  it("comes in portions of twenty, at most a thousand", async () => {
    const mock = await asDeveloper();
    const template = mock.store.users.get("usr_nikita")!;
    for (let index = 0; index < 45; index += 1) {
      mock.store.users.insert({ ...template, id: `usr_probe_${index}`, email: `probe${index}@example.com`, name: `Проба ${String(index).padStart(2, "0")}` });
    }
    const first = await list(mock, { q: "проба" });
    assert.deepEqual([first.rows.length, first.total, first.show, first.nextShow], [20, 45, 20, 40]);
    const second = await list(mock, { q: "проба", show: first.nextShow! });
    assert.deepEqual([second.rows.length, second.nextShow], [40, 60]);
    const last = await list(mock, { q: "проба", show: second.nextShow! });
    assert.deepEqual([last.rows.length, last.nextShow], [45, null]);
    assert.equal((await list(mock, { q: "проба", show: 5000 })).show, 1000);
    assert.equal((await list(mock, { q: "проба", show: Number.NaN })).show, 20);
  });
});
