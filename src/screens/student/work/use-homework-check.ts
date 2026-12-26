import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { errorText, hasErrorCode, qk, useApi } from '@/api';
import type { GetHomeworkResponse, GetHomeworksResponse, StudentCheckDto } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { mergeQueryData, refreshQueries } from '@/services/query';
import { useEventAnnouncement } from '@/ui';

import { applyCheckToList, applyLatestCheck, applyStartedCheck, isCheckRunning } from './logic';
import { mergeLocalWrite } from './merge-local-write';
import { usePoller } from './use-poller';

export type HomeworkCheckState = {
  /** `PENDING` / `CHECKING` and the status is still being followed. */
  running: boolean;
  starting: boolean;
  /** Five polls in a row failed: the screen no longer knows the status. */
  pollBroken: boolean;
  retryPoll: () => void;
  start: () => void;
  startError: string | null;
  dismissStartError: () => void;
  /** Cool-down after `429 rateLimited` (hourly limit, daily budget) or `503 queueFull`. */
  limit: RetryWait;
};

/**
 * The AI check of a homework (docs/spec/03-student-homework-lesson.md §1 H2.b, §5.2; 90-addendum-5 A.6):
 * starting it and following it with the site's polling loop. A poll answer carries only the check into the
 * cached detail; when the check ends (DONE / FAILED) the detail is read again, as the site's
 * `router.refresh()` does — the batch and the statuses of the poll answer may be older than an upload or
 * a deletion made on this screen meanwhile (`applyLatestCheck`).
 */
export function useHomeworkCheck(options: {
  assignmentId: string;
  check: StudentCheckDto | null;
  /** The detail has been read: until then `check` null means "not known yet", not "never checked". */
  loaded: boolean;
  /** The check is done and the marks it has set are still being read (`isSettling`): its end is told with them. */
  settling: boolean;
  /** The screen is focused and the app is in the foreground. */
  live: boolean;
  /** What a finished check has come to, in the words the page shows (`checkSummary`, the text of the failure); null — nothing. */
  outcomeOf: (check: StudentCheckDto) => string | null;
  onGone: () => void;
}): HomeworkCheckState {
  const { assignmentId, check, loaded, settling, live, outcomeOf, onGone } = options;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.student.check;
  const [startError, setStartError] = useState<string | null>(null);
  const limit = useRetryWait();

  const poll = useCallback(async () => {
    const detailKey = qk('studentWork', 'getHomework', assignmentId);
    let latest;
    try {
      latest = await queryClient.fetchQuery({
        queryKey: qk('studentWork', 'getLatestHomeworkCheck', assignmentId),
        queryFn: ({ signal }) => api.studentWork.getLatestHomeworkCheck(assignmentId, { signal }),
        staleTime: 0,
        // The polling loop counts failures itself.
        retry: false,
      });
    } catch (failure) {
      if (hasErrorCode(failure, 'homeworkNotFound')) onGone();
      throw failure;
    }
    mergeQueryData<GetHomeworkResponse>(queryClient, detailKey, (detail) => applyLatestCheck(detail, latest));
    const status = latest.check?.status;
    // The check ended: the batch (a DONE check detaches it) and the statuses come from a fresh read made
    // now, after every local upload and deletion. The answer is not copied for them.
    // The poll saw a server-side change: `refreshQueries` lets a read already on its way (a realtime
    // re-read) land and follows it with one more, instead of cancelling it.
    if (status === 'DONE' || status === 'FAILED') void refreshQueries(queryClient, { queryKey: detailKey, exact: true });
    if (status === 'DONE') {
      // Statuses were written and the batch was detached: everything derived from them is stale.
      void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks') });
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getHomeworkDeadlines') });
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getNumberDetail') });
      void refreshQueries(queryClient, { queryKey: qk('shell', 'getStreak') });
      void refreshQueries(queryClient, { queryKey: qk('shell', 'listNotifications') });
    } else if (status === 'FAILED') {
      void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks') });
    }
  }, [api, assignmentId, onGone, queryClient]);

  const inFlight = isCheckRunning(check?.status);
  const poller = usePoller({ active: inFlight && live, poll, resetKey: check?.id ?? null });

  const start = useMutation({
    mutationFn: () => api.studentWork.startHomeworkCheck(assignmentId),
    onMutate: () => setStartError(null),
    onSuccess: (result) => {
      mergeLocalWrite<GetHomeworkResponse>(queryClient, qk('studentWork', 'getHomework', assignmentId), (detail) =>
        applyStartedCheck(detail, result.check),
      );
      // The row in the list beside it on a tablet said «фото не отправлено» until the list had been read again.
      const listKey = qk('studentWork', 'listHomeworks');
      mergeQueryData<GetHomeworksResponse>(queryClient, listKey, (list) => applyCheckToList(list, assignmentId, result.check.status));
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
    onError: (failure) => {
      if (hasErrorCode(failure, 'homeworkNotFound')) return onGone();
      setStartError(errorText(failure, t.startFailed));
      limit.note(failure);
      // The server sees another state than the screen (a check already runs, the batch changed, the
      // switch was turned off): read it again.
      if (hasErrorCode(failure, 'alreadyRunning', 'attachPhotosFirst', 'photosChanged', 'noNumbers', 'checkDisabled')) {
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getHomework', assignmentId) });
      }
    },
  });

  const running = inFlight && !poller.broken;

  // The site's live region: a screen reader hears what the page now shows — only while this
  // screen is in front; a change met in the background (the stack stays mounted and keeps polling) is
  // held and the latest one is spoken on return.
  const announce = useEventAnnouncement(live);
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded || settling) return;
    if (!check) {
      // The screen opened with no check at all: the first check the student starts is a change and is
      // announced. Not reset when a check later vanishes from the cache, so its return is not "new".
      announced.current ??= 'none';
      return;
    }
    const signature = `${check.id}:${running ? 'RUNNING' : check.status}`;
    const previous = announced.current;
    announced.current = signature;
    // Nothing is announced for the state the screen opened with.
    if (previous === null || previous === signature) return;
    if (running) announce(`${m.studentWork.check.sent}. ${m.studentWork.check.leave}`);
    else if (!isCheckRunning(check.status)) {
      const outcome = outcomeOf(check);
      if (outcome) announce(outcome);
    }
  }, [announce, check, loaded, m, outcomeOf, running, settling]);

  const { mutate } = start;
  return {
    running,
    starting: start.isPending,
    pollBroken: inFlight && poller.broken,
    retryPoll: poller.retry,
    start: useCallback(() => mutate(), [mutate]),
    startError,
    dismissStartError: useCallback(() => setStartError(null), []),
    limit,
  };
}
