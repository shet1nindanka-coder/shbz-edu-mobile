// Ported 1:1 from the site (lib/stats-period.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - the site computes days, weeks and months in the process zone (TZ=Europe/Moscow); here every local getter goes through
//   the Moscow helpers of ./moscow-time, so the result does not depend on the zone of the device;
// - `formatDayRange` replaces `Intl.DateTimeFormat.formatRange` (not in every Hermes).
// Area-only file of the statistics (96 R41): imported by path, not exported from `src/domain/index.ts` — `parseDayKey`
// is another function in ./moscow-time.
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locale";

import { formatDayKey } from "./dates";
import { mskAddDays, mskDate, mskDayKey, mskParts, mskStartOfDay, mskStartOfMonth, parseDayKey as parseMskDayKey } from "./moscow-time";
import { mondayOf } from "./week-buckets";

/*
 * Период статистики разработчика (/developer/panel/statistics) — одно меню на всю страницу:
 * «Эта неделя», «Прошлая неделя», «Этот месяц» (по умолчанию: часы учителей считают за месяц),
 * «Прошлый месяц» и «Свои даты». Образцы — пресеты дат Stripe и Plausible, начало и конец
 * отрезка оплаты в Pike13 и Teachworks.
 *
 * Сравнение — с таким же отрезком перед текущим. Идущий период сравнивается с тем же числом дней
 * прошлого (1–21 декабря — с 1–21 ноября), а не с целым месяцем: иначе в начале месяца всё было бы
 * «−90 %» (правило Plausible: равные отрезки, пока период не кончился).
 *
 * Границы суток, недель и месяцев — правила, поэтому московские (как ./week-buckets). Показ дат —
 * в поясе читателя. Тесты — tests/domain-stats-period.test.ts.
 */

const DAY_MS = 24 * 60 * 60_000;

export type StatsPreset = "week" | "prev-week" | "month" | "prev-month" | "custom";

export const STATS_PRESETS: readonly StatsPreset[] = ["week", "prev-week", "month", "prev-month", "custom"];

export const DEFAULT_STATS_PRESET: StatsPreset = "month";

/** Самый длинный свой отрезок: год с запасом на високосный. */
export const MAX_CUSTOM_DAYS = 366;

/** Свои даты — дни «2026-12-01» включительно с обеих сторон. */
export type StatsSelection =
  | { preset: Exclude<StatsPreset, "custom"> }
  | { preset: "custom"; from: string; to: string };

/** Полуинтервал [from, to). */
export type TimeRange = { from: Date; to: Date };

export type StatsRanges = {
  current: TimeRange;
  previous: TimeRange;
  /** Период ещё идёт: его конец — «сейчас», а не граница суток. */
  running: boolean;
};

/** «2026-12-01» → полночь этого дня по Москве; null — не дата. */
export function parseDayKey(value: unknown): Date | null {
  if (typeof value !== "string") {
    return null;
  }

  // [MOBILE] The Moscow day; 2026-02-31 is refused there too.
  const parsed = parseMskDayKey(value.trim());

  return parsed ? mskDate(parsed) : null;
}

/** День по Москве ключом «2026-12-01». */
export function dayKeyOf(date: Date): string {
  return mskDayKey(date);
}

/** Свои даты по умолчанию — с первого числа месяца по сегодня. */
export function defaultCustomDays(now: Date): { from: string; to: string } {
  return { from: dayKeyOf(mskStartOfMonth(now)), to: dayKeyOf(now) };
}

/**
 * Период из адреса: ?period=week|prev-week|month|prev-month|custom&from=&to=. Неизвестное — этот
 * месяц; свои даты без дат или с неверными датами — с начала месяца по сегодня; перепутанные
 * местами даты меняются местами; отрезок длиннее MAX_CUSTOM_DAYS обрезается с начала.
 */
