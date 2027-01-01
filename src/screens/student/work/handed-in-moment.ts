import { formatInZone } from '@/domain/dates';
import { formatLessonWhen, type NearDayTexts } from '@/domain/lesson-when';
import { yearMatters, zonedDayNumber, type DisplayZone } from '@/domain/time-zone';
import type { Locale } from '@/i18n';

/**
 * «25 декабря, 19:05» — when photos were handed in, in the title of the viewer: the same words while they are being checked and after it. `near` — «сегодня,
 * 16:42», «вчера, 19:05» where the line stands on a page: the day is looked for there, not read as a date. The year from 300 days on.
 */
export function handedInMoment(sentAt: string, locale: Locale, zone: DisplayZone, near?: { now: number; days: NearDayTexts }): string {
  if (near) {
    const ago = zonedDayNumber(near.now, zone) - zonedDayNumber(sentAt, zone);
    // A device clock that is behind the server's puts a photo of this minute into «tomorrow».
    if (ago <= 1) return formatLessonWhen(sentAt, ago < 0 ? sentAt : near.now, locale, near.days, zone);
  }
  const day = formatInZone(sentAt, near && yearMatters(sentAt, near.now) ? 'shortDate' : 'dayMonth', locale, zone);
  return [day, formatInZone(sentAt, 'time', locale, zone)].filter(Boolean).join(', ');
}
