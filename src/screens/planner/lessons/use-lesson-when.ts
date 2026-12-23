import { keepTogether, keepWhen } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';

/**
 * «завтра, 16:00 · 60 мин» — when a lesson is and how long: the subtitle of its board and the second line of the panel next
 * to the list (98 R27). Null for a lesson without a time. The figures stay with their words when the line breaks.
 */
export function useLessonWhen(now: number): (lesson: { startsAt: string | null; durationMinutes: number }) => string | null {
  const { dict, locale, zone } = useI18n();
  const common = dict.planner.common;
  return (lesson) => {
    if (!lesson.startsAt) return null;
    const minutes = keepTogether(format(common.minutesShort, { n: lesson.durationMinutes }));
    return `${keepWhen(formatLessonWhen(lesson.startsAt, now, locale, common.days, zone))}\u00a0· ${minutes}`;
  };
}
