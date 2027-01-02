import { formatInZone } from '@/domain/dates';
import { keepWhen } from '@/domain/keep-together';
import { formatLessonWhen, lessonUntil, type LessonTimes } from '@/domain/lesson-when';
import { useI18n } from '@/i18n';

/**
 * «завтра, 16:00–17:00» — from when to when a lesson is: the subtitle of its board, the second line of the panel next to the list and of the
 * sheet of somebody else's lesson (98 R27; 102 · 3.3: «60 мин» left the end to be counted). Null for a lesson without a time. One that was
 * finished before its time has its start alone as long as its end by the timetable is ahead (`lessonUntil`). The figures stay with their
 * words when the line breaks.
 */
export function useLessonWhen(now: number): (lesson: LessonTimes) => string | null {
  const { dict, locale, zone } = useI18n();
  return (lesson) => {
    if (!lesson.startsAt) return null;
    const start = keepWhen(formatLessonWhen(lesson.startsAt, now, locale, dict.planner.common.days, zone));
    const end = lessonUntil(lesson, now);
    return end ? `${start}–${formatInZone(end, 'time', locale, zone) ?? ''}` : start;
  };
}
