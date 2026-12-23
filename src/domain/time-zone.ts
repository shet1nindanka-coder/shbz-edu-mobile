// Ported from the site (lib/time-zone.ts) with one deliberate [MOBILE] difference: a zone is a
// `DisplayZone` (an offset function), not an IANA name read through `Intl`. The app avoids `Intl` because
// the ICU data differs between Hermes, iOS, Android and the web (docs/spec/91-sync-shell.md §2.2).
//
// Two zones (owner decision 01.12.2026):
// - `DEVICE_ZONE` — everything the user reads or enters: dates on screens, "today / tomorrow", calendar
//   grids, day groups, date-time pickers.
// - `SCHOOL_ZONE` — rules: streak days, the progress timeline, week buckets, parent-call day counts, the
//   date on a printed handout (`moscow-time.ts`).
//
// Tests build zones with `fixedOffsetZone` so they never depend on the machine's `TZ`.

import { MINUTE_MS, SCHOOL_UTC_OFFSET_MINUTES, parseDayKey, toEpochMs, type DateInput } from "./moscow-time";

const DAY_MS = 24 * 60 * MINUTE_MS;
const DATE_TIME_INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** A time zone as the app sees it: the UTC offset (minutes, east positive) in force at an instant. */
export type DisplayZone = { offsetMinutesAt(epochMs: number): number };

/** The device's own zone; the engine reads the OS zone (DST included) on every call. */
export const DEVICE_ZONE: DisplayZone = {
  offsetMinutesAt: (epochMs) => -new Date(epochMs).getTimezoneOffset()
};

/** Moscow: fixed UTC+3 since 2014 — the zone of the school's rules. */
export const SCHOOL_ZONE: DisplayZone = {
  offsetMinutesAt: () => SCHOOL_UTC_OFFSET_MINUTES
};

/** A zone with a constant offset (tests, and the school zone itself). */
export function fixedOffsetZone(offsetMinutes: number): DisplayZone {
  return { offsetMinutesAt: () => offsetMinutes };
}

export type ZonedParts = {
  year: number;
  /** 1–12. */
  month: number;
  /** 1–31. */
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
  /** Monday = 0 … Sunday = 6. */
  weekday: number;
};

function pad(value: number, width = 2) {
  return String(value).padStart(width, "0");
}

/** Wall-clock fields of an instant in the zone. Every field is `NaN` for an invalid instant. */
export function zonedParts(value: DateInput, zone: DisplayZone = DEVICE_ZONE): ZonedParts {
  const epoch = toEpochMs(value);
  const offset = Number.isFinite(epoch) ? zone.offsetMinutesAt(epoch) : 0;
  const shifted = new Date(epoch + offset * MINUTE_MS);

  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    millisecond: shifted.getUTCMilliseconds(),
    weekday: (shifted.getUTCDay() + 6) % 7
  };
}

/**
 * The wall clock of an instant in the zone as a UTC timestamp: 09:19 in the zone → 09:19 UTC of the same
 * day (to the minute). The difference of two such stamps is the difference on the wall.
 */
