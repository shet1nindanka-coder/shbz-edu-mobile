// Ported 1:1 from the site (lib/platform-statistics.ts) — only the imports differ. Re-port instead of
// hand-editing; anything the app changes on purpose is marked [MOBILE]:
// - `statsRanges`: the Monday is the Moscow Monday (`mondayOf` of ./week-buckets) and both bounds of the
//   previous week are `mskAddDays(…, −7)` — the site's `setDate(−7)` in the process zone (TZ=Europe/Moscow,
//   no DST), so the result does not depend on the device zone (93-sync-developer §3.6);
// - the reader's zone is a `DisplayZone` (`zone`), not an IANA name (`timeZone`), and the «22 нояб.» of
//   `describeRiskReason` comes from the `dates.ts` tables (`formatInZone(…, "dayMonthShort")`) instead of `Intl`;
// - `statsJournalHref` is kept for parity (its query is built by hand); screens navigate with
//   `statsJournalTarget` (src/screens/stats/logic.ts), built by the same rule.
// Area-only file of the statistics (94 R27): the mock member `stats` and `src/screens/stats` use it.
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { formatInZone } from "./dates";
import { deriveScheduledLessonStatus } from "./lesson-status";
import { mskAddDays } from "./moscow-time";
import { STUDENT_INACTIVE_DAYS } from "./student-list";
import { zonedDayNumber, type DisplayZone } from "./time-zone";
import { mondayOf } from "./week-buckets";

/*
 * Статистика разработчика (/developer/panel/statistics) — правила подсчёта без базы и сети.
 * Заменила прежнюю статистику целиком (решение владельца 10.12.2026: «непонятная, неудобная»).
 * Три блока, в порядке важности для владельца:
 *  1. Пульс платформы — четыре числа за период с разницей к прошлому такому же отрезку
 *     (сводные карточки с трендом, как в Stripe Dashboard и Plausible);
 *  2. Учителя — таблица людей с сортировкой по главному числу (как Linear Insights / GitHub Insights);
 *  3. Ученики в риске — короткая очередь «кому написать», самые срочные сверху
 *     (как очереди «требует внимания» в Intercom и Zendesk).
 * Чтение базы — lib/platform-statistics-data.ts, тесты — tests/platform-statistics.test.ts.
 *
 * Границы недель и суток — правила, поэтому в поясе процесса (TZ=Europe/Moscow, как стрики
 * и lib/week-buckets.ts). Дни «N дней назад» в подписях — в поясе читателя (zonedDayNumber).
 */

const DAY_MS = 24 * 60 * 60_000;

/* ── Период ──────────────────────────────────────────────────────────────── */

/** week — календарная неделя с понедельника; 30d — последние 30 дней. */
export type StatsPeriod = "week" | "30d";

export const STATS_PERIODS: readonly StatsPeriod[] = ["week", "30d"];

export function parseStatsPeriod(value: unknown): StatsPeriod {
  return value === "30d" ? "30d" : "week";
}

/** Полуинтервал [from, to). */
export type TimeRange = { from: Date; to: Date };

export type StatsRanges = { current: TimeRange; previous: TimeRange };

/**
 * Текущий отрезок и тот, с которым он сравнивается. Неделя ещё не кончилась, поэтому сравнивать её
 * с целой прошлой неделей нечестно (в понедельник утром всё было бы «−90 %»): прошлая неделя берётся
 * тем же отрезком — с понедельника до того же дня и часа, как «vs previous period» в Stripe.
 */
