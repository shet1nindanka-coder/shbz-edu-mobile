import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { failedActionText, qk, useApi } from '@/api';
import { HandoutToast, useHandout } from '@/components/lessons';
import { RetryWaitLine, useRetryWait, type RetryWait } from '@/components/retry-wait';
import { UndoToast } from '@/components/undo-toast';
import { keepDots, keepNames, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { useForegroundTimeout } from '@/services/clock';
import { untilReadAgain } from '@/services/query';

import { useDeletedLesson, useNoteDeletedLesson } from './deleted-lesson';
import { dropLesson, invalidateAroundLesson } from './invalidate';
import type { LessonMenuLesson } from './lesson-menu';
import { isFinalRefusal } from './refusal';
import { useLessonMenu, type LessonMenu, type LessonMenuOptions } from './use-lesson-menu';

/** What a closed question has to say stands so long, in front of the teacher. */
const TOLD_MS = 8_000;

export type LessonListMenu = LessonMenu & {
  /** The cool-downs, above the list: the row stays locked after a refusal, and its reason with it. */
  notices: ReactElement;
  /**
   * What came of a menu action, on a card over the dock: the lesson that has another time now, one that has been deleted, here or on its own
   * page, a handout that did not open, a lesson that was not his to delete any more.
   * A sibling of the `Screen`, so the page stays where the finger is: it used to go up to a banner that pushed everything down.
   */
  floating: ReactElement;
  /** Taking a lesson and giving it up are one bucket of the server (`api:open-lesson-lead`). */
  leadWait: RetryWait;
  /** Grows with every lesson that has got another time from here: a list whose rows keep their places (`useStableGroups`) puts itself in order then. */
  moves: number;
};

/**
 * The one lesson menu where a lesson is a row — «Занятия» and «Расписание»: after «Перенести», «Отказаться вести» or a deletion the list is read
 * again in place, and so it is after a refusal: the state has moved under the teacher (the lesson has begun, somebody has deleted it). The
 * question leaves a page that is right already: a deleted lesson is out of every list by then, a moved and a given up one are waited for.
 * Refused, it stays and says why (`shared/refusal`). `listed` — the lesson in the list as it was read last, null — he does not lead it there.
 */
export function useLessonListMenu({ now, testID, listed }: { testID: string } & Pick<LessonMenuOptions, 'now' | 'listed'>): LessonListMenu {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const handout = useHandout();
  const moveWait = useRetryWait();
  const leadWait = useRetryWait();
  const deleteWait = useRetryWait();
  const [moves, setMoves] = useState(0);
  /** Of a question that has closed: the other time of a lesson, or why nothing came of it. The others say it themselves. */
  const [told, setTold] = useState<{ text: string; failed: boolean } | null>(null);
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
    setTold({ text, failed: true });
    return undefined;
  };
  /** Every list that is on the screen; the read that has just been asked for is waited for, not started anew. */
  const readLists = () => {
    const lists = [qk('planner', 'getSchedule'), qk('planner', 'getPlatformSchedule'), qk('planner', 'listLessons')];
    return untilReadAgain(() => Promise.all(lists.map((queryKey) => queryClient.refetchQueries({ queryKey, type: 'active' }, { cancelRefetch: false }))));
  };
  /** The row may have left the picked day, or the page: the card says whose lesson it is and where it stands now. */
  const tellMoved = ({ nameNearTime, studentNames, taken }: LessonMenuLesson, startsAt: string) => {
    const only = taken === 1 ? studentNames[0] : undefined;
    setTold({
      text: format(m.planner.lessonMenu.moved, {
        who: only ? keepNames(only, [only]) : keepDots(nameNearTime),
        when: keepTogether(formatLessonWhen(startsAt, now, locale, dict.planner.common.days, zone)),
      }),
      failed: false,
    });
    setMoves((count) => count + 1);
  };

  const readMoved = (lessonId: string) => {
    invalidateAroundLesson(queryClient);
    // Its class stands in the panel of a tablet, and its page opens from here.
    void queryClient.invalidateQueries({ queryKey: qk('planner', 'getLessonBoard', lessonId) });
  };
  const move = useMutation({
    mutationFn: ({ lesson, startsAt }: { lesson: LessonMenuLesson; startsAt: string }) => api.planner.scheduleLesson(lesson.id, startsAt),
    onMutate: () => setTold(null),
    onSuccess: async (_result, { lesson, startsAt }) => {
      readMoved(lesson.id);
      await readLists();
      tellMoved(lesson, startsAt);
    },
    onError: (error, { lesson }) => {
      // `invalidStartsAt`, `startsAtInPast`, `lessonNotFound`, `alreadyFinished`, `alreadyStarted` (it has begun while the time was picked), no network.
      moveWait.note(error);
      readMoved(lesson.id);
      if (isFinalRefusal(error)) setTold({ text: failedActionText(error, dict.planner.lessonBoard.scheduleFailed), failed: true });
    },
  });

  const leave = useMutation({
    mutationFn: (lesson: LessonMenuLesson) => api.planner.releaseLessonLead(lesson.id),
    onMutate: () => setTold(null),
    onSuccess: async (_result, lesson) => {
      gone(lesson);
      // Its row stays in the schedule and becomes somebody else's: only the server knows what can be done with it now.
      await readLists();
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
    move: {
      run: (lesson, startsAt, done) => move.mutate({ lesson, startsAt }, { onSuccess: () => done(), onError: (error) => done(error) }),
      pending: move.isPending,
      wait: moveWait,
      onHeard: tellMoved,
    },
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
    listed,
  });

  return {
    ...menu,
    leadWait,
    moves,
    notices: <RetryWaitLine seconds={Math.max(moveWait.seconds, leadWait.seconds, deleteWait.seconds, handout.wait.seconds)} testID={`${testID}-wait`} />,
    floating:
      told?.failed ? (
        <UndoToast text={told.text} tone="error" onDismiss={() => setTold(null)} testID={`${testID}-notice`} />
      ) : told ? (
        <UndoToast key={told.text} text={told.text} testID="lesson-moved" />
      ) : deleted !== null ? (
        <UndoToast key={deleted} text={deleted} testID="lesson-deleted" />
      ) : (
        <HandoutToast handout={handout} testID={`${testID}-handout-error`} />
      ),
  };
}