export function parseStatsSelection(params: Record<string, string | string[] | undefined>, now: Date): StatsSelection {
  const raw = Array.isArray(params.period) ? params.period[0] : params.period;
  const preset = STATS_PRESETS.includes(raw as StatsPreset) ? (raw as StatsPreset) : DEFAULT_STATS_PRESET;

  if (preset !== "custom") {
    return { preset };
  }

  const fallback = defaultCustomDays(now);
  let from = parseDayKey(Array.isArray(params.from) ? params.from[0] : params.from) ?? parseDayKey(fallback.from)!;
  let to = parseDayKey(Array.isArray(params.to) ? params.to[0] : params.to) ?? mskStartOfDay(now);
  const today = mskStartOfDay(now);

  if (from.getTime() > to.getTime()) {
    [from, to] = [to, from];
  }

  // Будущее отрезку ничего не добавит: занятия ещё не прошли, отметок нет.
  if (to.getTime() > today.getTime()) {
    to = today;
  }

  if (from.getTime() > to.getTime()) {
    from = to;
  }

  const earliest = mskAddDays(to, -(MAX_CUSTOM_DAYS - 1));

  if (from.getTime() < earliest.getTime()) {
    from = earliest;
  }

  return { preset: "custom", from: dayKeyOf(from), to: dayKeyOf(to) };
}

/** Параметры адреса для выбора; у месяца по умолчанию — пусто. */
export function statsSelectionQuery(selection: StatsSelection): Record<string, string> {
  if (selection.preset === "custom") {
    return { period: "custom", from: selection.from, to: selection.to };
  }

  return selection.preset === DEFAULT_STATS_PRESET ? {} : { period: selection.preset };
}

/** [MOBILE] The 1st, 00:00 Moscow time, of the month `months` before the one that contains the instant. */
function monthStartAgo(date: Date, months: number) {
  const { year, month } = mskParts(date);

  return mskDate({ year, month: month - months, day: 1 });
}

/** Тот же день и час `months` месяцев назад; число прижимается к длине месяца (31 марта → 28 февраля). */
function sameMomentMonthsAgo(date: Date, months: number) {
  const target = mskParts(monthStartAgo(date, months));
  const lastDay = mskParts(mskDate({ year: target.year, month: target.month + 1, day: 0 })).day;
  const { day, hour, minute, second, millisecond } = mskParts(date);

  return mskDate({ year: target.year, month: target.month, day: Math.min(day, lastDay), hour, minute, second, millisecond });
}

export function statsRanges(selection: StatsSelection, now: Date): StatsRanges {
  switch (selection.preset) {
    case "week": {
      const monday = mondayOf(now);
      // Тот же день и час неделю назад — по местному календарю, а не «минус 7×24 часа».
      const sameMomentLastWeek = mskAddDays(now, -7);

      return {
        current: { from: monday, to: now },
        previous: { from: mskAddDays(monday, -7), to: sameMomentLastWeek },
        running: true
      };
    }
    case "prev-week": {
      const monday = mondayOf(now);

      return {
        current: { from: mskAddDays(monday, -7), to: monday },
        previous: { from: mskAddDays(monday, -14), to: mskAddDays(monday, -7) },
        running: false
      };
    }
    case "prev-month": {
      return {
        current: { from: monthStartAgo(now, 1), to: mskStartOfMonth(now) },
        previous: { from: monthStartAgo(now, 2), to: monthStartAgo(now, 1) },
        running: false
      };
    }
    case "custom": {
      const from = parseDayKey(selection.from) ?? mskStartOfDay(now);
      const lastDay = parseDayKey(selection.to) ?? mskStartOfDay(now);
      const end = mskAddDays(lastDay, 1);
      const running = end.getTime() > now.getTime();
      const to = running ? now : end;
      // Прошлый отрезок — столько же календарных дней перед началом.
      const days = Math.max(1, Math.round((end.getTime() - from.getTime()) / DAY_MS));
      const previousFrom = mskAddDays(from, -days);
      const previousTo = running ? new Date(previousFrom.getTime() + (now.getTime() - from.getTime())) : from;

      return { current: { from, to }, previous: { from: previousFrom, to: previousTo }, running };
    }
    default: {
      const monthStart = mskStartOfMonth(now);
      const previousStart = monthStartAgo(now, 1);
      const sameMomentLastMonth = sameMomentMonthsAgo(now, 1);

      return {
        current: { from: monthStart, to: now },
        previous: {
          from: previousStart,
          to: sameMomentLastMonth.getTime() > monthStart.getTime() ? monthStart : sameMomentLastMonth
        },
        running: true
      };
    }
  }
}