export function statsRanges(period: StatsPeriod, now: Date): StatsRanges {
  if (period === "30d") {
    const from = new Date(now.getTime() - 30 * DAY_MS);

    return { current: { from, to: now }, previous: { from: new Date(now.getTime() - 60 * DAY_MS), to: from } };
  }

  const monday = mondayOf(now);
  // [MOBILE] Moscow calendar days (no DST): «the same day and hour a week ago» is exactly 7 × 24 h earlier.
  const previousMonday = mskAddDays(monday, -7);
  // Тот же день и час неделю назад — по местному календарю, а не «минус 7×24 часа».
  const sameMomentLastWeek = mskAddDays(now, -7);

  return { current: { from: monday, to: now }, previous: { from: previousMonday, to: sameMomentLastWeek } };
}

export function inRange(value: Date | null | undefined, range: TimeRange): boolean {
  if (!value) {
    return false;
  }

  const time = value.getTime();

  return time >= range.from.getTime() && time < range.to.getTime();
}

/* ── Тренд ───────────────────────────────────────────────────────────────── */

export type Trend = { current: number; previous: number; delta: number; direction: "up" | "down" | "same" };

export function trendOf(current: number, previous: number): Trend {
  const delta = current - previous;

  return { current, previous, delta, direction: delta > 0 ? "up" : delta < 0 ? "down" : "same" };
}

/* ── Занятия ─────────────────────────────────────────────────────────────── */

export type StatsLessonInput = {
  /** id занятия — для ссылки «сейчас идёт» на доску; в подсчётах не участвует. */
  id?: string;
  teacherId: string | null;
  coTeacherIds: readonly string[];
  isOpen: boolean;
  startsAt: Date | null;
  durationMinutes: number;
  status: string;
  finishedAt: Date | null;
  participants: number;
};

/** Когда занятие было: по расписанию, а у старых уроков без времени — момент завершения. */
export function lessonMoment(lesson: Pick<StatsLessonInput, "startsAt" | "finishedAt">): Date | null {
  return lesson.startsAt ?? lesson.finishedAt;
}

/**
 * «Проведено» — по расписанию (время вышло или учитель завершил раньше), а не по метке FINISHED:
 * её ставит ленивое закрытие итогов и не для каждого урока. Занятие без учеников (открытое, на
 * которое никто не записался) проведённым не считается — проводить было не с кем.
 */
export function isHeldLesson(lesson: StatsLessonInput, range: TimeRange, now: number): boolean {
  return (
    lesson.participants > 0 &&
    inRange(lessonMoment(lesson), range) &&
    deriveScheduledLessonStatus(lesson, now) === "FINISHED"
  );
}

/** Идёт сейчас: по расписанию (досрочно завершённое — уже нет) и с учениками. */
export function isLiveLesson(lesson: StatsLessonInput, now: number): boolean {
  return lesson.participants > 0 && deriveScheduledLessonStatus(lesson, now) === "ACTIVE";
}

/**
 * Журнал действий за тот же отрезок, что и статистика: «Эта неделя» — 7 дней, «30 дней» — 30
 * (QA 10.12.2026: из статистики за 30 дней журнал открывался «за неделю», и числа не сходились).
 */
export function statsJournalHref(period: StatsPeriod, filters: { actor?: string; section?: string } = {}): string {
  // [MOBILE] The query is built by hand (React Native's URL polyfill is incomplete); same order and encoding.
  const query: string[] = [];

  if (filters.section) query.push(`section=${encodeURIComponent(filters.section)}`);
  if (filters.actor) query.push(`actor=${encodeURIComponent(filters.actor)}`);
  if (period === "30d") query.push("days=30");

  const suffix = query.join("&");

  return suffix ? `/developer/panel/journal?${suffix}` : "/developer/panel/journal";
}

/** Ведущие занятия: основной и соведущие, без повторов. */
export function lessonLeaderIds(lesson: Pick<StatsLessonInput, "teacherId" | "coTeacherIds">): string[] {
  return Array.from(new Set([...(lesson.teacherId ? [lesson.teacherId] : []), ...lesson.coTeacherIds]));
}

