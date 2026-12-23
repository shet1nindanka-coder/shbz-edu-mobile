// Ported from the site (tests/platform-statistics.test.ts): the same cases against the ported module.
// [MOBILE] The site builds dates in the process zone (TZ=Europe/Moscow); here `msk(…)` builds the same Moscow
// wall-clock instants explicitly, so the rules are checked whatever zone the machine runs in, and the reader's
// zone of the texts is `SCHOOL_ZONE` (the site passes "Europe/Moscow").
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTeacherRows,
  collapseFinalDot,
  describeAccountAge,
  describeRiskReason,
  describeTrend,
  isIdleNewcomer,
  isIdleTeacher,
  parseTeacherSort,
  riskChipLabel,
  riskReasons,
  riskUrgency,
  sortTeacherRows,
  statsJournalHref,
  type RiskStudentInput,
  type TeacherStatsRow
} from "@/domain/platform-statistics";
import { trendOf } from "@/domain/stats-period";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";

const DAY = 24 * 60 * 60_000;
/** A Moscow wall-clock instant (UTC+3, no DST); `month` is 0-based like `new Date(…)`. */
function msk(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month, day, hour - 3, minute));
}

// Четверг, 10 декабря 2026, 14:20 по Москве.
const NOW = msk(2026, 11, 10, 14, 20);
const ru = getDictionary("ru").planner.statistics;
const en = getDictionary("en").planner.statistics;

function daysAgo(days: number) {
  return new Date(NOW.getTime() - days * DAY);
}

test("parseTeacherSort: неизвестное — «Выдано ДЗ»", () => {
  assert.equal(parseTeacherSort("calls"), "calls");
  assert.equal(parseTeacherSort(["checked"]), "homework");
  assert.equal(parseTeacherSort("lessons"), "homework");
  assert.equal(parseTeacherSort(undefined), "homework");
});

test("describeTrend: коротко — разница и прежнее значение; часы — своим форматом", () => {
  assert.equal(describeTrend(trendOf(12, 9), ru), "+3 · было 9");
  assert.equal(describeTrend(trendOf(4, 6), ru), "−2 · было 6");
  assert.equal(describeTrend(trendOf(5, 5), ru), "без изменений");
  assert.equal(describeTrend(trendOf(1, 0), en), "+1 · was 0");
  assert.equal(describeTrend(trendOf(150, 90), ru, (minutes) => `${minutes} мин`), "+60 мин · было 90 мин");
});

test("riskUrgency и riskChipLabel: просрочка выше пропажи, метки короткие", () => {
  const overdue = [{ kind: "overdue" as const, count: 1, oldestDeadline: daysAgo(2) }];
  const inactive = [{ kind: "inactive" as const, since: daysAgo(20) }];
  const context = { now: NOW, locale: "ru" as const, zone: SCHOOL_ZONE, texts: ru.progress.chips };

  assert.ok(riskUrgency(overdue, NOW) > riskUrgency(inactive, NOW));
  assert.ok(riskUrgency([...overdue, ...inactive], NOW) > riskUrgency(overdue, NOW));
  assert.equal(riskChipLabel(overdue[0], context), "просрочено 1 ДЗ");
  assert.equal(riskChipLabel(inactive[0], context), "не занимается 20 дней");
  assert.equal(riskChipLabel({ kind: "inactive", since: null }, context), "давно не занимается");
  assert.equal(riskChipLabel({ kind: "notSolved", red: 4, marked: 5 }, context), "много «не решено»");
  assert.equal(riskChipLabel({ kind: "neverStarted", createdAt: daysAgo(20) }, context), "ещё не начинал");
});

test("buildTeacherRows: ученики без повторов, последнее действие — самое позднее из источников", () => {
  const rows = buildTeacherRows({
    teachers: [
      { id: "t1", name: "Анна" },
      { id: "t2", name: "Борис" }
    ],
    homeworkIssued: new Map([["t2", 2]]),
    homeworkChecked: new Map([["t2", 1]]),
    calls: new Map([["t1", 4]]),
    studentPairs: [
      { teacherId: "t1", studentId: "s1" },
      { teacherId: "t1", studentId: "s1" },
      { teacherId: "t1", studentId: "s2" },
      { teacherId: "t2", studentId: "s1" }
    ],
    activity: [
      { teacherId: "t1", at: daysAgo(3) },
      { teacherId: "t1", at: daysAgo(1) },
      { teacherId: "t1", at: null },
      { teacherId: null, at: daysAgo(0) }
    ]
  });

  assert.deepEqual(rows[0], {
    id: "t1",
    name: "Анна",
    homeworkIssued: 0,
    homeworkChecked: 0,
    calls: 4,
    students: 2,
    lastActiveAt: daysAgo(1)
  });
  assert.equal(rows[1].students, 1);
  assert.equal(rows[1].lastActiveAt, null);
});

