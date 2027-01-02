// Ported 1:1 from the site (lib/schedule-address.ts). Re-port instead of hand-editing; anything the app changes on
// purpose is marked [MOBILE]: a `DisplayZone` replaces the IANA zone name, calendar arithmetic does not depend on the
// machine's zone, and the query is built by hand (the URLSearchParams of React Native is not a full one).
import { LESSON_LIST_MAX, LESSON_LIST_STEP } from "./lesson-list";
import { parseDayKey } from "./moscow-time";
import { calendarKeyTarget, dayKeyOf } from "./schedule-view";
import { zonedDayKey, zonedDayStart, type DisplayZone } from "./time-zone";

/*
 * Расписание разработчика — занятия всей платформы: при 300 учениках это десятки в день и тысячи в
 * месяц, целиком на страницу они не помещаются. Поэтому показанный месяц и выбранный день стоят в
 * адресе (?day=2026-12-25&month=2026-11), а сервер отдаёт числа по дням месяца, занятия одного дня и
 * порцию ближайших. У учителя и ученика занятий мало: их календарь переключается без сервера.
 * Чистые правила, тесты — tests/schedule-address.test.ts; чтение базы — lib/open-lessons-data.ts.
 */

export type ScheduleMonth = { year: number; monthIndex: number };

export type ScheduleAddress = {
  month: ScheduleMonth;
  /** Выбранный день «ГГГГ-ММ-ДД». */
  dayKey: string;
  /** Сколько ближайших занятий показать под календарём. */
  show: number;
};

export type TimeSpan = { from: Date; to: Date };

type RawParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseDay(value: string): string | null {
  // [MOBILE] `parseDayKey` knows real calendar days: «2026-02-31» Date молча превратил бы в 3 марта.
  return value.startsWith("20") && parseDayKey(value) ? value : null;
}

/** Адрес расписания; мусор и пустое — сегодняшний день и его месяц. */
export function parseScheduleAddress(params: RawParams, todayKey: string): ScheduleAddress {
  const dayKey = parseDay(firstParam(params.day)) ?? todayKey;
  const month = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(firstParam(params.month));
  const [year, monthNumber] = month ? [Number(month[1]), Number(month[2])] : dayKey.split("-").map(Number);
  const show = Number(firstParam(params.show));

  return {
    month: { year, monthIndex: monthNumber - 1 },
    dayKey,
    show: Number.isFinite(show) ? Math.min(LESSON_LIST_MAX, Math.max(LESSON_LIST_STEP, Math.floor(show))) : LESSON_LIST_STEP
  };
}

/** Параметры адреса; месяц пишется, только если показан не месяц выбранного дня. */
export function scheduleAddressQuery({ dayKey, month, show }: { dayKey: string; month: ScheduleMonth; show?: number }): string {
  const monthKey = dayKeyOf(month.year, month.monthIndex, 1).slice(0, 7);
  // [MOBILE] built by hand; day and month keys and numbers need no escaping.
  const query = [`day=${dayKey}`];

  if (!dayKey.startsWith(monthKey)) {
    query.push(`month=${monthKey}`);
  }

  if (show && show > LESSON_LIST_STEP) {
    query.push(`show=${show}`);
  }

  return query.join("&");
}

/** Календарный день в поясе пользователя. */
export function daySpan(dayKey: string, zone: DisplayZone): TimeSpan {
  return { from: zonedDayStart(dayKey, zone), to: zonedDayStart(calendarKeyTarget(dayKey, "ArrowRight")!, zone) };
}

/** Календарный месяц в поясе пользователя. [MOBILE] Kept as the port: the app counts over the drawn weeks (`calendarWeeks`, 102 · 4.9). */
export function monthSpan(month: ScheduleMonth, zone: DisplayZone): TimeSpan {
  const next = new Date(Date.UTC(month.year, month.monthIndex + 1, 1)); // [MOBILE] UTC calendar arithmetic

  return {
    from: zonedDayStart(dayKeyOf(month.year, month.monthIndex, 1), zone),
    to: zonedDayStart(dayKeyOf(next.getUTCFullYear(), next.getUTCMonth(), 1), zone)
  };
}

/** Сколько занятий в каждом дне пользователя: строки базы — «время начала, сколько занятий». */
export function countByDay(rows: readonly { startsAt: Date; count: number }[], zone: DisplayZone): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const { startsAt, count } of rows) {
    const key = zonedDayKey(startsAt, zone);

    counts[key] = (counts[key] ?? 0) + count;
  }

  return counts;
}