export type HeldLessonsSummary = {
  current: number;
  previous: number;
  /** Из проведённых в текущем отрезке — открытые занятия. */
  currentOpen: number;
  /** Проведено в текущем отрезке по ведущим (занятие идёт в зачёт каждому ведущему). */
  byLeader: Map<string, number>;
  /** Проведено в текущем отрезке без ведущего-учителя: вёл разработчик или ведущий удалён. */
  withoutTeacher: number;
  /** Идут сейчас по расписанию (с учениками) — «что сегодня» в пульсе (QA 10.12.2026). */
  live: number;
  /** Учителя, которые ведут идущее сейчас занятие (основной или соведущий). */
  liveLeaders: Set<string>;
  /** id идущих сейчас занятий: «сейчас идёт» ведёт на их доски (QA 10.12.2026). */
  liveLessonIds: string[];
};

export function summarizeHeldLessons(
  lessons: readonly StatsLessonInput[],
  ranges: StatsRanges,
  teacherIds: ReadonlySet<string>,
  now: number
): HeldLessonsSummary {
  const byLeader = new Map<string, number>();
  let current = 0;
  let previous = 0;
  let currentOpen = 0;
  let withoutTeacher = 0;
  let live = 0;
  const liveLeaders = new Set<string>();
  const liveLessonIds: string[] = [];

  for (const lesson of lessons) {
    if (isLiveLesson(lesson, now)) {
      live += 1;

      if (lesson.id) {
        liveLessonIds.push(lesson.id);
      }

      lessonLeaderIds(lesson)
        .filter((id) => teacherIds.has(id))
        .forEach((id) => liveLeaders.add(id));
    }

    if (isHeldLesson(lesson, ranges.previous, now)) {
      previous += 1;
    }

    if (!isHeldLesson(lesson, ranges.current, now)) {
      continue;
    }

    current += 1;
    currentOpen += lesson.isOpen ? 1 : 0;

    const leaders = lessonLeaderIds(lesson).filter((id) => teacherIds.has(id));

    if (leaders.length === 0) {
      withoutTeacher += 1;
    }

    for (const leaderId of leaders) {
      byLeader.set(leaderId, (byLeader.get(leaderId) ?? 0) + 1);
    }
  }

  return { current, previous, currentOpen, byLeader, withoutTeacher, live, liveLeaders, liveLessonIds };
}

/* ── Учителя ─────────────────────────────────────────────────────────────── */

export type TeacherSort = "lessons" | "homework" | "checked" | "calls" | "students" | "active";

export const TEACHER_SORTS: readonly TeacherSort[] = ["lessons", "homework", "checked", "calls", "students", "active"];

/** Главное число таблицы — проведённые занятия; остальные колонки выбираются в заголовке. */
export function parseTeacherSort(value: unknown): TeacherSort {
  return TEACHER_SORTS.includes(value as TeacherSort) ? (value as TeacherSort) : "lessons";
}

export type TeacherStatsRow = {
  id: string;
  name: string;
  lessonsHeld: number;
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
  lessonsHeld: ReadonlyMap<string, number>;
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
    lessonsHeld: input.lessonsHeld.get(teacher.id) ?? 0,
    homeworkIssued: input.homeworkIssued.get(teacher.id) ?? 0,
    homeworkChecked: input.homeworkChecked.get(teacher.id) ?? 0,
    calls: input.calls.get(teacher.id) ?? 0,
    students: studentsByTeacher.get(teacher.id)?.size ?? 0,
    lastActiveAt: lastActive.get(teacher.id) ?? null
  }));
}

function sortValue(row: TeacherStatsRow, sort: TeacherSort): number {
  switch (sort) {
    case "homework":
      return row.homeworkIssued;
    case "checked":
      return row.homeworkChecked;
    case "calls":
      return row.calls;
    case "students":
      return row.students;
    case "active":
      return row.lastActiveAt ? row.lastActiveAt.getTime() : Number.NEGATIVE_INFINITY;
    default:
      return row.lessonsHeld;
  }
}

