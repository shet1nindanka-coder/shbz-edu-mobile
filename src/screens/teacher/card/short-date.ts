// Short dates of the student card (docs/design/glass-over-paper.md §1a «Dates are short»): «13 дек.» and
// «13 дек., 20:00», with the year only outside the current year of the zone («13 дек. 2025»). No React —
// unit-tested in tests/teacher-card.test.ts.
import { formatInZone } from '@/domain/dates';
import { zonedYear, type DisplayZone } from '@/domain/time-zone';
import type { Locale } from '@/lib/i18n';

type DateValue = string | Date;

/** «13 дек.» / «13 Dec»; «13 дек. 2025» when the day is not in the current year of the zone. */
export function shortDay(value: DateValue, now: number, locale: Locale, zone: DisplayZone): string {
  const day = formatInZone(value, 'dayMonthShort', locale, zone);
  if (day === null) return '';
  const year = zonedYear(value, zone);
  return year === zonedYear(now, zone) ? day : `${day} ${year}`;
}

/** «13 дек., 20:00» / «13 Dec, 20:00», with the year outside the current one. */
export function shortDateTime(value: DateValue, now: number, locale: Locale, zone: DisplayZone): string {
  const day = shortDay(value, now, locale, zone);
  const time = formatInZone(value, 'time', locale, zone);
  return day && time ? `${day}, ${time}` : day;
}
