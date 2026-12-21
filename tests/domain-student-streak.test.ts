// Ported from the site (tests/student-streak.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { buildStudentStreak } from "@/domain/student-streak";
import { getStudentStreakColorMeta } from "@/domain/student-streak-colors";
import type { TimelineEntry } from "@/domain/progress-timeline";

test("buildStudentStreak starts current streak from yesterday when today is empty", () => {
  const entries = createEntries([
    ["2026-04-04", 0, 0],
    ["2026-04-05", 1, 0],
    ["2026-04-06", 1, 0],
    ["2026-04-07", 0, 0],
    ["2026-04-08", 2, 0],
    ["2026-04-09", 1, 0],
    ["2026-04-10", 0, 0]
  ]);

  const result = buildStudentStreak(entries);

  assert.equal(result.currentStreak, 2);
  assert.equal(result.solvedToday, 0);
  assert.equal(result.solvedThisWeek, 5);
  assert.equal(result.activeDaysThisWeek, 4);
  assert.equal(result.dailyActivity.at(-1)?.dayLabel, "Пт");
});

test("buildStudentStreak tracks best streak across the whole period", () => {
  const entries = createEntries([
    ["2026-04-01", 1, 0],
    ["2026-04-02", 1, 0],
    ["2026-04-03", 1, 0],
    ["2026-04-04", 0, 0],
    ["2026-04-05", 2, 0],
    ["2026-04-06", 1, 0],
    ["2026-04-07", 1, 0],
    ["2026-04-08", 1, 0],
    ["2026-04-09", 0, 0],
    ["2026-04-10", 3, 0]
  ]);

  const result = buildStudentStreak(entries);

  assert.equal(result.bestStreak, 4);
  assert.equal(result.currentStreak, 1);
  assert.equal(result.solvedToday, 3);
  assert.equal(result.activeDaysThisWeek, 5);
});

test("getStudentStreakColorMeta switches colors on configured thresholds", () => {
  assert.deepEqual(getStudentStreakColorMeta(0), {
    tier: "starter",
    currentThreshold: null,
    nextThreshold: 10,
    daysToNextThreshold: 10
  });

  assert.deepEqual(getStudentStreakColorMeta(10), {
    tier: "ember",
    currentThreshold: 10,
    nextThreshold: 25,
    daysToNextThreshold: 15
  });

  assert.deepEqual(getStudentStreakColorMeta(299), {
    tier: "blue",
    currentThreshold: 200,
    nextThreshold: 300,
    daysToNextThreshold: 1
  });

  assert.deepEqual(getStudentStreakColorMeta(1000), {
    tier: "gold",
    currentThreshold: 1000,
    nextThreshold: null,
    daysToNextThreshold: null
  });
});

function createEntries(days: [string, number, number][]): TimelineEntry[] {
  return days.map(([date, closedCount, redCount]) => ({
    date,
    closedCount,
    redCount
  }));
}

test("buildStudentStreak counts problems with mistakes separately for the week", () => {
  const entries: TimelineEntry[] = [
    { date: "2026-04-08", closedCount: 2, yellowCount: 1, redCount: 0 },
    { date: "2026-04-09", closedCount: 3, yellowCount: 2, redCount: 1 },
    // Старая запись кэша без поля — жёлтых нет.
    { date: "2026-04-10", closedCount: 1, redCount: 0 }
  ];

  const result = buildStudentStreak(entries);

  assert.equal(result.solvedThisWeek, 6);
  assert.equal(result.mistakesThisWeek, 3);
});