/** За период учитель ничего не сделал: ни занятий, ни ДЗ, ни проверок, ни звонков. */
export function isIdleTeacher(row: TeacherStatsRow): boolean {
  return row.lessonsHeld + row.homeworkIssued + row.homeworkChecked + row.calls === 0;
}

/** По выбранному числу, больше — выше; при равенстве — по занятиям, потом по имени. */
export function sortTeacherRows(rows: readonly TeacherStatsRow[], sort: TeacherSort): TeacherStatsRow[] {
  return [...rows].sort(
    (left, right) =>
      sortValue(right, sort) - sortValue(left, sort) ||
      right.lessonsHeld - left.lessonsHeld ||
      left.name.localeCompare(right.name, "ru")
  );
}

/* ── Ученики в риске ─────────────────────────────────────────────────────── */

/** «Пропал» — нет активности дольше этого (то же окно, что фильтр «давно не занимался» в списках). */
export const RISK_INACTIVE_DAYS = STUDENT_INACTIVE_DAYS;
/**
 * Дальше — «ушёл»: такие ученики в список не попадают, если других причин нет (их число — строкой
 * под списком). Вернуть того, кто пропал на пару недель, можно сейчас; полгода тишины — уже не риск.
 */
export const RISK_GONE_DAYS = 60;
/** Просроченное ДЗ — срок прошёл не раньше этого: старые хвосты не срочные. */
export const RISK_OVERDUE_WINDOW_DAYS = 30;
/** «Много не решено» — за последние две недели: не меньше RISK_RED_MIN и не меньше половины отметок. */
export const RISK_RED_WINDOW_DAYS = 14;
export const RISK_RED_MIN = 3;
export const RISK_LIST_LIMIT = 15;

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

export type RiskLevel = "danger" | "warn";

export type RiskRow = { id: string; name: string; reasons: RiskReason[]; urgency: number; level: RiskLevel };

/** Новичок без активности: аккаунт моложе RISK_INACTIVE_DAYS, судить о пропаже рано. */
export type RiskNewcomer = { id: string; name: string; createdAt: Date };

export type RiskList = {
  rows: RiskRow[];
  /** Всего учеников в риске (строк могло быть больше лимита). */
  total: number;
  /** Не занимались дольше RISK_GONE_DAYS и других причин нет — в список не попали. */
  gone: number;
  /**
   * Новички, которые ещё не начинали: в риск не попадают (рано), но видны отдельной группой
   * под списком — иначе «занимались 4 из 13» и «в риске 1» не сходились, и было непонятно, где
   * остальные (QA 10.12.2026). Сначала самые давние; не больше лимита списка.
   */
  newcomers: RiskNewcomer[];
  newcomersTotal: number;
};

/** Новичок, который ещё не начинал: активности не было, а аккаунту меньше RISK_INACTIVE_DAYS. */
export function isIdleNewcomer(student: RiskStudentInput, now: Date): boolean {
  return (
    student.lastActiveAt === null &&
    student.overdueDeadlines.length === 0 &&
    student.recentMarked === 0 &&
    student.createdAt.getTime() >= now.getTime() - RISK_INACTIVE_DAYS * DAY_MS
  );
}

/** Причины в порядке важности: просрочка, «не решено», пропажа. Пусто — ученик не в риске. */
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

function daysBetween(from: Date, nowMs: number) {
  return Math.max(0, Math.floor((nowMs - from.getTime()) / DAY_MS));
}

/**
 * Насколько срочно: просрочка важнее серии «не решено», та — важнее пропажи; внутри — чем больше
 * и дольше, тем выше. Причины складываются: у кого их несколько, тот выше.
 */
