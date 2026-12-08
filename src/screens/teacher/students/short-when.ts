import { formatInZone } from '@/domain/dates';
import { DEVICE_ZONE, zonedYear, type DisplayZone } from '@/domain/time-zone';
import type { Locale } from '@/i18n';

/**
 * A moment as the one caption of a row (docs/design/glass-over-paper.md §1a "Dates are short"): «24 нояб.,
 * 16:00» within the user's current year, the full «24.11.2025, 16:00» for any other year — in the user's
 * zone (owner decision 01.12.2026). No React.
 */
export function shortWhen(value: string, now: number, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  const full = formatInZone(value, 'dateTime', locale, zone) ?? '';
  if (zonedYear(value, zone) !== zonedYear(now, zone)) return full;
  const day = formatInZone(value, 'dayMonthShort', locale, zone);
  const time = formatInZone(value, 'time', locale, zone);
  return day && time ? `${day}, ${time}` : full;
}