function teacherRow(overrides: Partial<TeacherStatsRow>): TeacherStatsRow {
  return {
    id: "t",
    name: "Учитель",
    homeworkIssued: 0,
    homeworkChecked: 0,
    calls: 0,
    students: 0,
    lastActiveAt: null,
    ...overrides
  };
}

test("sortTeacherRows: по выбранному числу, при равенстве — по всей работе и имени; без действий — в конце", () => {
  const rows = [
    teacherRow({ id: "a", name: "Вера", homeworkIssued: 5, calls: 1 }),
    teacherRow({ id: "b", name: "Анна", homeworkIssued: 5, calls: 3, lastActiveAt: daysAgo(2) }),
    teacherRow({ id: "c", name: "Борис", homeworkChecked: 4, lastActiveAt: daysAgo(1) })
  ];

  assert.deepEqual(sortTeacherRows(rows, "homework").map((row) => row.id), ["b", "a", "c"]);
  assert.deepEqual(sortTeacherRows(rows, "checked").map((row) => row.id), ["c", "b", "a"]);
  assert.deepEqual(sortTeacherRows(rows, "active").map((row) => row.id), ["c", "b", "a"]);
  assert.equal(isIdleTeacher(rows[2]), false);
  assert.equal(isIdleTeacher(teacherRow({ students: 7, lastActiveAt: daysAgo(0) })), true);
});

function student(overrides: Partial<RiskStudentInput>): RiskStudentInput {
  return {
    id: "s",
    name: "Ученик",
    createdAt: daysAgo(200),
    lastActiveAt: daysAgo(1),
    overdueDeadlines: [],
    recentMarked: 0,
    recentRed: 0,
    ...overrides
  };
}

test("riskReasons: пороги просрочки, «не решено», пропажи и «ещё не начинали»", () => {
  // Занимается, ДЗ сдаёт — повода нет.
  assert.deepEqual(riskReasons(student({}), NOW), []);
  // Две «не решено» — мало; три из шести — уже половина.
  assert.deepEqual(riskReasons(student({ recentRed: 2, recentMarked: 2 }), NOW), []);
  assert.deepEqual(riskReasons(student({ recentRed: 3, recentMarked: 6 }), NOW), [{ kind: "notSolved", red: 3, marked: 6 }]);
  // Три из десяти — меньше половины, это обычная работа.
  assert.deepEqual(riskReasons(student({ recentRed: 3, recentMarked: 10 }), NOW), []);
  // 13 дней тишины — ещё нет, 14 — уже «пропал».
  assert.deepEqual(riskReasons(student({ lastActiveAt: daysAgo(13) }), NOW), []);
  assert.deepEqual(riskReasons(student({ lastActiveAt: daysAgo(15) }), NOW), [{ kind: "inactive", since: daysAgo(15) }]);
  // Активности за 60 дней нет, аккаунт старый — «ушёл».
  assert.deepEqual(riskReasons(student({ lastActiveAt: null }), NOW), [{ kind: "inactive", since: null }]);
  // Аккаунт создан 20 дней назад, активности не было — «ещё не начинали»; неделю назад — рано судить.
  assert.deepEqual(riskReasons(student({ lastActiveAt: null, createdAt: daysAgo(20) }), NOW), [
    { kind: "neverStarted", createdAt: daysAgo(20) }
  ]);
  assert.deepEqual(riskReasons(student({ lastActiveAt: null, createdAt: daysAgo(7) }), NOW), []);
  // Просрочка: самая давняя дата.
  assert.deepEqual(riskReasons(student({ overdueDeadlines: [daysAgo(2), daysAgo(9)] }), NOW), [
    { kind: "overdue", count: 2, oldestDeadline: daysAgo(9) }
  ]);
  assert.equal(isIdleNewcomer(student({ lastActiveAt: null, createdAt: daysAgo(13) }), NOW), true);
  assert.equal(isIdleNewcomer(student({ lastActiveAt: null, createdAt: daysAgo(15) }), NOW), false);
});

