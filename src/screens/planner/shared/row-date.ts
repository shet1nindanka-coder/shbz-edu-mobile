import { formatClockTime, formatDateTime, formatInZone } from '@/domain/dates';
import { DEVICE_ZONE, zonedYear, type DisplayZone } from '@/domain/time-zone';
import type { Locale } from '@/i18n';

/**
 * «17 нояб.»: the day with the short month in the device zone, the same form every area of the app uses
 * (docs/design/glass-over-paper.md §1a "Dates are short").
 */
export function rowDay(value: string | number, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string | null {
  return formatInZone(value, 'dayMonthShort', locale, zone);
}

/**
 * A moment for the one caption of a list row: «17 нояб., 12:00» within the current year — the year is noise
 * there and costs the caption its end — and the full «17.11.2025, 12:00» for any other year. Device zone.
 */
export function rowDateTime(value: string, now: number, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  if (zonedYear(value, zone) !== zonedYear(now, zone)) return formatDateTime(value, locale, zone);
  const day = rowDay(value, locale, zone);
  return day ? `${day}, ${formatClockTime(value, locale, zone)}` : formatDateTime(value, locale, zone);
}