export function riskUrgency(reasons: readonly RiskReason[], now: Date): number {
  const nowMs = now.getTime();

  return reasons.reduce((sum, reason) => {
    switch (reason.kind) {
      case "overdue":
        return sum + 300 + Math.min(reason.count, 9) * 10 + Math.min(daysBetween(reason.oldestDeadline, nowMs), 30);
      case "notSolved":
        return sum + 200 + Math.min(reason.red, 50);
      case "inactive":
        return sum + 100 + (reason.since ? Math.min(daysBetween(reason.since, nowMs), RISK_GONE_DAYS) : RISK_GONE_DAYS);
      default:
        return sum + 100 + Math.min(daysBetween(reason.createdAt, nowMs), RISK_GONE_DAYS);
    }
  }, 0);
}

function isGoneOnly(reasons: readonly RiskReason[]) {
  return reasons.length === 1 && reasons[0].kind === "inactive" && reasons[0].since === null;
}

export function buildRiskList(students: readonly RiskStudentInput[], now: Date, limit = RISK_LIST_LIMIT): RiskList {
  let gone = 0;
  const rows: RiskRow[] = [];
  const newcomers: RiskNewcomer[] = [];

  for (const student of students) {
    const reasons = riskReasons(student, now);

    if (reasons.length === 0) {
      if (isIdleNewcomer(student, now)) {
        newcomers.push({ id: student.id, name: student.name, createdAt: student.createdAt });
      }

      continue;
    }

    if (isGoneOnly(reasons)) {
      gone += 1;
      continue;
    }

    rows.push({
      id: student.id,
      name: student.name,
      reasons,
      urgency: riskUrgency(reasons, now),
      level: reasons.length > 1 || reasons[0].kind === "overdue" ? "danger" : "warn"
    });
  }

  rows.sort((left, right) => right.urgency - left.urgency || left.name.localeCompare(right.name, "ru"));
  newcomers.sort(
    (left, right) => left.createdAt.getTime() - right.createdAt.getTime() || left.name.localeCompare(right.name, "ru")
  );

  return {
    rows: rows.slice(0, limit),
    total: rows.length,
    gone,
    newcomers: newcomers.slice(0, limit),
    newcomersTotal: newcomers.length
  };
}

/* ── Подписи ─────────────────────────────────────────────────────────────── */

export type StatisticsTexts = Dictionary["planner"]["statistics"];

/** «+3 к прошлой неделе (было 9)», «−2 …», «как на прошлой неделе». */
export function describeTrend(trend: Trend, period: StatsPeriod, texts: StatisticsTexts): string {
  const copy = texts.periods[period];

  if (trend.direction === "same") {
    return copy.same;
  }

  return format(trend.direction === "up" ? texts.trend.up : texts.trend.down, {
    n: Math.abs(trend.delta),
    comparison: copy.comparison,
    previous: trend.previous
  });
}

/** Календарные дни между датой и «сейчас» в поясе читателя. */
function zonedDaysAgo(value: Date, now: Date, zone: DisplayZone) {
  return Math.max(0, zonedDayNumber(now, zone) - zonedDayNumber(value, zone));
}

/** [MOBILE] The reader's zone is a `DisplayZone` (the site passes an IANA `timeZone`). */
export type RiskTextContext = { now: Date; locale: Locale; zone: DisplayZone; texts: StatisticsTexts["risk"]["reasons"] };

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

/** «аккаунт создан 3 дня назад» / «сегодня» — подпись новичка, который ещё не начинал. */
export function describeNewcomer(newcomer: RiskNewcomer, context: RiskTextContext): string {
  const days = zonedDaysAgo(newcomer.createdAt, context.now, context.zone);

  return days === 0 ? context.texts.createdToday : plural(context.locale, days, context.texts.createdForms);
}

/**
 * Точка в конце фразы после сокращения: «— вт, 10 нояб..» → «— вт, 10 нояб.». Месяц в русском
 * кратком формате уже кончается точкой (QA 10.12.2026).
 */
export function collapseFinalDot(text: string): string {
  return text.replace(/\.\.$/u, ".");
}