test("describeRiskReason: причины словами с датой последней активности", () => {
  const context = { now: NOW, locale: "ru" as const, zone: SCHOOL_ZONE, texts: ru.risk.reasons };
  const enContext = { now: NOW, locale: "en" as const, zone: SCHOOL_ZONE, texts: en.risk.reasons };

  assert.equal(
    describeRiskReason({ kind: "overdue", count: 2, oldestDeadline: daysAgo(9) }, context),
    "просрочено 2 ДЗ · срок прошёл 9 дней назад"
  );
  assert.equal(describeRiskReason({ kind: "overdue", count: 1, oldestDeadline: NOW }, context), "просрочено 1 ДЗ · срок прошёл сегодня");
  assert.equal(
    describeRiskReason({ kind: "notSolved", red: 5, marked: 8 }, context),
    "не решено 5 из 8 отмеченных номеров за 14 дней"
  );
  assert.match(describeRiskReason({ kind: "inactive", since: daysAgo(18) }, context), /^без активности 18 дней · последний раз 22 нояб/);
  assert.equal(describeRiskReason({ kind: "inactive", since: null }, context), "без активности больше 60 дней");
  assert.equal(
    describeRiskReason({ kind: "neverStarted", createdAt: daysAgo(21) }, context),
    "активности ещё не было · аккаунт создан 21 день назад"
  );
  assert.equal(
    describeRiskReason({ kind: "overdue", count: 1, oldestDeadline: daysAgo(1) }, enContext),
    "1 homework overdue · due 1 day ago"
  );
});

test("describeRiskReason: [MOBILE] дни и дата — в поясе читателя", () => {
  // 10 December 14:20 Moscow is already 11 December 00:20 in UTC+13; «since» 22:00 Moscow on 21 November is
  // 22 November 08:00 there.
  const farEast = fixedOffsetZone(13 * 60);
  const since = msk(2026, 10, 21, 22, 0);
  const context = { now: NOW, locale: "ru" as const, zone: farEast, texts: ru.risk.reasons };

  assert.equal(describeRiskReason({ kind: "inactive", since }, context), "без активности 19 дней · последний раз 22 нояб.");
  assert.equal(
    describeRiskReason({ kind: "inactive", since }, { ...context, zone: SCHOOL_ZONE }),
    "без активности 19 дней · последний раз 21 нояб."
  );
  assert.equal(
    describeRiskReason({ kind: "inactive", since }, { ...context, locale: "en" as const, texts: en.risk.reasons }),
    "no activity for 19 days · last seen 22 Nov"
  );
});

test("describeAccountAge и collapseFinalDot", () => {
  const context = { now: NOW, locale: "ru" as const, zone: SCHOOL_ZONE, texts: ru.risk.reasons };

  assert.equal(describeAccountAge(NOW, context), "аккаунт создан сегодня");
  assert.equal(describeAccountAge(daysAgo(3), context), "аккаунт создан 3 дня назад");
  assert.equal(describeAccountAge(daysAgo(1), { ...context, locale: "en" as const, texts: en.risk.reasons }), "account created 1 day ago");
  assert.equal(collapseFinalDot("с 30 днями до них: вс, 11 окт. — вт, 10 нояб.."), "с 30 днями до них: вс, 11 окт. — вт, 10 нояб.");
  assert.equal(collapseFinalDot("до 10 ноября."), "до 10 ноября.");
  assert.equal(collapseFinalDot("1–30 нояб.. Сравниваем: 2–31 окт.."), "1–30 нояб. Сравниваем: 2–31 окт.");
  assert.equal(collapseFinalDot("и так далее..."), "и так далее...");
});

test("statsJournalHref: журнал за дни периода; 7 дней — значение журнала по умолчанию", () => {
  assert.equal(statsJournalHref(7, { actor: "t1" }), "/developer/panel/journal?actor=t1");
  assert.equal(statsJournalHref(21, { actor: "t1" }), "/developer/panel/journal?actor=t1&days=21");
  assert.equal(statsJournalHref(30, { section: "ai" }), "/developer/panel/journal?section=ai&days=30");
});
