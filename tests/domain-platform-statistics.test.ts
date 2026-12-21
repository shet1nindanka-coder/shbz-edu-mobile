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
  collapseFinalDot,
  describeNewcomer,
  isIdleNewcomer,
  buildRiskList,
  buildTeacherRows,
  describeRiskReason,
  describeTrend,
  inRange,
  isHeldLesson,
  isIdleTeacher,
  parseStatsPeriod,
  parseTeacherSort,
  RISK_LIST_LIMIT,
  riskReasons,
  sortTeacherRows,
  statsJournalHref,
  statsRanges,
  summarizeHeldLessons,
  trendOf,
  type RiskStudentInput,
  type StatsLessonInput,
  type TeacherStatsRow
} from "@/domain/platform-statistics";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";

const DAY = 24 * 60 * 60_000;
const HOUR = 60 * 60_000;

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

test("parseStatsPeriod / parseTeacherSort: неизвестное — умолчание", () => {
  assert.equal(parseStatsPeriod("30d"), "30d");
  assert.equal(parseStatsPeriod("7d"), "week");
  assert.equal(parseStatsPeriod(undefined), "week");
  assert.equal(parseTeacherSort("calls"), "calls");
  assert.equal(parseTeacherSort(["homework"]), "lessons");
  assert.equal(parseTeacherSort("bogus"), "lessons");
});

test("statsRanges: неделя — с понедельника, прошлая — тот же отрезок, а не вся неделя", () => {
  const { current, previous } = statsRanges("week", NOW);

  assert.deepEqual(current.from, msk(2026, 11, 7));
  assert.deepEqual(current.to, NOW);
  assert.deepEqual(previous.from, msk(2026, 10, 30));
  // Тот же четверг 14:20 неделей раньше: пятница–воскресенье прошлой недели не в сравнении.
  assert.deepEqual(previous.to, msk(2026, 11, 3, 14, 20));
  assert.equal(inRange(msk(2026, 11, 3, 14, 19), previous), true);
  assert.equal(inRange(msk(2026, 11, 3, 14, 20), previous), false);
  assert.equal(inRange(msk(2026, 11, 5), previous), false);
  assert.equal(inRange(msk(2026, 11, 5), current), false);
});

test("statsRanges: [MOBILE] понедельник утром и неделя по московскому календарю в любом поясе устройства", () => {
  // Monday 00:30 Moscow = Sunday 21:30 UTC: the week has just begun in Moscow.
  const mondayMorning = msk(2026, 11, 7, 0, 30);
  const { current, previous } = statsRanges("week", mondayMorning);

  assert.deepEqual(current.from, msk(2026, 11, 7));
  assert.deepEqual(previous.from, msk(2026, 10, 30));
  assert.deepEqual(previous.to, msk(2026, 10, 30, 0, 30));
  // Sunday 23:59 Moscow still belongs to the previous week.
  assert.equal(inRange(msk(2026, 11, 6, 23, 59), current), false);
});

test("statsRanges: 30 дней — к 30 дням до них, без зазора и наложения", () => {
  const { current, previous } = statsRanges("30d", NOW);

  assert.equal(current.to.getTime() - current.from.getTime(), 30 * DAY);
  assert.equal(previous.to.getTime(), current.from.getTime());
  assert.equal(previous.to.getTime() - previous.from.getTime(), 30 * DAY);
});

test("trendOf и describeTrend: разница числом и прежнее значение, без стрелки без числа", () => {
  assert.deepEqual(trendOf(12, 9), { current: 12, previous: 9, delta: 3, direction: "up" });
  assert.equal(describeTrend(trendOf(12, 9), "week", ru), "+3 к прошлой неделе (было 9)");
  assert.equal(describeTrend(trendOf(4, 6), "30d", ru), "−2 к прошлым 30 дням (было 6)");
  assert.equal(describeTrend(trendOf(5, 5), "week", ru), "как на прошлой неделе");
  assert.equal(describeTrend(trendOf(1, 0), "week", en), "+1 vs last week (was 0)");
});

function lesson(overrides: Partial<StatsLessonInput> = {}): StatsLessonInput {
  return {
    teacherId: "t1",
    coTeacherIds: [],
    isOpen: false,
    startsAt: new Date(NOW.getTime() - DAY),
    durationMinutes: 60,
    status: "PLANNED",
    finishedAt: null,
    participants: 1,
    ...overrides
  };
}

