// Ported from the site (tests/developer-stats.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  aiBudgetPercent,
  countLessonsByLeader,
  countLiveLessons,
  countNumbersByLevel,
  formatRubAmount,
  mostLoadedAiBudget,
  summarizeAiUsage,
  summarizeLessonActivity,
  type StatsLesson
} from "@/domain/developer-stats";

const NOW = Date.UTC(2026, 11, 1, 12, 0);
const HOUR = 60 * 60_000;

function lesson(overrides: Partial<StatsLesson> = {}): StatsLesson {
  return {
    teacherId: "t1",
    coTeacherIds: [],
    isOpen: false,
    startsAt: new Date(NOW - 3 * HOUR),
    durationMinutes: 60,
    status: "PLANNED",
    finishedAt: null,
    ...overrides
  };
}

test("aiBudgetPercent: доля бюджета, без деления на ноль и не больше 100", () => {
  assert.equal(aiBudgetPercent(45, 300), 15);
  assert.equal(aiBudgetPercent(0, 300), 0);
  assert.equal(aiBudgetPercent(400, 300), 100);
  assert.equal(aiBudgetPercent(5, 0), 0);
});

test("mostLoadedAiBudget: чип показывает самый загруженный кошелёк", () => {
  const worst = mostLoadedAiBudget([
    { key: "homeworkChecks", used: 30, limit: 300, resetAt: 0 },
    { key: "lessonChecks", used: 90, limit: 100, resetAt: 0 },
    { key: "plans", used: 100, limit: 300, resetAt: 0 }
  ]);

  assert.equal(worst?.key, "lessonChecks");
  assert.equal(mostLoadedAiBudget([]), null);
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

test("countLessonsByLeader: «проведено» — по расписанию, а не по метке в базе", () => {
  const { byLeader, withoutLeader } = countLessonsByLeader(
    [
      // Время вышло, но ленивое закрытие итогов метку FINISHED не поставило.
      lesson({ status: "PLANNED" }),
      // Идёт сейчас.
      lesson({ startsAt: new Date(NOW - 10 * 60_000) }),
      // Впереди; открытое, с соведущим.
      lesson({ startsAt: new Date(NOW + 5 * HOUR), isOpen: true, coTeacherIds: ["t2"] }),
      // Завершено досрочно.
      lesson({ teacherId: "t2", startsAt: new Date(NOW - 20 * 60_000), finishedAt: new Date(NOW - 5 * 60_000) }),
      // Урок без времени: остаётся метка из базы.
      lesson({ teacherId: "t2", startsAt: null, status: "FINISHED" }),
      // Урок разработчика и занятие без ведущего — вне карточек учителей.
      lesson({ teacherId: "dev" }),
      lesson({ teacherId: null, isOpen: true })
    ],
    new Set(["t1", "t2"]),
    NOW
  );

  assert.deepEqual(byLeader.get("t1"), { total: 3, finished: 1, open: 1 });
  assert.deepEqual(byLeader.get("t2"), { total: 3, finished: 2, open: 1 });
  assert.equal(withoutLeader, 2);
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

test("summarizeLessonActivity: проведённые занятия, посещаемость и итоги номеров", () => {
  const activity = summarizeLessonActivity({
    lessons: [
      lesson({ isOpen: true }),
      lesson(),
      lesson({ startsAt: new Date(NOW - 10 * 60_000) }) // ещё идёт — не «проведено»
    ],
    attendance: [
      { attendance: "PRESENT", count: 6 },
      { attendance: "LATE", count: 1 },
      { attendance: "ABSENT", count: 3 },
      { attendance: "EXCUSED", count: 2 },
      { attendance: "UNKNOWN", count: 4 }
    ],
    results: [
      { result: "SOLVED", count: 12 },
      { result: "PARTIAL", count: 3 },
      { result: "NOT_SOLVED", count: 5 },
      { result: "SKIPPED", count: 4 },
      { result: null, count: 9 }
    ],
    now: NOW
  });

  assert.equal(activity.held, 2);
  assert.equal(activity.heldOpen, 1);
  // Уважительная причина и неотмеченные долю не портят: 7 из 10.
  assert.deepEqual(activity.attendance, { attended: 7, late: 1, absent: 3, excused: 2, percent: 70 });
  // «Не дошли» в долю решённых не входят: 15 из 20.
  assert.deepEqual(activity.items, { total: 24, solved: 12, partial: 3, notSolved: 5, skipped: 4, solvedPercent: 75 });
});

test("summarizeLessonActivity: без данных проценты пустые", () => {
  const activity = summarizeLessonActivity({ lessons: [], attendance: [], results: [], now: NOW });

  assert.equal(activity.held, 0);
  assert.equal(activity.attendance.percent, null);
  assert.equal(activity.items.solvedPercent, null);
});

test("countNumbersByLevel: уровень — третья цифра шестизначного кода", () => {
  assert.deepEqual(countNumbersByLevel(["281001", "281002", "283005", "052010", "17", "280001", "abc"]), {
    levels: [
      { level: 1, count: 2 },
      { level: 2, count: 1 },
      { level: 3, count: 1 }
    ],
    other: 3
  });
});
