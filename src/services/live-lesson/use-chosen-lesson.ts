import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useApi } from '@/api';

import { useKeptForm } from '../kept-forms';
import {
  LESSON_CHOICE,
  LESSON_SWITCH_KEY,
  chooseLesson,
  closeFailedSwitch,
  isLessonChoice,
  type LessonChoice,
  type LessonChoiceOutcome,
  type LessonSwitch,
} from './live-lesson';

export type ChosenLesson = {
  /** The lesson he has chosen, while the server calls it open; null — he has not, the server's own pick is shown. */
  chosen: string | null;
  /** He has pressed this one and its answer is on its way: what `liveLessonQuery` holds is still the former lesson. */
  switchingTo: string | null;
  /** The last switch has had no answer, or that lesson is not open any more: the former one stands, «Не удалось открыть занятие». */
  failed: boolean;
  choose: (lessonId: string, options?: { keep?: boolean }) => Promise<LessonChoiceOutcome>;
  /** The words about the failure may go. */
  closeFailure: () => void;
};

const NOTHING: LessonChoice = { lessonId: '' };
const RULES = { empty: NOTHING, isForm: isLessonChoice, isEmpty: ({ lessonId }: LessonChoice) => lessonId === '' };

/** Which of his lessons the student has opened himself; the rules are in the head of `live-lesson.ts`. The functions keep their identity. */
export function useChosenLesson(): ChosenLesson {
  const api = useApi();
  const queryClient = useQueryClient();
  const { value } = useKeptForm<LessonChoice>(LESSON_CHOICE, RULES);
  const { data: next = null } = useQuery<LessonSwitch | null>({ queryKey: LESSON_SWITCH_KEY, queryFn: skipToken, staleTime: Infinity });
  return {
    chosen: value.lessonId || null,
    switchingTo: next !== null && !next.failed ? next.lessonId : null,
    failed: next?.failed === true,
    choose: useCallback((lessonId, options) => chooseLesson(api, queryClient, lessonId, options), [api, queryClient]),
    closeFailure: useCallback(() => closeFailedSwitch(queryClient), [queryClient]),
  };
}
