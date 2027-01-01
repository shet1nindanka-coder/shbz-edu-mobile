import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { failedActionText, qk, useApi } from '@/api';
import { HandoutToast, useHandout } from '@/components/lessons';
import { RetryWaitLine, useRetryWait, type RetryWait } from '@/components/retry-wait';
import { UndoToast } from '@/components/undo-toast';
import { useI18n } from '@/i18n';
import { useForegroundTimeout } from '@/services/clock';
import { untilReadAgain } from '@/services/query';

import { useDeletedLesson, useNoteDeletedLesson } from './deleted-lesson';
import { dropLesson, invalidateAroundLesson } from './invalidate';
import type { LessonMenuLesson } from './lesson-menu';
import { isFinalRefusal } from './refusal';
import { useLessonMenu, type LessonMenu } from './use-lesson-menu';

/** Why a question has closed without doing anything stands so long, in front of the teacher. */
const TOLD_MS = 8_000;

export type LessonListMenu = LessonMenu & {
  /** The cool-downs, above the list: the row stays locked after a refusal, and its reason with it. */
  notices: ReactElement;
  /**
   * What came of a menu action, on a card over the dock: the lesson that has been deleted, here or on its own page, a handout that did not
   * open, a lesson that was not his to delete any more.
   * A sibling of the `Screen`, so the page stays where the finger is: it used to go up to a banner that pushed everything down.
   */
  floating: ReactElement;
  /** Taking a lesson and giving it up are one bucket of the server (`api:open-lesson-lead`). */
  leadWait: RetryWait;
};

/**
 * The one lesson menu where a lesson is a row — «Занятия» and «Расписание»: after «Отказаться вести» or a deletion the list is read again
 * in place, and so it is after a refusal: the state has moved under the teacher (the lesson has begun, somebody has deleted it). The
 * question leaves a page that is right already: a deleted lesson is out of every list by then, a given up one is waited for. Refused, it
 * stays and says why (`shared/refusal`). `leads` — whether the viewer leads that lesson in the list as it was read last.
 */
export function useLessonListMenu({ now, testID, leads }: { now: number; testID: string; leads: (lessonId: string) => boolean }): LessonListMenu {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, zone } = useI18n();
  const handout = useHandout();
  const leadWait = useRetryWait();
  const deleteWait = useRetryWait();
  /** Of a question that has closed for good; the others say it themselves. */
  const [told, setTold] = useState<string | null>(null);
  useForegroundTimeout(told !== null, TOLD_MS, () => setTold(null));
  const noteDeleted = useNoteDeletedLesson(now);
  const deleted = useDeletedLesson();

  const gone = (lesson: LessonMenuLesson) => {
    queryClient.removeQueries({ queryKey: qk('planner', 'getLessonBoard', lesson.id) });
    // The lesson also leaves the student card, its attendance and the statistics — the same set the board itself refreshes.
    invalidateAroundLesson(queryClient);
  };
  /** The words the question stays with; undefined — it closes, and the page says why. */
  const refused = (error: unknown, fallback: string): string | undefined => {
    const text = failedActionText(error, fallback);
    if (!isFinalRefusal(error)) return text;
    setTold(text);
    return undefined;
  };

  const leave = useMutation({
    mutationFn: (lesson: LessonMenuLesson) => api.planner.releaseLessonLead(lesson.id),
    onMutate: () => setTold(null),
    onSuccess: async (_result, lesson) => {
      gone(lesson);
      // Its row stays in the schedule and becomes somebody else's: only the server knows what can be done with it now.
      const lists = [qk('planner', 'getSchedule'), qk('planner', 'listLessons')];
      await untilReadAgain(() => Promise.all(lists.map((queryKey) => queryClient.refetchQueries({ queryKey, type: 'active' }, { cancelRefetch: false }))));
    },
    onError: (error) => {
      // `releaseClosed` (the lesson has begun meanwhile), `lessonNotFound`, `leadFailed`, no network.
      leadWait.note(error);
      invalidateAroundLesson(queryClient);
    },
  });
  const remove = useMutation({
    mutationFn: (lesson: LessonMenuLesson) => api.planner.deleteLesson(lesson.id),
    onMutate: () => setTold(null),
    onSuccess: (_result, lesson) => {
      noteDeleted(lesson);
      dropLesson(queryClient, lesson.id, zone);
      gone(lesson);
    },
    onError: (error) => {
      // `lessonNotFound` — somebody has already removed it; `deleteOnlyPrimary`, no network.
      deleteWait.note(error);
      invalidateAroundLesson(queryClient);
    },
  });

  const menu = useLessonMenu({
    now,
    handout,
    leave: {
      run: (lesson, done) => leave.mutate(lesson, { onSuccess: () => done(), onError: (error) => done(refused(error, dict.planner.lessonBoard.manage.leaveFailed)) }),
      pending: leave.isPending,
      wait: leadWait,
    },
    remove: {
      run: (lesson, done) => remove.mutate(lesson, { onSuccess: () => done(), onError: (error) => done(refused(error, dict.planner.lessonDelete.failed)) }),
      pending: remove.isPending,
      wait: deleteWait,
    },
    stillThere: leads,
  });

  return {
    ...menu,
    leadWait,
    notices: <RetryWaitLine seconds={Math.max(leadWait.seconds, deleteWait.seconds, handout.wait.seconds)} testID={`${testID}-wait`} />,
    floating:
      told !== null ? (
        <UndoToast text={told} tone="error" onDismiss={() => setTold(null)} testID={`${testID}-notice`} />
      ) : deleted !== null ? (
        <UndoToast key={deleted} text={deleted} testID="lesson-deleted" />
      ) : (
        <HandoutToast handout={handout} testID={`${testID}-handout-error`} />
      ),
  };
}