test("isHeldLesson: по расписанию, только с учениками, в своём отрезке", () => {
  const { current } = statsRanges("week", NOW);
  const now = NOW.getTime();

  // Время вышло, а метки FINISHED в базе нет — всё равно проведено.
  assert.equal(isHeldLesson(lesson(), current, now), true);
  // Идёт сейчас — ещё не проведено.
  assert.equal(isHeldLesson(lesson({ startsAt: new Date(now - 10 * 60_000) }), current, now), false);
  // Завершено досрочно.
  assert.equal(
    isHeldLesson(lesson({ startsAt: new Date(now - 20 * 60_000), finishedAt: new Date(now - 5 * 60_000) }), current, now),
    true
  );
  // Открытое занятие, на которое никто не записался.
  assert.equal(isHeldLesson(lesson({ isOpen: true, participants: 0 }), current, now), false);
  // Старый урок без времени — по моменту завершения.
  assert.equal(isHeldLesson(lesson({ startsAt: null, status: "FINISHED", finishedAt: new Date(now - HOUR) }), current, now), true);
  // Прошлая неделя — не в текущем отрезке.
  assert.equal(isHeldLesson(lesson({ startsAt: daysAgo(8) }), current, now), false);
});

test("summarizeHeldLessons: прошлый отрезок, открытые, зачёт каждому ведущему, занятия без учителя", () => {
  const ranges = statsRanges("week", NOW);
  const summary = summarizeHeldLessons(
    [
      lesson(),
      lesson({ isOpen: true, participants: 3, coTeacherIds: ["t2", "t1"] }),
      lesson({ teacherId: "dev" }),
      lesson({ teacherId: null, isOpen: true }),
      lesson({ startsAt: daysAgo(8) }),
      lesson({ startsAt: new Date(NOW.getTime() + DAY) })
    ],
    ranges,
    new Set(["t1", "t2"]),
    NOW.getTime()
  );

  assert.equal(summary.current, 4);
  assert.equal(summary.previous, 1);
  assert.equal(summary.currentOpen, 2);
  assert.equal(summary.byLeader.get("t1"), 2);
  assert.equal(summary.byLeader.get("t2"), 1);
  assert.equal(summary.withoutTeacher, 2);
});

function teacherRow(overrides: Partial<TeacherStatsRow>): TeacherStatsRow {
  return {
    id: "t",
    name: "Учитель",
    lessonsHeld: 0,
    homeworkIssued: 0,
    homeworkChecked: 0,
    calls: 0,
    students: 0,
    lastActiveAt: null,
    ...overrides
  };
}

test("buildTeacherRows: ученики без повторов, последнее действие — самое позднее из источников", () => {
  const rows = buildTeacherRows({
    teachers: [
      { id: "t1", name: "Анна" },
      { id: "t2", name: "Борис" }
    ],
    lessonsHeld: new Map([["t1", 3]]),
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
    lessonsHeld: 3,
    homeworkIssued: 0,
    homeworkChecked: 0,
    calls: 4,
    students: 2,
    lastActiveAt: daysAgo(1)
  });
  assert.equal(rows[1].students, 1);
  assert.equal(rows[1].lastActiveAt, null);
});

test("sortTeacherRows: по выбранному числу, при равенстве — по занятиям и имени; без действий — в конце", () => {
  const rows = [
    teacherRow({ id: "a", name: "Вера", lessonsHeld: 1, homeworkIssued: 5 }),
    teacherRow({ id: "b", name: "Анна", lessonsHeld: 4, homeworkIssued: 5, lastActiveAt: daysAgo(2) }),
    teacherRow({ id: "c", name: "Борис", lessonsHeld: 4, lastActiveAt: daysAgo(1) })
  ];

  assert.deepEqual(sortTeacherRows(rows, "lessons").map((row) => row.id), ["b", "c", "a"]);
  assert.deepEqual(sortTeacherRows(rows, "homework").map((row) => row.id), ["b", "a", "c"]);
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
  // Занимается, ДЗ сдаёт — не в риске.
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
});

test("buildRiskList: сначала просрочка, потом «не решено», потом пропажа; «ушедшие» — только числом", () => {
  const list = buildRiskList(
    [
      student({ id: "inactive", name: "Пропал", lastActiveAt: daysAgo(20) }),
      student({ id: "red", name: "Не решает", recentRed: 5, recentMarked: 6 }),
      student({ id: "overdue", name: "Просрочил", overdueDeadlines: [daysAgo(1)] }),
      student({ id: "both", name: "Всё сразу", overdueDeadlines: [daysAgo(1)], lastActiveAt: daysAgo(16) }),
      student({ id: "gone", name: "Ушёл", lastActiveAt: null }),
      student({ id: "fine", name: "Занимается" })
    ],
    NOW
  );

  assert.deepEqual(
    list.rows.map((row) => row.id),
    ["both", "overdue", "red", "inactive"]
  );
  assert.deepEqual(
    list.rows.map((row) => row.level),
    ["danger", "danger", "warn", "warn"]
  );
  assert.equal(list.total, 4);
  assert.equal(list.gone, 1);
});

