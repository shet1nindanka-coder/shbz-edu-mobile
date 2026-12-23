// Date formatters (the site's `lib/utils.ts` formatters plus the ad-hoc `Intl.DateTimeFormat` calls of its
// components), with two deliberate [MOBILE] differences (docs/spec/09-data-i18n-math.md §6.2):
//
// 1. Display formatters take a `DisplayZone` (default: the device zone, like the site since 01.12.2026 —
//    docs/spec/91-sync-shell.md §2.2); `formatMsk` stays Moscow for the rule-side strings.
// 2. No `Intl` at all. The output strings are produced from the tables below and are byte-identical to
//    `Intl.DateTimeFormat(intlLocaleOf(locale), { …, timeZone: "Europe/Moscow" })` for ru-RU / en-GB
//    (pinned by tests/domain-dates.test.ts). This removes the dependency on the JS engine's ICU data and
//    time-zone database, which differs between Hermes builds, iOS, Android and the web.
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format } from "@/lib/i18n/format";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locale";

import { MINUTE_MS, dayKeyToDate, toEpochMs, type DateInput, type MskParts } from "./moscow-time";
import { DEVICE_ZONE, SCHOOL_ZONE, yearMatters, zonedDayKey, zonedParts, type DisplayZone } from "./time-zone";

type MonthNames = readonly [string, string, string, string, string, string, string, string, string, string, string, string];

/** Month inside a date ("16 ноября"): genitive in Russian. */
const MONTHS_IN_DATE: Record<Locale, MonthNames> = {
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
};

/** Abbreviated month inside a date ("16 нояб."), CLDR spellings of ru-RU / en-GB. */
const MONTHS_SHORT: Record<Locale, MonthNames> = {
  ru: ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"]
};

/** Stand-alone month ("ноябрь 2026 г."): nominative in Russian. */
const MONTHS_STANDALONE: Record<Locale, MonthNames> = {
  ru: ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"],
  en: MONTHS_IN_DATE.en
};

type WeekdayNames = readonly [string, string, string, string, string, string, string];

/** Weekday names, Monday first (`weekday: "long"` / `"short"` of ru-RU / en-GB). */
const WEEKDAYS_LONG: Record<Locale, WeekdayNames> = {
  ru: ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"],
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
};

