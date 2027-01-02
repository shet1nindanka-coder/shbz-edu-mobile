// The days of a «Расписание», one set of rules for the student and the staff (src/domain/schedule-days.ts; test people, round 4).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { DerivedLessonStatus } from "@/domain/lesson-status";
import { dayOnce, jumpDay, scheduleReach, todayOrder } from "@/domain/schedule-days";
import { SCHOOL_ZONE, zonedDayKey } from "@/domain/time-zone";

const TODAY = "2026-12-25";

describe("jumpDay", () => {
  const days = ["2026-12-20", "2026-12-26", "2027-01-01", "2027-01-02"];

  it("goes on from the picked day, not back to today", () => {
    assert.equal(jumpDay(["2026-12-26", "2027-01-01"], "2026-12-31", TODAY), "2027-01-01");
    assert.equal(jumpDay(days, "2026-12-28", TODAY), "2027-01-01");
    // Today itself is empty: tomorrow.
    assert.equal(jumpDay(days, TODAY, TODAY), "2026-12-26");
  });

  it("goes back when nothing is later, but not before today", () => {
    assert.equal(jumpDay(["2026-12-26", "2027-01-02"], "2027-01-03", TODAY), "2027-01-02");
    assert.equal(jumpDay([TODAY], "2027-01-03", TODAY), TODAY);
    assert.equal(jumpDay(["2026-12-20"], "2027-01-03", TODAY), null);
  });

  it("leads from a day that is over to the nearest one ahead", () => {
    assert.equal(jumpDay(["2026-12-12", ...days], "2026-12-10", TODAY), "2026-12-26");
    assert.equal(jumpDay(["2026-12-12", "2026-12-20"], "2026-12-10", TODAY), null);
  });

  it("never leads to the picked day, whatever the order of the days", () => {
    assert.equal(jumpDay(["2026-12-28"], "2026-12-28", TODAY), null);
    assert.equal(jumpDay(new Set([...days].reverse()), "2026-12-28", TODAY), "2027-01-01");
    assert.equal(jumpDay([], TODAY, TODAY), null);
  });
});

// Round 9: «Мои прошедшие занятия» simply ended, and a day of June said that it had had no lessons.
describe("scheduleReach", () => {
  const now = Date.parse("2026-12-28T12:00:00+03:00");
  const lesson = (startsAt: string, status: DerivedLessonStatus = "FINISHED") => ({ startsAt, status });
  const everyDay = (count: number, last: number) => Array.from({ length: count }, (_, index) => lesson(new Date(last - index * 3 * 60 * 60_000).toISOString()));

  it("the day after the one 45 days ago: that one may have had others in its morning", () => {
    assert.equal(scheduleReach([], now, SCHOOL_ZONE), "2026-11-14");
    assert.equal(scheduleReach([lesson("2026-11-13T18:00:00+03:00"), lesson("2026-12-30T18:00:00+03:00", "PLANNED")], now, SCHOOL_ZONE), "2026-11-14");
  });

  it("with 150 lessons that are over — the day after the oldest of them", () => {
    const busy = everyDay(150, now - 60 * 60_000);
    const oldest = new Date(busy.at(-1)!.startsAt);
    const day = (date: Date, plus: number) => new Date(date.getTime() + 3 * 60 * 60_000 + plus * 24 * 60 * 60_000).toISOString().slice(0, 10);
    assert.equal(scheduleReach(busy, now, SCHOOL_ZONE), day(oldest, 1));
    assert.equal(scheduleReach(busy.slice(0, 149), now, SCHOOL_ZONE), "2026-11-14");
    // Анна at half past four: two lessons are on, and the server has sent 148 that are over.
    const running = [lesson(new Date(now - 30 * 60_000).toISOString(), "ACTIVE"), lesson(new Date(now - 40 * 60_000).toISOString(), "ACTIVE")];
    const sent = [...running, ...busy.slice(0, 148), lesson("2026-12-28T18:00:00+03:00", "PLANNED")];
    assert.equal(scheduleReach(sent, now, SCHOOL_ZONE), day(new Date(busy[147]!.startsAt), 1));
  });
});

describe("todayOrder", () => {
  const lesson = (id: string, status: DerivedLessonStatus, hour: string | null) => ({ id, status, startsAt: hour === null ? null : `2026-12-25T${hour}:00.000Z` });
  const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

  it("what is on, then what is ahead, then what is over", () => {
    const morning = lesson("morning", "FINISHED", "06:00");
    const noon = lesson("noon", "FINISHED", "09:00");
    const theirs = lesson("theirs", "ACTIVE", "12:00");
    const own = lesson("own", "ACTIVE", "12:30");
    const evening = lesson("evening", "PLANNED", "17:00");
    const day = [morning, noon, theirs, own, evening];
    const order = todayOrder(day, ({ id }) => id === "own");
    assert.deepEqual(ids(order.ahead), ["own", "theirs", "evening"]);
    assert.deepEqual(ids(order.over), ["morning", "noon"]);
    assert.equal(order.folds, true);
    // Nobody's own: by time.
    assert.deepEqual(ids(todayOrder([own, theirs]).ahead), ["theirs", "own"]);
    // The list that came is not touched.
    assert.deepEqual(ids(day), ["morning", "noon", "theirs", "own", "evening"]);
  });

  it("folds what is over from two on, and only beside something else", () => {
    const over = [lesson("a", "FINISHED", "06:00"), lesson("b", "FINISHED", "07:00")];
    assert.equal(todayOrder(over).folds, false);
    assert.equal(todayOrder([over[0]!, lesson("c", "PLANNED", "17:00")]).folds, false);
    assert.equal(todayOrder([...over, lesson("c", "PLANNED", "17:00")]).folds, true);
    assert.deepEqual(todayOrder([]), { ahead: [], over: [], folds: false });
  });

  it("a lesson without a time stands after those that have one", () => {
    assert.deepEqual(ids(todayOrder([lesson("none", "PLANNED", null), lesson("late", "PLANNED", "20:00"), lesson("none2", "PLANNED", null)]).ahead), ["late", "none", "none2"]);
  });
});

// 102 · 6.1: «Сегодня» stood at every one of seven lessons of today (Игорь).
describe("dayOnce", () => {
  const says = (...keys: string[]) => dayOnce(keys, (key) => key);

  it("the first row of a day says it, the next ones of that day do not", () => {
    assert.deepEqual(says("18", "18", "18", "20", "21", "21"), [true, false, false, true, true, false]);
    assert.deepEqual(says("18"), [true]);
    assert.deepEqual(says(), []);
  });

  it("asks only the row right above: a list that goes back to an earlier day writes it again", () => {
    // «Можно вести»: the ones without a leader come first.
    assert.deepEqual(says("18", "20", "18", "18"), [true, true, true, false]);
  });

  it("the day is the reader's, and a homework is a row of its day like a lesson", () => {
    const rows = [
      { at: "2026-12-18T15:00:00.000Z" },
      { at: "2026-12-18T20:59:00.000Z" },
      // After midnight in Moscow.
      { at: "2026-12-18T21:00:00.000Z" },
    ];
    assert.deepEqual(dayOnce(rows, ({ at }) => zonedDayKey(at, SCHOOL_ZONE)), [true, false, true]);
  });
});