test("buildRiskList: не больше лимита, total — все в риске", () => {
  const many = Array.from({ length: RISK_LIST_LIMIT + 5 }, (_, index) =>
    student({ id: `s${index}`, name: `Ученик ${index}`, lastActiveAt: daysAgo(15 + index) })
  );
  const list = buildRiskList(many, NOW);

  assert.equal(list.rows.length, RISK_LIST_LIMIT);
  assert.equal(list.total, RISK_LIST_LIMIT + 5);
  // Дольше без активности — выше.
  assert.equal(list.rows[0].id, `s${RISK_LIST_LIMIT + 4}`);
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

test("buildRiskList: новички без активности — отдельной группой, не в риске (QA 10.12.2026)", () => {
  const list = buildRiskList(
    [
      student({ id: "new2", name: "Борис", lastActiveAt: null, createdAt: daysAgo(2) }),
      student({ id: "new5", name: "Анна", lastActiveAt: null, createdAt: daysAgo(5) }),
      student({ id: "old", name: "Не начал", lastActiveAt: null, createdAt: daysAgo(20) }),
      // Новичок с просрочкой — уже в риске, не в группе новичков.
      student({ id: "newOverdue", name: "Просрочил", lastActiveAt: null, createdAt: daysAgo(3), overdueDeadlines: [daysAgo(1)] }),
      student({ id: "active", name: "Занимается", createdAt: daysAgo(3) })
    ],
    NOW
  );

  assert.deepEqual(list.rows.map((row) => row.id), ["newOverdue", "old"]);
  assert.deepEqual(list.newcomers.map((row) => row.id), ["new5", "new2"]);
  assert.equal(list.newcomersTotal, 2);
  assert.equal(isIdleNewcomer(student({ lastActiveAt: null, createdAt: daysAgo(13) }), NOW), true);
  assert.equal(isIdleNewcomer(student({ lastActiveAt: null, createdAt: daysAgo(15) }), NOW), false);
});

test("describeNewcomer и collapseFinalDot", () => {
  const context = { now: NOW, locale: "ru" as const, zone: SCHOOL_ZONE, texts: ru.risk.reasons };

  assert.equal(describeNewcomer({ id: "a", name: "А", createdAt: NOW }, context), "аккаунт создан сегодня");
  assert.equal(describeNewcomer({ id: "a", name: "А", createdAt: daysAgo(3) }, context), "аккаунт создан 3 дня назад");
  assert.equal(
    describeNewcomer({ id: "a", name: "A", createdAt: daysAgo(1) }, { ...context, locale: "en" as const, texts: en.risk.reasons }),
    "account created 1 day ago"
  );
  assert.equal(collapseFinalDot("с 30 днями до них: вс, 11 окт. — вт, 10 нояб.."), "с 30 днями до них: вс, 11 окт. — вт, 10 нояб.");
  assert.equal(collapseFinalDot("до 10 ноября."), "до 10 ноября.");
});

test("summarizeHeldLessons: идущие сейчас занятия и их ведущие (QA 10.12.2026)", () => {
  const ranges = statsRanges("week", NOW);
  const summary = summarizeHeldLessons(
    [
      lesson({ id: "live-1", startsAt: new Date(NOW.getTime() - 10 * 60_000), durationMinutes: 60, coTeacherIds: ["t2"] }),
      // Завершено досрочно — уже не идёт.
      lesson({ startsAt: new Date(NOW.getTime() - 10 * 60_000), durationMinutes: 60, finishedAt: new Date(NOW.getTime() - 60_000) }),
      // Без учеников «идущим» не считается.
      lesson({ startsAt: new Date(NOW.getTime() - 10 * 60_000), durationMinutes: 60, participants: 0, teacherId: "t3" })
    ],
    ranges,
    new Set(["t1", "t2", "t3"]),
    NOW.getTime()
  );

  assert.equal(summary.live, 1);
  assert.deepEqual([...summary.liveLeaders].sort(), ["t1", "t2"]);
  assert.deepEqual(summary.liveLessonIds, ["live-1"]);
});

test("statsJournalHref: журнал за тот же период, что и статистика", () => {
  assert.equal(statsJournalHref("week", { actor: "t1" }), "/developer/panel/journal?actor=t1");
  assert.equal(statsJournalHref("30d", { actor: "t1" }), "/developer/panel/journal?actor=t1&days=30");
  assert.equal(statsJournalHref("30d", { section: "ai" }), "/developer/panel/journal?section=ai&days=30");
  assert.equal(statsJournalHref("week"), "/developer/panel/journal");
});