const WEEKDAYS_SHORT: Record<Locale, WeekdayNames> = {
  ru: ["пн", "вт", "ср", "чт", "пт", "сб", "вс"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
};

const noDateLabel: Record<Locale, string> = { ru: "Без даты", en: "No date" };

/**
 * Named formats — each mirrors one `Intl.DateTimeFormat` option set used on the site:
 *
 * | style            | options                                              | ru-RU                   | en-GB                    |
 * |------------------|------------------------------------------------------|-------------------------|--------------------------|
 * | date             | day numeric, month long, year numeric                | 5 ноября 2026 г.        | 5 November 2026          |
 * | shortDate        | day numeric, month long, year numeric, « г.» removed | 5 ноября 2026           | 5 November 2026          |
 * | dateTime         | dd, mm, yyyy, hh, mm                                 | 05.11.2026, 09:07       | 05/11/2026, 09:07        |
 * | dateTimeSeconds  | dateStyle short, timeStyle medium                    | 05.11.2026, 09:07:09    | 05/11/2026, 09:07:09     |
 * | dayMonth         | day numeric, month long                              | 5 ноября                | 5 November               |
 * | dayMonthPadded   | day 2-digit, month long                              | 05 ноября               | 05 November              |
 * | dayMonthShort    | day numeric, month short                             | 5 нояб.                 | 5 Nov                    |
 * | dayMonthNumeric  | day 2-digit, month 2-digit                           | 05.11                   | 05/11                    |
 * | dayMonthTime     | day numeric, month long, hour, minute                | 5 ноября в 09:07        | 5 November at 09:07      |
 * | fullDate         | day numeric, month long, year numeric                | 5 ноября 2026 г.        | 5 November 2026          |
 * | monthYear        | month long, year numeric                             | ноябрь 2026 г.          | November 2026            |
 * | time             | hour 2-digit, minute 2-digit                         | 09:07                   | 09:07                    |
 * | weekday          | weekday long                                         | четверг                 | Thursday                 |
 * | weekdayDayMonth  | weekday short, day numeric, month long               | чт, 5 ноября            | Thu 5 November           |
 * | weekdayDayMonthShort | weekday short, day numeric, month short           | чт, 5 нояб.             | Thu 5 Nov                |
 * | weekdayDayMonthYear  | weekday short, day numeric, month long, year numeric, « г.» removed | чт, 5 ноября 2026 | Thu, 5 November 2026 |
 * | dayMonthShortYear    | day numeric, month short, year numeric, « г.» removed | 5 нояб. 2026       | 5 Nov 2026               |
 * | dayMonthClock    | day 2-digit, month 2-digit, hour, minute             | 05.11, 09:07            | 05/11, 09:07             |
 * | weekdayDayMonthTime | weekday long, day numeric, month long, hour, minute | четверг, 5 ноября в 09:07 | Thursday 5 November at 09:07 |
 */
export type MskDateStyle =
  | "date"
  | "shortDate"
  | "dateTime"
  | "dateTimeSeconds"
  | "dayMonth"
  | "dayMonthPadded"
  | "dayMonthShort"
  | "dayMonthNumeric"
  | "dayMonthTime"
  | "fullDate"
  | "monthYear"
  | "time"
  | "weekday"
  | "weekdayDayMonth"
  | "weekdayDayMonthShort"
  | "weekdayDayMonthYear"
  | "dayMonthShortYear"
  | "dayMonthClock"
  | "weekdayDayMonthTime";

function two(value: number) {
  return String(value).padStart(2, "0");
}

function renderParts(parts: MskParts, style: MskDateStyle, locale: Locale): string {
  const ru = locale === "ru";
  const monthIndex = parts.month - 1;
  const month = MONTHS_IN_DATE[locale][monthIndex] ?? "";
  const yearSuffix = ru ? " г." : "";
  const separator = ru ? "." : "/";
  const time = `${two(parts.hour)}:${two(parts.minute)}`;
  const numericDate = `${two(parts.day)}${separator}${two(parts.month)}${separator}${parts.year}`;

  switch (style) {
    case "date":
      // The site's `formatDate` prints the day without a leading zero since 09.12.2026 (one date format).
      return `${parts.day} ${month} ${parts.year}${yearSuffix}`;
    case "shortDate":
      return `${parts.day} ${month} ${parts.year}`;
    case "fullDate":
      return `${parts.day} ${month} ${parts.year}${yearSuffix}`;
    case "dateTime":
      return `${numericDate}, ${time}`;
    case "dateTimeSeconds":
      return `${numericDate}, ${time}:${two(parts.second)}`;
    case "dayMonth":
      return `${parts.day} ${month}`;
    case "dayMonthPadded":
      return `${two(parts.day)} ${month}`;
    case "dayMonthShort":
      return `${parts.day} ${MONTHS_SHORT[locale][monthIndex] ?? ""}`;
    case "dayMonthNumeric":
      return `${two(parts.day)}${separator}${two(parts.month)}`;
    case "dayMonthTime":
      return `${parts.day} ${month} ${ru ? "в" : "at"} ${time}`;
    case "monthYear":
      return `${MONTHS_STANDALONE[locale][monthIndex] ?? ""} ${parts.year}${yearSuffix}`;
    case "time":
      return time;
    case "weekday":
      return WEEKDAYS_LONG[locale][parts.weekday] ?? "";
    case "weekdayDayMonth":
      return `${WEEKDAYS_SHORT[locale][parts.weekday] ?? ""}${ru ? "," : ""} ${parts.day} ${month}`;
    case "weekdayDayMonthShort":
      return `${WEEKDAYS_SHORT[locale][parts.weekday] ?? ""}${ru ? "," : ""} ${parts.day} ${MONTHS_SHORT[locale][monthIndex] ?? ""}`;
    case "weekdayDayMonthYear":
      // en-GB puts the comma after the weekday only when the year is there: «Thu 5 November» · «Thu, 5 November 2026».
      return `${WEEKDAYS_SHORT[locale][parts.weekday] ?? ""}, ${parts.day} ${month} ${parts.year}`;
    case "dayMonthShortYear":
      return `${parts.day} ${MONTHS_SHORT[locale][monthIndex] ?? ""} ${parts.year}`;
    case "dayMonthClock":
      return `${two(parts.day)}${separator}${two(parts.month)}, ${time}`;
    case "weekdayDayMonthTime":
      // The site's `formatLessonTime` (lib/notification-text.ts): «четверг, 10 декабря в 18:00».
      return `${WEEKDAYS_LONG[locale][parts.weekday] ?? ""}${ru ? "," : ""} ${parts.day} ${month} ${ru ? "в" : "at"} ${time}`;
  }
}

/** Named style of a date formatter (the same table serves every zone). */
export type DateStyle = MskDateStyle;

/**
 * Formats an instant as wall-clock text of the zone (the device zone by default). Returns `null` for a
 * missing or unparsable value so the caller decides what an absent date looks like.
 */
export function formatInZone(
  value: DateInput | null | undefined,
  style: MskDateStyle,
  locale: Locale = DEFAULT_LOCALE,
  zone: DisplayZone = DEVICE_ZONE
): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parts = zonedParts(value, zone);

  return Number.isNaN(parts.year) ? null : renderParts(parts, style, locale);
}

