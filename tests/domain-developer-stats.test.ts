// Ported from the site (tests/developer-stats.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { aiBudgetPercent, countLiveLessons, formatRubAmount, summarizeAiUsage } from "@/domain/developer-stats";

const NOW = Date.UTC(2026, 11, 1, 12, 0);

test("aiBudgetPercent: доля бюджета, без деления на ноль и не больше 100", () => {
  assert.equal(aiBudgetPercent(45, 300), 15);
  assert.equal(aiBudgetPercent(0, 300), 0);
  assert.equal(aiBudgetPercent(400, 300), 100);
  assert.equal(aiBudgetPercent(5, 0), 0);
});

test("formatRubAmount: мелкие суммы с копейками, крупные — целыми", () => {
  assert.equal(formatRubAmount(0, "ru-RU"), "0 ₽");
  assert.equal(formatRubAmount(12.345, "en-GB"), "12.35 ₽");
  assert.equal(formatRubAmount(1234.6, "en-GB"), "1,235 ₽");
  assert.equal(formatRubAmount(Number.NaN, "en-GB"), "0 ₽");
  // [MOBILE] Digit grouping by hand matches Intl.NumberFormat for both locales.
  assert.equal(formatRubAmount(12.345, "ru-RU"), "12,35 ₽");
  assert.equal(formatRubAmount(1234.6, "ru-RU"), "1\u00a0235 ₽");
  assert.equal(formatRubAmount(1234567, "ru-RU"), "1\u00a0234\u00a0567 ₽");
  assert.equal(formatRubAmount(1234567, "en-GB"), "1,234,567 ₽");
  assert.equal(formatRubAmount(99.995, "en-GB"), "100.00 ₽");
  assert.equal(formatRubAmount(1.005, "en-GB"), "1.01 ₽");
});

test("summarizeAiUsage: отсев входит в расход подбора, но запуском не считается", () => {
  const usage = summarizeAiUsage([
    { action: "lesson_plan.shortlist", outcome: "ok", count: 4, costRub: 2 },
    { action: "lesson_plan.generate", outcome: "ok", count: 3, costRub: 24 },
    { action: "lesson_plan.generate", outcome: "failed", count: 1, costRub: 0 },
    { action: "solution.check", outcome: "ok", count: 10, costRub: 50 },
    { action: "homework_plan.edit", outcome: "ok", count: 2, costRub: 6 },
    { action: "developer.ai_ping", outcome: "ok", count: 1, costRub: 0.1 }
  ]);

  assert.deepEqual(
    usage.entries.map((entry) => entry.kind),
    ["homeworkChecks", "lessonPlans", "homeworkEdits", "other"]
  );
  assert.deepEqual(usage.entries[1], { kind: "lessonPlans", runs: 4, failed: 1, costRub: 26 });
  assert.equal(usage.totalRuns, 17);
  assert.equal(Math.round(usage.totalCostRub * 10) / 10, 82.1);
  assert.deepEqual(summarizeAiUsage([]), { entries: [], totalRuns: 0, totalCostRub: 0 });
});

test("countLiveLessons: урок открыт за 5 минут до начала и 20 минут после конца", () => {
  const timing = (startOffsetMs: number) => ({
    startsAt: new Date(NOW + startOffsetMs),
    durationMinutes: 60,
    status: "PLANNED",
    finishedAt: null
  });

  assert.equal(
    countLiveLessons(
      [
        timing(4 * 60_000), // вход уже открыт
        timing(-30 * 60_000), // идёт
        timing(-75 * 60_000), // время вышло, досдают
        timing(-90 * 60_000), // закрыт
        timing(10 * 60_000), // ещё рано
        { startsAt: null, durationMinutes: 60, status: "ACTIVE", finishedAt: null } // без времени не считаем
      ],
      NOW
    ),
    3
  );
});
