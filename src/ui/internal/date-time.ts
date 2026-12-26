// Pure helpers of the date-time field. The value is a wall-clock string `YYYY-MM-DDTHH:mm` ("" = no
// value), exactly as on the site's `ShbzDateTimePicker`; turning it into an instant is the caller's job.
// Two more forms exist since the site's 09.12.2026 picker (93-sync-shell §2.11): a date-only `YYYY-MM-DD` —
// a lesson start whose time is not chosen yet (`requireTime`) and the value of `mode="date"`. The rules of
// those forms are the site's `lib/datetime-picker-value.ts` (`src/domain/datetime-picker-value.ts`).
import { weekdayShort } from '@/domain/dates';
import { bumpPickerValueToFuture, PICKER_MINUTE_STEP } from '@/domain/datetime-picker-value';
import {
  addDaysToDayKey,
  calendarDaysBetweenMsk,
  dayKeyToDate,
  isDayKey,
  mskDate,
  mskParts,
  mskToday,
  SCHOOL_TIME_ZONE,
} from '@/domain/moscow-time';

export type DateTimeParts = { year: number; month: number; day: number; hour: number; minute: number };
export type DateTimeLocale = 'ru' | 'en';

const PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
const pad = (n: number) => String(n).padStart(2, '0');

export function parseDateTimeValue(value: string): DateTimeParts | null {
  const match = PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [number, number, number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  return { year, month, day, hour, minute };
}

export function formatDateTimeValue(parts: DateTimeParts): string {
  return `${String(parts.year).padStart(4, '0')}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/**
 * The zone the native pickers are told to show (`timeZoneName`). The field holds Moscow wall clock on every
 * device (docs/spec/09-data-i18n-math.md §6.2), so the pickers work in Moscow time too, never in the
 * device's own zone: a Moscow 02:30 that does not exist in the device zone (its spring-forward hour, e.g.
 * Europe/Berlin on 29 Mar 2026, or Africa/Cairo at midnight) would otherwise move to 03:30.
 */
export const PICKER_TIME_ZONE = SCHOOL_TIME_ZONE;

/** Wall clock → the instant the native picker is given (shown in `PICKER_TIME_ZONE`). */
export function partsToPickerDate(parts: DateTimeParts): Date {
  return mskDate(parts);
}

/** What the native picker returned (an instant) → the wall clock it showed in `PICKER_TIME_ZONE`. */
export function pickerDateToParts(date: Date): DateTimeParts {
  const { year, month, day, hour, minute } = mskParts(date);
  return { year, month, day, hour, minute };
}

/**
 * Wall clock → `Date` in the DEVICE zone. Not for the native pickers (see `partsToPickerDate`): a wall
 * clock inside the device zone's DST gap does not exist there and moves by an hour.
 */
export function partsToDate(parts: DateTimeParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
}

export function dateToParts(date: Date): DateTimeParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  };
}

/** `dd.MM.yyyy, HH:mm` (ru-RU) / `dd/MM/yyyy, HH:mm` (en-GB); "" for an empty or malformed value. */
export function formatDateTimeDisplay(value: string, locale: DateTimeLocale = 'ru'): string {
  const parts = parseDateTimeValue(value);
  if (!parts) return '';
  return `${formatDateDisplay(parts, locale)}, ${formatTimeDisplay(parts)}`;
}

export function formatDateDisplay(parts: DateTimeParts, locale: DateTimeLocale = 'ru'): string {
  const separator = locale === 'ru' ? '.' : '/';
  return [pad(parts.day), pad(parts.month), String(parts.year)].join(separator);
}

export function formatTimeDisplay(parts: DateTimeParts): string {
  return `${pad(parts.hour)}:${pad(parts.minute)}`;
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Wall-clock parts of "now". `today` (`YYYY-MM-DD`) is the calendar day that counts as today in the zone
 * the caller reads the value in — the app passes the Moscow day, because every deadline and lesson start
 * is Moscow wall clock whatever the device zone is. Without it the device's own day is used.
 */
export function todayParts(now: Date, today?: string): DateTimeParts {
  const device = dateToParts(now);
  const match = today ? DAY_KEY.exec(today) : null;
  if (!match) return device;
  return { ...device, year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** "Today" as a caller gives it: a day key, or a function read at the moment the day is needed. */
export type TodayInput = string | (() => string);

/** A `today` string and the Moscow day on which the field received it. */
export type TodayAnchor = { value: string; day: string };

/**
 * The day that is "today" at `now` (when «Сегодня» is tapped, a time is picked with no date, the picker
 * opens), never the day of an earlier render.
 *
 * WHY: a screen computes `today={mskToday()}` when IT renders; opening the picker or tapping «Сегодня»
 * re-renders only the field, so after Moscow midnight on a screen left open the string is yesterday (a
 * homework assigned already overdue, a lesson scheduled in the past). The site reads `new Date()` at the
 * click. So:
 * - a function is called now;
 * - no value → the Moscow day of `now` (the field holds Moscow wall clock on every device);
 * - a string is "today as of when the field received it" (`anchor`): it is moved on by the Moscow days that
 *   have passed since then. A caller passing `mskToday()` thus gets the current Moscow day, and a caller
 *   passing a deliberate other day keeps its offset.
 */
export function currentToday(today: TodayInput | undefined, now: Date, anchor?: TodayAnchor | null): string {
  if (typeof today === 'function') return today();
  if (today === undefined) return mskToday(now);
  if (!anchor || anchor.value !== today || !isDayKey(today) || !isDayKey(anchor.day)) return today;
  const passed = calendarDaysBetweenMsk(dayKeyToDate(anchor.day), now);
  return passed > 0 ? addDaysToDayKey(today, passed) : today;
}

/** Today 23:59 — the "Сегодня" action and the default when a day is picked with no time. */
export function todayDateTimeValue(now: Date, today?: string): string {
  return formatDateTimeValue({ ...todayParts(now, today), hour: 23, minute: 59 });
}

/** Picking a day keeps the already chosen time, otherwise sets 23:59. */
export function withPickedDate(value: string, year: number, month: number, day: number): string {
  const current = parseDateTimeValue(value);
  return formatDateTimeValue({ year, month, day, hour: current?.hour ?? 23, minute: current?.minute ?? 59 });
}

/** Picking a time with no value uses today; a date-only value keeps its day. */
export function withPickedTime(value: string, hour: number, minute: number, now: Date, today?: string): string {
  const current = parseFieldValue(value)?.parts ?? todayParts(now, today);
  return formatDateTimeValue({ ...current, hour, minute });
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A field value of any form: `hasTime` false for a date-only `YYYY-MM-DD` (its hour and minute read 0). */
export type FieldValue = { parts: DateTimeParts; hasTime: boolean };

export function parseFieldValue(value: string): FieldValue | null {
  const full = parseDateTimeValue(value);
  if (full) return { parts: full, hasTime: true };
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { parts: { year, month, day, hour: 0, minute: 0 }, hasTime: false };
}

/** `YYYY-MM-DD` — the date-only form. */
export function formatDayValue(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`;
}

/** The calendar day of a value (`YYYY-MM-DD`), or null. */
export function dayOfFieldValue(value: string): string | null {
  const parsed = parseFieldValue(value);
  return parsed ? formatDayValue(parsed.parts.year, parsed.parts.month, parsed.parts.day) : null;
}

/**
 * What the trigger shows: `mode="date"` — the day alone; a date-only value of a lesson start — the site's
 * «01.12.2026, --:--»; otherwise `formatDateTimeDisplay`. "" for an empty or malformed value.
 * [MOBILE] The weekday stands first («пт, 01.01.2027, 23:59»): a teacher sets a homework «to Friday», not «to the first».
 * `weekday: false` — the site's own text, for a field too narrow for it.
 */
export function formatFieldDisplay(
  value: string,
  locale: DateTimeLocale = 'ru',
  mode: 'datetime' | 'date' = 'datetime',
  { weekday = true }: { weekday?: boolean } = {},
): string {
  const parsed = parseFieldValue(value);
  if (!parsed) return '';
  const { year, month, day } = parsed.parts;
  const name = weekday ? weekdayShort(mskParts(mskDate({ year, month, day })).weekday, locale) : '';
  const date = `${name ? `${name}, ` : ''}${formatDateDisplay(parsed.parts, locale)}`;
  if (mode === 'date') return date;
  return parsed.hasTime ? `${date}, ${formatTimeDisplay(parsed.parts)}` : `${date}, --:--`;
}

/** Width of such a text in font sizes, a little generous: digits and letters are wide, points, commas and spaces narrow. */
export function fieldDisplayEms(text: string): number {
  return [...text].reduce((sum, char) => sum + (/[\p{L}\d]/u.test(char) ? 0.62 : 0.3), 0);
}

/**
 * Picking a day (the site's `pickPickerDay` on the field's parts): a chosen time is kept; with no time a
 * deadline gets 23:59, a lesson start (`requireTime`) stays the day alone — the time is never substituted
 * (owner 09.12.2026).
 */
export function withPickedDay(value: string, year: number, month: number, day: number, requireTime: boolean): string {
  const current = parseFieldValue(value);
  if (requireTime && !current?.hasTime) return formatDayValue(year, month, day);
  return withPickedDate(current?.hasTime ? value : '', year, month, day);
}

/**
 * The minute of a lesson start goes in steps of 5 (`PICKER_MINUTE_STEP`). The native pickers cannot hold a
 * step everywhere (iOS only in the spinner, Android never), so a picked minute is rounded UP to the step,
 * never past :55; a minute equal to the current one is kept — an old lesson at 12:03 stays at :03 when only
 * its hour changes (the site's `pickerMinuteOptions` keeps such a value too).
 */
export function roundPickedMinute(minute: number, currentMinute: number | null): number {
  if (currentMinute !== null && minute === currentMinute) return minute;
  const rounded = Math.ceil(minute / PICKER_MINUTE_STEP) * PICKER_MINUTE_STEP;
  return Math.min(rounded, 60 - PICKER_MINUTE_STEP);
}

/**
 * Picking a time. Without `requireTime` — `withPickedTime`. A lesson start: the day of the value (or today),
 * the minute on the 5-minute step, and an hour picked on today whose step minutes are partly gone moves to
 * the nearest future step (`bumpPickerValueToFuture`: now 10:32, hour 10 → 10:35). A time wholly in the past
 * stays as picked; the field then shows `timeInPast`.
 */
export function withPickedClock(
  value: string,
  hour: number,
  minute: number,
  requireTime: boolean,
  now: Date,
  today?: string,
): string {
  if (!requireTime) return withPickedTime(value, hour, minute, now, today);
  const current = parseFieldValue(value);
  const base = current?.parts ?? todayParts(now, today);
  const next = formatDateTimeValue({ ...base, hour, minute: roundPickedMinute(minute, current?.hasTime ? current.parts.minute : null) });
  return bumpPickerValueToFuture(next, now);
}

/**
 * «Сегодня» (the site's `pickPickerToday` and its date mode): a deadline — today 23:59; a lesson start —
 * today with the chosen time, or the day alone; `mode="date"` — today's day.
 */
export function withPickedToday(
  value: string,
  requireTime: boolean,
  mode: 'datetime' | 'date',
  now: Date,
  today?: string,
): string {
  const parts = todayParts(now, today);
  if (mode === 'date') return formatDayValue(parts.year, parts.month, parts.day);
  if (!requireTime) return todayDateTimeValue(now, today);
  return withPickedDay(value, parts.year, parts.month, parts.day, true);
}

/**
 * Whether `day` (`YYYY-MM-DD`) may be picked: not before `minDay`, not after `maxDay` (day keys compare as
 * strings). An absent bound does not limit.
 */
export function isDayInBounds(day: string, minDay: string | null, maxDay: string | null): boolean {
  if (minDay !== null && day < minDay) return false;
  if (maxDay !== null && day > maxDay) return false;
  return true;
}

/** The later of two optional day keys (the effective lower bound of past days + `minDay`). */
export function laterDay(left: string | null, right: string | null): string | null {
  if (left === null) return right;
  if (right === null) return left;
  return left > right ? left : right;
}

/** Day key → its parts at a given time (for the native pickers' minimum / maximum). */
export function dayKeyParts(day: string, hour: number, minute: number): DateTimeParts | null {
  const parsed = parseFieldValue(day);
  return parsed ? { ...parsed.parts, hour, minute } : null;
}
