import type { HomeworkNumberStatus, LessonItemDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { keepTimes } from '@/domain/keep-together';
import { dayOffset } from '@/domain/schedule-view';
import { checkErrorText } from '@/domain/solution-check-error-text';
import { format, useI18n } from '@/i18n';
import { useLessonRecord } from '@/providers';

import { lessonWord } from '../study/number-model';
import type { LessonOutcome } from './logic';
import { useLessonOutcomeTexts } from './use-lesson-outcome-texts';

/**
 * What a lesson has said of a number (`lessonWord`), ready to be shown: on the page of the number and on its card in a homework.
 * Nothing is asked of the server: the lesson that is on (`item`) is given by the page, the one that is over is what the phone has kept.
 * `item` null — a page that is not about the lesson: what has been handed in there is named by the lesson, «На занятии: перерешай».
 */
export function useLessonWord(
  number: { id: string; status: HomeworkNumberStatus | null } | null | undefined,
  said: {
    /** The number on the lesson that is on (`numberPlace`). */
    item: Pick<LessonItemDto, 'result' | 'submission'> | null;
    /** When what a homework says of the number was handed in: the newer one speaks. */
    checkedAt: string | null;
    /** Server-corrected now. */
    nowMs: number;
  },
): LessonOutcome | null {
  const { dict, m, locale, zone } = useI18n();
  const outcome = useLessonOutcomeTexts();
  const record = useLessonRecord(number?.id ?? '');
  if (!number) return null;
  const { item, checkedAt, nowMs } = said;
  const t = m.student.number;
  const word = lessonWord(
    { status: number.status, item, record, checkedAt, now: nowMs },
    {
      outcome,
      checking: dict.student.lessonView.checking,
      failure: (code) => checkErrorText(code, dict.student.checkErrors),
      handedIn: t.handedInAtLesson,
      waits: t.waitsAfterLesson,
      redo: t.redoAfterLesson,
      when: (submittedAt) => {
        const { today, yesterday } = dict.planner.common.days;
        const offset = dayOffset(new Date(submittedAt), new Date(nowMs), zone);
        const day = offset === 0 ? today : offset === -1 ? yesterday : (formatInZone(submittedAt, 'dayMonth', locale, zone) ?? '');
        return format(dict.planner.lessonBoard.live.atTime, { day, time: formatInZone(submittedAt, 'time', locale, zone) ?? '' });
      },
    },
  );
  return word && { ...word, text: keepTimes(word.text) };
}
