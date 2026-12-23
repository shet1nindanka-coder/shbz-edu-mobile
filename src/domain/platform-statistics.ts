// Ported 1:1 from the site (lib/platform-statistics.ts) — only the imports differ. Re-port instead of
// hand-editing; anything the app changes on purpose is marked [MOBILE]:
// - the reader's zone is a `DisplayZone` (`zone`), not an IANA name (`timeZone`), and the «22 нояб.» of
//   `describeRiskReason` comes from the `dates.ts` tables (`formatInZone(…, "dayMonthShort")`) instead of `Intl`;
// - `statsJournalHref` is kept for parity (its query is built by hand); screens navigate with a `NavTarget` built
//   by the same rule.
// Area-only file of the statistics (96 R41): imported by path. The period and the trend live in ./stats-period.
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { formatInZone } from "./dates";
import type { Trend } from "./stats-period";
import { STUDENT_INACTIVE_DAYS } from "./student-list";
import { zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * Статистика разработчика (/developer/panel/statistics) — общие правила страницы. Третья версия
 * (решения владельца 21.12.2026): сверху часы занятий учителей с выгрузкой в Excel
 * (lib/teacher-hours.ts), под ними прогресс учеников по темам (lib/topic-progress.ts), ниже
 * компактно работа учителей (ДЗ, проверки, звонки), внизу строкой ИИ и банк. Период — одно меню
 * на страницу (lib/stats-period.ts).
 *
 * Здесь — работа учителей, причины «требует внимания» (бывший список «Ученики в риске», теперь
 * метки в строках прогресса) и подписи трендов. Чтение — lib/platform-statistics-data.ts,
 * тесты — tests/platform-statistics.test.ts.
 */

const DAY_MS = 24 * 60 * 60_000;

/* ── Работа учителей ─────────────────────────────────────────────────────── */

export type TeacherSort = "homework" | "checked" | "calls" | "students" | "active";

export const TEACHER_SORTS: readonly TeacherSort[] = ["homework", "checked", "calls", "students", "active"];

/** Главное число таблицы — выданные ДЗ; остальные колонки выбираются в заголовке (?sort=). */
export function parseTeacherSort(value: unknown): TeacherSort {
  return TEACHER_SORTS.includes(value as TeacherSort) ? (value as TeacherSort) : "homework";
}

export type TeacherStatsRow = {
  id: string;
  name: string;
  homeworkIssued: number;
  homeworkChecked: number;
  /** Звонки родителям за период (любой исход). */
  calls: number;
  /** Избранные плюс ученики его занятий (за период и на неделю вперёд), без повторов. */
  students: number;
  /** Последнее действие на платформе (вход, выдача ДЗ, звонок, запись в журнале); null — не было. */
  lastActiveAt: Date | null;
};

export function buildTeacherRows(input: {
  teachers: readonly { id: string; name: string }[];
  homeworkIssued: ReadonlyMap<string, number>;
  homeworkChecked: ReadonlyMap<string, number>;
  calls: ReadonlyMap<string, number>;
  /** Пары «учитель — ученик»: избранные и ученики занятий; повторы допустимы. */
  studentPairs: readonly { teacherId: string; studentId: string }[];
  /** Отметки времени действий учителя из разных таблиц: берётся самая поздняя. */
  activity: readonly { teacherId: string | null; at: Date | null }[];
}): TeacherStatsRow[] {
  const studentsByTeacher = new Map<string, Set<string>>();

  for (const { teacherId, studentId } of input.studentPairs) {
    const set = studentsByTeacher.get(teacherId) ?? new Set<string>();
    set.add(studentId);
    studentsByTeacher.set(teacherId, set);
  }

  const lastActive = new Map<string, Date>();

  for (const { teacherId, at } of input.activity) {
    if (!teacherId || !at) {
      continue;
    }

    const current = lastActive.get(teacherId);

    if (!current || at.getTime() > current.getTime()) {
      lastActive.set(teacherId, at);
    }
  }

  return input.teachers.map((teacher) => ({
    id: teacher.id,
    name: teacher.name,
    homeworkIssued: input.homeworkIssued.get(teacher.id) ?? 0,
    homeworkChecked: input.homeworkChecked.get(teacher.id) ?? 0,
    calls: input.calls.get(teacher.id) ?? 0,
    students: studentsByTeacher.get(teacher.id)?.size ?? 0,
    lastActiveAt: lastActive.get(teacher.id) ?? null
  }));
}

function sortValue(row: TeacherStatsRow, sort: TeacherSort): number {
  switch (sort) {
    case "checked":
      return row.homeworkChecked;
    case "calls":
      return row.calls;
    case "students":
      return row.students;
    case "active":
      return row.lastActiveAt ? row.lastActiveAt.getTime() : Number.NEGATIVE_INFINITY;
    default:
      return row.homeworkIssued;
  }
}

/** За период учитель ничего не сделал: ни ДЗ, ни проверок, ни звонков (часы — в своём блоке). */
export function isIdleTeacher(row: TeacherStatsRow): boolean {
  return row.homeworkIssued + row.homeworkChecked + row.calls === 0;
}

function workTotal(row: TeacherStatsRow) {
  return row.homeworkIssued + row.homeworkChecked + row.calls;
}

/** По выбранному числу, больше — выше; при равенстве — по всей работе, потом по имени. */
export function sortTeacherRows(rows: readonly TeacherStatsRow[], sort: TeacherSort): TeacherStatsRow[] {
  return [...rows].sort(
    (left, right) =>
      sortValue(right, sort) - sortValue(left, sort) ||
      workTotal(right) - workTotal(left) ||
      left.name.localeCompare(right.name, "ru")
  );
}

/* ── Требует внимания ────────────────────────────────────────────────────── */

/** «Пропал» — нет активности дольше этого (то же окно, что фильтр «давно не занимался» в списках). */
export const RISK_INACTIVE_DAYS = STUDENT_INACTIVE_DAYS;
/**
 * Дальше — «ушёл»: метка остаётся в строке, но в «Требуют внимания» такой ученик без других
 * причин не попадает. Вернуть того, кто пропал на пару недель, можно сейчас; полгода тишины — уже нет.
 */
export const RISK_GONE_DAYS = 60;
/** Просроченное ДЗ — срок прошёл не раньше этого: старые хвосты не срочные. */
export const RISK_OVERDUE_WINDOW_DAYS = 30;
/** «Много не решено» — за последние две недели: не меньше RISK_RED_MIN и не меньше половины отметок. */
export const RISK_RED_WINDOW_DAYS = 14;
export const RISK_RED_MIN = 3;

export type RiskStudentInput = {
  id: string;
  name: string;
  createdAt: Date;
  /** Последняя активность за последние RISK_GONE_DAYS дней; null — не было. */
  lastActiveAt: Date | null;
  /** Сроки незакрытых ДЗ, просроченных за последние RISK_OVERDUE_WINDOW_DAYS дней. */
  overdueDeadlines: readonly Date[];
  /** Номера, чей статус менялся за RISK_RED_WINDOW_DAYS: сколько всего и сколько сейчас «не решено». */
  recentMarked: number;
  recentRed: number;
};

export type RiskReason =
  | { kind: "overdue"; count: number; oldestDeadline: Date }
  | { kind: "notSolved"; red: number; marked: number }
  /** since — последняя активность; null — не было дольше RISK_GONE_DAYS. */
  | { kind: "inactive"; since: Date | null }
  | { kind: "neverStarted"; createdAt: Date };

/** Новичок, который ещё не начинал: активности не было, а аккаунту меньше RISK_INACTIVE_DAYS. */
export function isIdleNewcomer(student: RiskStudentInput, now: Date): boolean {
  return (
    student.lastActiveAt === null &&
    student.overdueDeadlines.length === 0 &&
    student.recentMarked === 0 &&
    student.createdAt.getTime() >= now.getTime() - RISK_INACTIVE_DAYS * DAY_MS
  );
}

/** Причины в порядке важности: просрочка, «не решено», пропажа. Пусто — повода нет. */
export function riskReasons(student: RiskStudentInput, now: Date): RiskReason[] {
  const nowMs = now.getTime();
  const reasons: RiskReason[] = [];

  if (student.overdueDeadlines.length > 0) {
    const oldestDeadline = student.overdueDeadlines.reduce((oldest, deadline) =>
      deadline.getTime() < oldest.getTime() ? deadline : oldest
    );

    reasons.push({ kind: "overdue", count: student.overdueDeadlines.length, oldestDeadline });
  }

  if (student.recentRed >= RISK_RED_MIN && student.recentRed * 2 >= student.recentMarked) {
    reasons.push({ kind: "notSolved", red: student.recentRed, marked: Math.max(student.recentMarked, student.recentRed) });
  }

  const inactiveSince = nowMs - RISK_INACTIVE_DAYS * DAY_MS;

  if (student.lastActiveAt) {
    if (student.lastActiveAt.getTime() < inactiveSince) {
      reasons.push({ kind: "inactive", since: student.lastActiveAt });
    }
  } else if (student.createdAt.getTime() < nowMs - RISK_GONE_DAYS * DAY_MS) {
    reasons.push({ kind: "inactive", since: null });
  } else if (student.createdAt.getTime() < inactiveSince) {
    // Аккаунт заведён две недели назад и больше, а заниматься ученик так и не начал.
    reasons.push({ kind: "neverStarted", createdAt: student.createdAt });
  }

  return reasons;
}

/* ── Подписи ─────────────────────────────────────────────────────────────── */

export type StatisticsTexts = Dictionary["planner"]["statistics"];

/**
 * «+3 · было 9», «−2 · было 6», «без изменений». С чем сравниваем, сказано один раз в строке периода
 * под заголовком — у каждого числа это не повторяется (текста меньше, просьба владельца 21.12.2026).
 * value — как показать число («2 ч 30 мин» у часов); по умолчанию как есть.
 */
export function describeTrend(trend: Trend, texts: StatisticsTexts, value: (amount: number) => string = String): string {
  if (trend.direction === "same") {
    return texts.trend.same;
  }

  return format(trend.direction === "up" ? texts.trend.up : texts.trend.down, {
    n: value(Math.abs(trend.delta)),
    previous: value(trend.previous)
  });
}

/**
 * Насколько срочно: просрочка важнее серии «не решено», та — важнее пропажи; внутри — чем больше
 * и дольше, тем выше. Причины складываются: у кого их несколько, тот выше в «Требуют внимания».
 */
export function riskUrgency(reasons: readonly RiskReason[], now: Date): number {
  const nowMs = now.getTime();
  const days = (from: Date) => Math.max(0, Math.floor((nowMs - from.getTime()) / DAY_MS));

  return reasons.reduce((sum, reason) => {
    switch (reason.kind) {
      case "overdue":
        return sum + 300 + Math.min(reason.count, 9) * 10 + Math.min(days(reason.oldestDeadline), 30);
      case "notSolved":
        return sum + 200 + Math.min(reason.red, 50);
      case "inactive":
        return sum + 100 + (reason.since ? Math.min(days(reason.since), RISK_GONE_DAYS) : RISK_GONE_DAYS);
      default:
        return sum + 100 + Math.min(days(reason.createdAt), RISK_GONE_DAYS);
    }
  }, 0);
}

export type RiskChipTexts = StatisticsTexts["progress"]["chips"];

/** Короткая метка причины в строке ученика: «просрочено 1 ДЗ», «не занимается 19 дней». Подробно — в подсказке. */
export function riskChipLabel(reason: RiskReason, context: { now: Date; locale: Locale; zone: DisplayZone; texts: RiskChipTexts }): string {
  const { now, locale, zone, texts } = context;

  switch (reason.kind) {
    case "overdue":
      return plural(locale, reason.count, texts.overdueForms);
    case "notSolved":
      return texts.notSolved;
    case "inactive":
      return reason.since ? plural(locale, zonedDaysAgo(reason.since, now, zone), texts.inactiveForms) : texts.inactiveLong;
    default:
      return texts.neverStarted;
  }
}

/** Календарные дни между датой и «сейчас» в поясе читателя. */
function zonedDaysAgo(value: Date, now: Date, zone: DisplayZone) {
  return Math.max(0, zonedDayNumber(now, zone) - zonedDayNumber(value, zone));
}

export type RiskReasonTexts = StatisticsTexts["risk"]["reasons"];

/** [MOBILE] The reader's zone is a `DisplayZone` (the site passes an IANA `timeZone`). */
export type RiskTextContext = { now: Date; locale: Locale; zone: DisplayZone; texts: RiskReasonTexts };

/** Причина словами: «просрочено 2 ДЗ · срок прошёл 9 дней назад», «без активности 18 дней · последний раз 21 нояб.». */
export function describeRiskReason(reason: RiskReason, context: RiskTextContext): string {
  const { now, locale, zone, texts } = context;

  switch (reason.kind) {
    case "overdue": {
      const days = zonedDaysAgo(reason.oldestDeadline, now, zone);
      const since = days === 0 ? texts.overdueToday : plural(locale, days, texts.overdueSinceForms);

      return `${plural(locale, reason.count, texts.overdueForms)} · ${since}`;
    }
    case "notSolved":
      return format(texts.notSolved, { red: reason.red, marked: reason.marked, days: RISK_RED_WINDOW_DAYS });
    case "inactive": {
      if (!reason.since) {
        return format(texts.inactiveLong, { n: RISK_GONE_DAYS });
      }

      // [MOBILE] `{ day: "numeric", month: "short" }` from the dates.ts tables, not `Intl`.
      const date = formatInZone(reason.since, "dayMonthShort", locale, zone) ?? "";

      return `${plural(locale, zonedDaysAgo(reason.since, now, zone), texts.inactiveForms)} · ${format(texts.lastSeen, { date })}`;
    }
    default:
      return plural(locale, zonedDaysAgo(reason.createdAt, now, zone), texts.neverStartedForms);
  }
}

/** «аккаунт создан 3 дня назад» / «сегодня» — подпись ученика, который ещё не начинал. */
export function describeAccountAge(createdAt: Date, context: RiskTextContext): string {
  const days = zonedDaysAgo(createdAt, context.now, context.zone);

  return days === 0 ? context.texts.createdToday : plural(context.locale, days, context.texts.createdForms);
}

/** Журнал действий за дни периода: из имени учителя — его действия (QA 10.12.2026). */
export function statsJournalHref(days: number, filters: { actor?: string; section?: string } = {}): string {
  // [MOBILE] The query is built by hand (React Native's URL polyfill is incomplete); same order and encoding.
  const query: string[] = [];

  if (filters.section) query.push(`section=${encodeURIComponent(filters.section)}`);
  if (filters.actor) query.push(`actor=${encodeURIComponent(filters.actor)}`);
  // 7 — значение журнала по умолчанию, его в адрес не пишем.
  if (days !== 7) query.push(`days=${days}`);

  const suffix = query.join("&");

  return suffix ? `/developer/panel/journal?${suffix}` : "/developer/panel/journal";
}

/**
 * Точка после сокращения: «1–30 нояб.. Сравниваем…» → «1–30 нояб. Сравниваем…». Месяц в русском
 * кратком формате уже кончается точкой, а шаблон фразы ставит свою (QA 10.12.2026). Многоточие не трогаем.
 */
export function collapseFinalDot(text: string): string {
  return text.replace(/(?<!\.)\.\.(?!\.)/gu, ".");
}
