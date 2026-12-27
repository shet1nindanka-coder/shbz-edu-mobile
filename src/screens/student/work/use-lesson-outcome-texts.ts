import { useMemo } from 'react';

import { useI18n } from '@/i18n';

import type { LessonOutcomeTexts } from './logic';

/** The words of `lessonOutcome`: the site's, and the app's own where the site's one word leaves a question. */
export function useLessonOutcomeTexts(): LessonOutcomeTexts {
  const { dict, m } = useI18n();
  return useMemo(() => {
    const { results, verdicts } = dict.student.lessonView;
    const own = m.studentWork.lesson;
    return {
      accepted: results.SOLVED,
      partial: own.partial,
      redo: results.NOT_SOLVED,
      skipped: results.SKIPPED,
      correct: verdicts.CORRECT,
      teacher: verdicts.UNCERTAIN,
      unclear: own.unclear,
      skippedToday: own.skippedToday,
    };
  }, [dict, m]);
}
