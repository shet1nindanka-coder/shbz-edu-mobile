import { keepNames, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { plural, useI18n } from '@/i18n';

import { namedStudents } from './told';

/** What the lists know of a lesson: when it is, how many are in it, and by name — as many of them as are known. */
export type LessonAbout = { startsAt: string | null; count: number; names: readonly string[]; /** Nobody yet of an open lesson is said. */ isOpen: boolean };

/**
 * «сегодня, 15:50 · Захар Миронов, Софья Орлова»: the line under the title of a lesson's «⋯». Under the dimmed page the row with its day,
 * time and students is out of sight, and «Удалить занятие» is in this sheet. From four students on — how many they are.
 */
export function useLessonAbout(now: number): (lesson: LessonAbout) => string {
  const { dict, locale, zone } = useI18n();
  const common = dict.planner.common;
  return ({ startsAt, count, names, isOpen }) => {
    const named = namedStudents(names, count);
    const who =
      count === 0
        ? isOpen
          ? dict.planner.lessonsList.nobodyEnrolled
          : null
        : named
          ? keepNames(named.join(', '), named)
          : keepTogether(plural(locale, count, common.studentForms));
    return [startsAt ? keepTogether(formatLessonWhen(startsAt, now, locale, common.days, zone)) : common.noTimeShort, who].filter(Boolean).join(' · ');
  };
}
