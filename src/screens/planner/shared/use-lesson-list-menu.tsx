import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { errorText, qk, useApi } from '@/api';
import { HandoutNotice, useHandout } from '@/components/lessons';
import { RetryWaitLine, useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { Notice } from '@/ui';

import { dropLesson, invalidateAroundLesson, untilReadAgain } from './invalidate';
import type { LessonMenuLesson } from './lesson-menu';
import { useLessonMenu, type LessonMenu } from './use-lesson-menu';

export type LessonListMenu = LessonMenu & {
  /** What did not come of a menu action, above the list — its sheet has closed by then (99 §6.3); with it the cool-downs. */
  notices: ReactElement;
  /** Another object for every refusal: a page that scrolls comes up to it. */
  failure: object | null;
  /** Taking a lesson and giving it up are one bucket of the server (`api:open-lesson-lead`). */
  leadWait: RetryWait;
};

/**
 * The one lesson menu where a lesson is a row — «Занятия» and «Расписание»: after «Отказаться вести» or a deletion the list is read again
 * in place, and so it is after a refusal: the state has moved under the teacher (the lesson has begun, somebody has deleted it). The
 * question leaves a page that is right already: a deleted lesson is out of every list by then, a given up one is waited for.
 */
export function useLessonListMenu({ now, testID }: { now: number; testID: string }): LessonListMenu {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, zone } = useI18n();
  const handout = useHandout();
  const leadWait = useRetryWait();
  const deleteWait = useRetryWait();
  const [failure, setFailure] = useState<{ text: string } | null>(null);

  const gone = (lesson: LessonMenuLesson) => {
    queryClient.removeQueries({ queryKey: qk('planner', 'getLessonBoard', lesson.id) });
    // The lesson also leaves the student card, its attendance and the statistics — the same set the board itself refreshes.
    invalidateAroundLesson(queryClient);
  };
  const refused = (error: unknown, fallback: string) => {
    setFailure({ text: errorText(error, fallback) });
    invalidateAroundLesson(queryClient);
  };

  const leave = useMutation({
    mutationFn: (lesson: LessonMenuLesson) => api.planner.releaseLessonLead(lesson.id),
    onMutate: () => setFailure(null),
    onSuccess: async (_result, lesson) => {
      gone(lesson);
      // Its row stays in the schedule and becomes somebody else's: only the server knows what can be done with it now.
      const lists = [qk('planner', 'getSchedule'), qk('planner', 'listLessons')];
      await untilReadAgain(() => Promise.all(lists.map((queryKey) => queryClient.refetchQueries({ queryKey, type: 'active' }, { cancelRefetch: false }))));
    },
    onError: (error) => {
      leadWait.note(error);
      // `releaseClosed` (the lesson has begun meanwhile), `lessonNotFound`, `leadFailed`, no network.
      refused(error, dict.planner.lessonBoard.manage.leaveFailed);
    },
  });
  const remove = useMutation({
    mutationFn: (lesson: LessonMenuLesson) => api.planner.deleteLesson(lesson.id),
    onMutate: () => setFailure(null),
    onSuccess: (_result, lesson) => {
      dropLesson(queryClient, lesson.id, zone);
      gone(lesson);
    },
    onError: (error) => {
      deleteWait.note(error);
      // `lessonNotFound` — somebody has already removed it; `deleteOnlyPrimary`, no network.
      refused(error, dict.planner.lessonDelete.failed);
    },
  });

  const menu = useLessonMenu({
    now,
    handout,
    leave: { run: (lesson, done) => leave.mutate(lesson, { onSettled: done }), pending: leave.isPending, wait: leadWait },
    remove: { run: (lesson, done) => remove.mutate(lesson, { onSettled: done }), pending: remove.isPending, wait: deleteWait },
  });

  return {
    ...menu,
    failure: failure ?? handout.failure,
    leadWait,
    notices: (
      <>
        {failure ? (
          <Notice tone="error" text={failure.text} onDismiss={() => setFailure(null)} dismissLabel={m.common.actions.close} testID={`${testID}-notice`} />
        ) : null}
        {/* The row stays locked after a dismissed notice: the reason stays with it. */}
        <RetryWaitLine seconds={Math.max(leadWait.seconds, deleteWait.seconds)} testID={`${testID}-wait`} />
        <HandoutNotice handout={handout} testID={`${testID}-handout-error`} />
      </>
    ),
  };
}
