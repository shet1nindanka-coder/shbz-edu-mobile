import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { hasErrorCode, qk, useApi } from '@/api';
import type { ActiveLessonDto, GetLessonResponse } from '@/api/types';
import { mergeQueryData, refreshQueries } from '@/services/query';

import { applyLessonState, hasRunningSubmission } from './logic';
import { usePoller } from './use-poller';

export type LessonChecks = {
  /** One look at the state of the lesson, out of turn. */
  poll: () => Promise<void>;
  /** Something is being checked, and the lesson has not answered several times in a row. */
  broken: boolean;
  retry: () => void;
};

/**
 * Follows the checks of a live lesson while one of `items` is running, and folds every answer into the kept lesson. For the page of the
 * lesson and for the page of one number: the latter waited for ever («Задан на занятии» and nothing else), until «Занятие» was opened.
 * `epoch` — grows with every hand-in: the loop starts over with a clean counter of failures.
 */
export function useLessonChecks(lesson: Pick<ActiveLessonDto, 'lessonId' | 'items'> | null, live: boolean, epoch = 0): LessonChecks {
  const api = useApi();
  const queryClient = useQueryClient();
  const lessonId = lesson?.lessonId ?? '';

  const poll = useCallback(async () => {
    const lessonKey = qk('studentWork', 'getLiveLesson');
    let state;
    try {
      state = await queryClient.fetchQuery({
        queryKey: qk('studentWork', 'getLiveLessonState', lessonId),
        queryFn: ({ signal }) => api.studentWork.getLiveLessonState(lessonId, { signal }),
        staleTime: 0,
        // The polling loop counts failures itself.
        retry: false,
      });
    } catch (failure) {
      // Poll answers are server-driven: re-read without cancelling a read already on its way
      // (`refreshQueries`); only the student's own writes below cancel on purpose.
      if (hasErrorCode(failure, 'lessonNotFound')) void refreshQueries(queryClient, { queryKey: lessonKey, exact: true });
      throw failure;
    }
    // `applyLessonState` keeps an item's submission when the answer is older than it (read on the server
    // before a photo sent from here), so the item stays "checking" and the loop keeps polling until the
    // server state catches up.
    let resultChanged = false;
    mergeQueryData<GetLessonResponse>(queryClient, lessonKey, (current) => {
      if (!current.active || current.active.lessonId !== lessonId) return current;
      const merged = applyLessonState(current, state);
      resultChanged = merged.resultChanged;
      return merged.next;
    });
    if (resultChanged) {
      // A lesson result is mirrored into the number's status: homework screens and the streak are stale.
      void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks') });
      void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getHomework') });
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getHomeworkDeadlines') });
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getNumberDetail') });
      void refreshQueries(queryClient, { queryKey: qk('shell', 'getStreak') });
    }
    // The scheduled end was reached or the teacher finished early: the tab returns to the waiting state.
    if (state.status !== 'ACTIVE') void refreshQueries(queryClient, { queryKey: lessonKey, exact: true });
  }, [api, lessonId, queryClient]);

  const checking = lesson !== null && hasRunningSubmission(lesson.items);
  const { broken, retry } = usePoller({ active: checking && live, poll, resetKey: `${lessonId}:${epoch}` });
  return { poll, broken: checking && broken, retry };
}