export function zonedWallClock(value: DateInput, zone: DisplayZone = DEVICE_ZONE): number {
  const parts = zonedParts(value, zone);

  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

/** Calendar-day number in the zone: the difference of two numbers is "today" (0), "tomorrow" (1)… */
export function zonedDayNumber(value: DateInput, zone: DisplayZone = DEVICE_ZONE): number {
  return Math.floor(zonedWallClock(value, zone) / DAY_MS);
}

/** "2026-12-01" — the calendar day of an instant in the zone; "" for an invalid instant. */
export function zonedDayKey(value: DateInput, zone: DisplayZone = DEVICE_ZONE): string {
  const parts = zonedParts(value, zone);

  if (Number.isNaN(parts.year)) {
    return "";
  }

  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`;
}

/** Year of an instant in the zone. */
export function zonedYear(value: DateInput, zone: DisplayZone = DEVICE_ZONE): number {
  return zonedParts(value, zone).year;
}

function zoneOffsetMs(epochMs: number, zone: DisplayZone) {
  return zone.offsetMinutesAt(epochMs) * MINUTE_MS;
}

/**
 * The instant of a wall-clock moment in the zone. The offset is taken at the guessed instant and then
 * re-evaluated (a DST switch between the two changes it), like the site's `nextZonedMidnight`.
 */
export function zonedInstant(
  clock: { year: number; month: number; day: number; hour?: number; minute?: number },
  zone: DisplayZone = DEVICE_ZONE
): Date {
  const wall = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour ?? 0, clock.minute ?? 0);

  if (!Number.isFinite(wall)) {
    return new Date(Number.NaN);
  }

  const guess = wall - zoneOffsetMs(wall, zone);

  return new Date(wall - zoneOffsetMs(guess, zone));
}

/** 00:00 in the zone of a day key ("2026-12-01"); Invalid Date for a malformed key. */
export function zonedDayStart(key: string, zone: DisplayZone = DEVICE_ZONE): Date {
  const parsed = parseDayKey(key);

  return parsed ? zonedInstant(parsed, zone) : new Date(Number.NaN);
}

/**
 * The next midnight in the zone after `now`: at that moment "today" and "tomorrow" on a screen expire.
 * The offset is re-evaluated for the midnight itself (it differs on a DST switch day).
 */
export function nextZonedMidnight(now: DateInput, zone: DisplayZone = DEVICE_ZONE): Date {
  const epoch = toEpochMs(now);
  const nextMidnightWallClock = (zonedDayNumber(epoch, zone) + 1) * DAY_MS;
  const guess = nextMidnightWallClock - zoneOffsetMs(epoch, zone);

  return new Date(nextMidnightWallClock - zoneOffsetMs(guess, zone));
}

const YEAR_MATTERS_MS = 300 * 24 * 60 * MINUTE_MS;

/** Год у даты пишем, только когда без него непонятно: она дальше десяти месяцев от сегодня. */
export function yearMatters(date: DateInput, now: DateInput): boolean {
  return Math.abs(toEpochMs(date) - toEpochMs(now)) > YEAR_MATTERS_MS;
}

// ───────────────────────────── date-time pickers ─────────────────────────────

/**
 * Reads a picker value "YYYY-MM-DDTHH:mm" as a wall clock of the zone (the device by default) and returns
 * the instant; `null` for an empty or malformed value. Only `.toISOString()` of it goes to the API.
 */
export function parseLocalDateTimeInput(value: string, zone: DisplayZone = DEVICE_ZONE): Date | null {
  const match = DATE_TIME_INPUT_PATTERN.exec(value.trim());

  if (!match) {
    return null;
  }

  const day = parseDayKey(`${match[1]}-${match[2]}-${match[3]}`);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (!day || hour > 23 || minute > 59) {
    return null;
  }

  return zonedInstant({ ...day, hour, minute }, zone);
}

/** The wall clock of an instant in the zone as "YYYY-MM-DDTHH:mm" (picker state); "" for an invalid instant. */
export function toLocalDateTimeInput(value: DateInput | null | undefined, zone: DisplayZone = DEVICE_ZONE): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const parts = zonedParts(value, zone);

  if (Number.isNaN(parts.year)) {
    return "";
  }

  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/** Instant of a day picked in the zone with an optional time (23:59 = "by the end of that day"). */
export function zonedDateTimeOfDay(
  dayKey: string,
  time: { hour: number; minute: number } = { hour: 23, minute: 59 },
  zone: DisplayZone = DEVICE_ZONE
): Date {
  const parsed = parseDayKey(dayKey);

  return parsed ? zonedInstant({ ...parsed, hour: time.hour, minute: time.minute }, zone) : new Date(Number.NaN);
}

/** Whole calendar days in the zone from `from` to `to` ("yesterday" is 1 even if a minute passed). */
export function calendarDaysBetweenZoned(from: DateInput, to: DateInput, zone: DisplayZone = DEVICE_ZONE): number {
  return zonedDayNumber(to, zone) - zonedDayNumber(from, zone);
}

/**
 * [MOBILE] The offset part of the site's `timeZoneLabel` (the «Часовой пояс» line of the settings):
 * «GMT+3», «GMT+5:30», «GMT-3:30», «GMT+0» — what `Intl` prints for `timeZoneName: "shortOffset"` and what
 * the site falls back to when a zone has no name. The zone's name (`longGeneric`) is not ported: the app
 * avoids `Intl` and knows a zone only as an offset function.
 */
export function zoneOffsetLabel(zone: DisplayZone, at: number = Date.now()): string {
  const offset = Math.round(zone.offsetMinutesAt(at));

  if (!Number.isFinite(offset)) {
    return "GMT";
  }

  const sign = offset < 0 ? "-" : "+";
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;

  return `GMT${sign}${hours}${minutes > 0 ? `:${pad(minutes)}` : ""}`;
}
