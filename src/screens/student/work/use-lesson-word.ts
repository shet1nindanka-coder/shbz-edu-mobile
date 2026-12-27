import { useEffect, useRef } from 'react';

import type { HomeworkNumberStatus, LessonItemDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { keepTimes } from '@/domain/keep-together';
import { dayOffset } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { useLessonRecord } from '@/providers';
import { useEventAnnouncement } from '@/ui';

import { lessonWord } from '../study/number-model';
import { lessonCheckErrorText } from './lesson-check-error';
import { isCheckRunning, type LessonOutcome } from './logic';
import { useLessonOutcomeTexts } from './use-lesson-outcome-texts';
import { useScreenLive } from './use-screen-live';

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
    /** A homework asks: its words name the lesson. */
    inHomework?: boolean;
    /** Server-corrected now. */
    nowMs: number;
  },
): LessonOutcome | null {
  const { dict, m, locale, zone } = useI18n();
  const outcome = useLessonOutcomeTexts();
  const record = useLessonRecord(number?.id ?? '');
  if (!number) return null;
  const { item, checkedAt, inHomework, nowMs } = said;
  const t = m.student.number;
  const word = lessonWord(
    { status: number.status, item, record, checkedAt, inHomework, now: nowMs },
    {
      outcome,
      checking: dict.student.lessonView.checking,
      failure: (code) => lessonCheckErrorText(code, dict, m),
      handedIn: t.handedInAtLesson,
      waits: t.waitsAfterLesson,
      unclear: t.unclearAfterLesson,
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

/** A lesson has judged the number, or has a solution of it: its mark may be of that lesson. */
export function useHasLessonSpoken(homeworkNumberId: string, item: Pick<LessonItemDto, 'result' | 'submission'> | null): boolean {
  const record = useLessonRecord(homeworkNumberId);
  return record !== null || (item !== null && (item.submission !== null || item.result !== null));
}

/** The end of a check of the lesson, spoken where the number is open: what the page was opened with is read by the finger. */
export function useHearLessonWord(word: LessonOutcome | null, item: Pick<LessonItemDto, 'submission'> | null): void {
  const announce = useEventAnnouncement(useScreenLive());
  const checking = isCheckRunning(item?.submission?.status);
  const wasChecking = useRef(false);
  const heard = checking || !word ? null : [word.text, word.remark].filter(Boolean).join('. ');
  useEffect(() => {
    if (wasChecking.current && !checking && heard) announce(heard);
    wasChecking.current = checking;
  }, [announce, checking, heard]);
}