/* ── Тренд ───────────────────────────────────────────────────────────────── */

export type Trend = { current: number; previous: number; delta: number; direction: "up" | "down" | "same" };

export function trendOf(current: number, previous: number): Trend {
  const delta = current - previous;

  return { current, previous, delta, direction: delta > 0 ? "up" : delta < 0 ? "down" : "same" };
}

export function inRange(value: Date | null | undefined, range: TimeRange): boolean {
  if (!value) {
    return false;
  }

  const time = value.getTime();

  return time >= range.from.getTime() && time < range.to.getTime();
}

/**
 * День границы как полночь UTC — для подписей «1–21 дек.»: границы — московские полночи, и в
 * поясе читателя (Берлин, Екатеринбург) они попадали бы на соседний день. Форматировать с timeZone UTC.
 */
export function boundaryDayUtc(date: Date): Date {
  const { year, month, day } = mskParts(date);

  return new Date(Date.UTC(year, month - 1, day));
}

/** Последний день отрезка для подписи «1–21 декабря»: конец исключён, поэтому минус миллисекунда. */
export function rangeLastMoment(range: TimeRange): Date {
  return new Date(Math.max(range.from.getTime(), range.to.getTime() - 1));
}

/**
 * Сколько дней журнала показать по ссылке из статистики: журнал фильтрует «последние N дней»,
 * поэтому берём дни от начала периода до сейчас (с запасом на неполный день), не больше 365.
 */
export function journalDaysFor(ranges: StatsRanges, now: Date): number {
  return Math.min(365, Math.max(1, Math.ceil((now.getTime() - ranges.current.from.getTime()) / DAY_MS)));
}

/**
 * [MOBILE] «1–21 дек.» — the days of a range as the site prints them with
 * `Intl.DateTimeFormat(intlLocaleOf(locale), { day, month[, year] }).formatRange(boundaryDayUtc(from), boundaryDayUtc(last))`.
 * Byte-identical to Node 22 for ru-RU / en-GB (pinned by tests/domain-stats-period.test.ts), the special spaces included:
 * the year comes by itself when the two ends are in different years. `short` — «дек.», no year; `shortYear` — «дек. 2026 г.»;
 * `longYear` — «декабря 2026 г.».
 */
export function formatDayRange(range: TimeRange, style: "short" | "shortYear" | "longYear", locale: Locale = DEFAULT_LOCALE): string {
  const first = range.from;
  const last = rangeLastMoment(range);
  const from = mskParts(first);
  const to = mskParts(last);
  const sameYear = from.year === to.year;
  const sameMonth = sameYear && from.month === to.month;
  const sameDay = sameMonth && from.day === to.day;
  const dayMonth = (date: Date) => formatDayKey(mskDayKey(date), style === "longYear" ? "dayMonth" : "dayMonthShort", locale) ?? "";
  // «2026 г.»: a plain space in a single date, a narrow no-break one inside a range (ICU).
  const year = (value: number) => (locale === "ru" ? ` ${value}${sameDay ? " " : "\u202f"}г.` : ` ${value}`);
  const end = `${dayMonth(last)}${style !== "short" || !sameYear ? year(to.year) : ""}`;

  if (sameDay) {
    return end;
  }

  // English puts thin spaces around the dash everywhere; Russian writes «1–21 дек.», but «30 нояб. – 6 дек.».
  const dash = locale === "ru" ? (sameMonth ? "–" : " – ") : "\u2009–\u2009";

  if (sameMonth) {
    return `${from.day}${dash}${end}`;
  }

  return `${dayMonth(first)}${sameYear ? "" : year(from.year)}${dash}${end}`;
}