/**
 * Formats an instant as MOSCOW wall-clock text — rule-side strings only (printed handout date, texts the
 * school's rules produce). Everything a user reads on a screen goes through `formatInZone`.
 */
export function formatMsk(
  value: DateInput | null | undefined,
  style: MskDateStyle,
  locale: Locale = DEFAULT_LOCALE
): string | null {
  return formatInZone(value, style, locale, SCHOOL_ZONE);
}

/**
 * Formats a day key ("2026-11-05") as that calendar date, without any zone shift — timeline points, streak
 * days (Moscow days produced by rules) and calendar cells / day headers (device days).
 */
export function formatDayKey(key: string, style: MskDateStyle, locale: Locale = DEFAULT_LOCALE): string | null {
  return formatInZone(dayKeyToDate(key), style, locale, SCHOOL_ZONE);
}

// The four formatters of the site's `lib/utils.ts`, same names and signatures. A missing value prints
// «Без даты» / "No date"; so does an unparsable one (the site would throw a RangeError there).

/** «16 ноября 2026» / "16 November 2026" — card captions (no trailing « г.»). */
export function formatShortDate(value?: Date | string | null, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE) {
  return formatInZone(value, "shortDate", locale, zone) ?? noDateLabel[locale];
}

/** «8 декабря 2026 г.» / "8 December 2026" — the day without a leading zero (QA 09.12.2026, one date format). */
export function formatDate(value?: Date | string | null, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE) {
  return formatInZone(value, "date", locale, zone) ?? noDateLabel[locale];
}

/**
 * Дата словами и время: «14 декабря 2026 г., 23:59». Для сроков, которые ученик читает в тексте
 * («до …»): тот же вид даты, что у `formatDate`, плюс время, а не «14.12.2026, 23:59» (QA 09.12.2026).
 */
export function formatDateWithTime(
  value?: Date | string | null,
  locale: Locale = DEFAULT_LOCALE,
  zone: DisplayZone = DEVICE_ZONE
) {
  const date = formatInZone(value, "date", locale, zone);
  const time = formatInZone(value, "time", locale, zone);

  return date !== null && time !== null ? `${date}, ${time}` : noDateLabel[locale];
}

/** «16.11.2026, 18:00» / "16/11/2026, 18:00". */
export function formatDateTime(value?: Date | string | null, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE) {
  return formatInZone(value, "dateTime", locale, zone) ?? noDateLabel[locale];
}

export function toIsoDateTimeString(value?: Date | string | null) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

// Dates in words of the site's `lib/time-zone.ts` (23.12.2026): the year only where the date is unclear without it.
// [MOBILE] `Locale` and `DisplayZone` stand in the place of the Intl tag and the IANA name.

