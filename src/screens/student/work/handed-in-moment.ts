import { formatInZone } from '@/domain/dates';
import type { DisplayZone } from '@/domain/time-zone';
import type { Locale } from '@/i18n';

/** «25 декабря, 19:05» — when photos were handed in, in the title of the viewer: the same words while they are being checked and after it. */
export function handedInMoment(sentAt: string, locale: Locale, zone: DisplayZone): string {
  return [formatInZone(sentAt, 'dayMonth', locale, zone), formatInZone(sentAt, 'time', locale, zone)].filter(Boolean).join(', ');
}