/** «18 декабря»; далёкая дата — с годом: «15 октября 2025» (без «г.»). */
export function formatDayMonth(value: DateInput, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE, now: DateInput = new Date()): string {
  return formatInZone(value, yearMatters(value, now) ? "shortDate" : "dayMonth", locale, zone) ?? "";
}

/** «18 декабря, 19:00» — срок ДЗ, где важен и час. */
export function formatDayMonthTime(value: DateInput, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE, now: DateInput = new Date()): string {
  const day = formatDayMonth(value, locale, zone, now);

  return day && `${day}, ${formatInZone(value, "time", locale, zone) ?? ""}`;
}

/**
 * [MOBILE] Every other short date of the app (98 §3.6): «24 нояб.», far «24 нояб. 2025». One rule of the year for all
 * areas — `yearMatters`, never «another calendar year»: on 31 December a date of 3 January needs no year.
 */
export function shortDay(value: DateInput, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE, now: DateInput = new Date()): string {
  return formatInZone(value, yearMatters(value, now) ? "dayMonthShortYear" : "dayMonthShort", locale, zone) ?? "";
}

/** [MOBILE] «24 нояб., 16:00», far «24 нояб. 2025, 16:00» — `shortDay` with the time. */
export function shortDateTime(value: DateInput, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE, now: DateInput = new Date()): string {
  const day = shortDay(value, locale, zone, now);

  return day && `${day}, ${formatInZone(value, "time", locale, zone) ?? ""}`;
}

/** «17:00» — lesson board and live-lesson times (the site's `formatClockTime`). */
export function formatClockTime(value: DateInput, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE) {
  return formatInZone(value, "time", locale, zone) ?? "";
}

/** «Ноябрь 2026 г.» / "November 2026" — the month header of the deadlines calendar (first letter upper-cased). */
export function formatMonthLabel(value: DateInput, locale: Locale = DEFAULT_LOCALE, zone: DisplayZone = DEVICE_ZONE) {
  const label = formatInZone(value, "monthYear", locale, zone) ?? "";

  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** «05 ноября, 09:07» — run time of an AI check in the teacher's review list (the site's `formatRunDateTime`). */
export function formatRunDateTime(
  value: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
  zone: DisplayZone = DEVICE_ZONE
): string | null {
  const day = formatInZone(value, "dayMonthPadded", locale, zone);
  const time = formatInZone(value, "time", locale, zone);

  return day !== null && time !== null ? `${day}, ${time}` : null;
}

/**
 * Relative time of a notification (the bell of the site): under a minute → «только что»; under an hour →
 * «{n} мин назад»; same day of the reader's zone → «сегодня, 17:00»; otherwise «5 ноября, 17:00».
 * `t` is `dict.student.notifications`; `now` is the (server-corrected) clock.
 */
export function formatNotificationTime(
  value: DateInput,
  t: Pick<Dictionary["student"]["notifications"], "justNow" | "minutesAgo" | "today" | "dateTime">,
  locale: Locale = DEFAULT_LOCALE,
  now: DateInput = Date.now(),
  zone: DisplayZone = DEVICE_ZONE
): string {
  const diffMinutes = Math.floor((toEpochMs(now) - toEpochMs(value)) / MINUTE_MS);

  if (diffMinutes < 1) {
    return t.justNow;
  }

  if (diffMinutes < 60) {
    return format(t.minutesAgo, { n: diffMinutes });
  }

  const time = formatClockTime(value, locale, zone);

  if (zonedDayKey(value, zone) === zonedDayKey(now, zone)) {
    return format(t.today, { time });
  }

  return format(t.dateTime, { date: formatInZone(value, "dayMonth", locale, zone) ?? "", time });
}

/** Whole minutes since an instant, never negative (the lesson board's «{n} мин назад»). */
export function minutesSince(value: DateInput, now: DateInput = Date.now()): number {
  return Math.max(0, Math.floor((toEpochMs(now) - toEpochMs(value)) / MINUTE_MS));
}
