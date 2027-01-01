import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { GetHomeworkResponse, GetHomeworksResponse, StudentCheckDto } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { unsentPhotos } from '@/providers';
import { isOnline } from '@/services/network';
import { mergeLocalWrite, mergeQueryData, refreshQueries } from '@/services/query';
import { useEventAnnouncement } from '@/ui';

import { handInFailureStands, handInReason, keepHandInFailure, serverReason, useHandInFailure, type HandInFailure } from './hand-in-failure';
import { applyCheckToList, applyLatestCheck, applyStartedCheck, isCheckRunning } from './logic';
import { usePoller } from './use-poller';

export type HomeworkCheckState = {
  /** `PENDING` / `CHECKING` and the status is still being followed. */
  running: boolean;
  /** From the press until the server has answered for the hand-in: what is on the phone goes up first. */
  starting: boolean;
  /** Five polls in a row failed: the screen no longer knows the status. */
  pollBroken: boolean;
  retryPoll: () => void;
  /**
   * Hands the homework in. `aiChecks` — with a check; without the AI what is on the phone goes up, and that is all: the photos are with the teacher then.
   * `handedIn` — they are with him before the press, and only the check begins.
   */
  start: (aiChecks: boolean, handedIn?: boolean) => void;
  /** The last hand-in has not come through, and that is still true: also after the page has been left. */
  failure: HandInFailure | null;
  /** What has not been done, in words: «ДЗ не сдано, фото на месте»; null without a failure. */
  failureTitle: string | null;
  dismissFailure: () => void;
  /**
   * The AI was not allowed any more, or switched off, when he pressed: nothing has failed, his photos are with the teacher. The server's words, once —
   * until the next press or the ✕; the page says by itself then who checks (100 R11).
   */
  refused: string | null;
  dismissRefused: () => void;
  /** Cool-down after `429 rateLimited` (hourly limit, daily budget) or `503 queueFull`. */
  limit: RetryWait;
};

type Press = Pick<HandInFailure, 'checkId' | 'photos' | 'handedIn'> & { aiChecks: boolean };

/**
 * Some photos have not reached the server, or it will not take them (`rejected`, a damaged file): nothing is handed in without them, or
 * the marks were set by half of the work. The next press is his own decision: he has read by then which one it was.
 */
class PhotosLeftError extends Error {
  constructor(readonly rejected: number) {
    super();
  }
}

/**
 * The AI check of a homework (docs/spec/03-student-homework-lesson.md §1 H2.b, §5.2; 90-addendum-5 A.6):
 * starting it and following it with the site's polling loop. A poll answer carries only the check into the
 * cached detail; when the check ends (DONE / FAILED) the detail is read again, as the site's
 * `router.refresh()` does — the batch and the statuses of the poll answer may be older than an upload or
 * a deletion made on this screen meanwhile (`applyLatestCheck`). Without the AI (100 §5.6) the same press sends the photos alone.
 */
export function useHomeworkCheck(options: {
  assignmentId: string;
  check: StudentCheckDto | null;
  /** The detail has been read: until then `check` null means "not known yet", not "never checked". */
  loaded: boolean;
  /** The check is done and the marks it has set are still being read (`isSettling`): its end is told with them. */
  settling: boolean;
  /** Everything a hand-in takes now, attached or on the phone alone; without the AI 0 when nothing is left on the phone — all is handed in. */
  photos: number;
  /** Photos wait that the running check does not have: they are what is said of it. */
  others: boolean;
  /** The homework has more than one number: several of them may go in one hand-in. */
  several: boolean;
  /** The screen is focused and the app is in the foreground. */
  live: boolean;
  /** What a finished check has come to, in the words the page shows (`checkSummary`, the text of the failure); null — nothing. */
  outcomeOf: (check: StudentCheckDto) => string | null;
  onGone: () => void;
}): HomeworkCheckState {
  const { assignmentId, check, loaded, settling, photos, others, several, live, outcomeOf, onGone } = options;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const copy = m.studentWork.check;
  const { startFailed } = dict.student.check;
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

  // The site's live region: a screen reader hears what the page now shows — only while this
  // screen is in front; a change met in the background (the stack stays mounted and keeps polling) is
  // held and the latest one is spoken on return.
  const announce = useEventAnnouncement(live);
  const [refused, setRefused] = useState<string | null>(null);

  const checkId = check?.id ?? null;
  const start = useMutation({
    mutationFn: async ({ aiChecks }: Press) => {
      // Without the internet nothing sets off: «Загружаем… 0%» would only come and go.
      if (!isOnline()) throw ApiError.network('');
      const { left, rejected } = await unsentPhotos.send(assignmentId);
      if (left > 0 || rejected > 0) throw new PhotosLeftError(rejected);
      return aiChecks ? api.studentWork.startHomeworkCheck(assignmentId) : null;
    },
    onMutate: () => {
      setRefused(null);
      keepHandInFailure(queryClient, assignmentId, null);
    },
    onSuccess: (result) => {
      if (result === null) {
        // With the teacher: there is nothing to follow, the page is read again and says who checks.
        announce(copy.sent);
        void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getHomework', assignmentId), exact: true });
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'listHomeworks') });
        return;
      }
      mergeLocalWrite<GetHomeworkResponse>(queryClient, qk('studentWork', 'getHomework', assignmentId), (detail) =>
        applyStartedCheck(detail, result.check),
      );
      // The row in the list beside it on a tablet said «фото не сдано» until the list had been read again.
      const listKey = qk('studentWork', 'listHomeworks');
      mergeQueryData<GetHomeworksResponse>(queryClient, listKey, (list) => applyCheckToList(list, assignmentId, result.check.status));
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
    // Written down by the options of the mutation, not of the press: they run also when the page is gone by then.
    onError: (failure, press) => {
      if (hasErrorCode(failure, 'homeworkNotFound')) return onGone();
      // The page did not know that the AI is off for him: read again, it says who checks, and his photos are there.
      if (hasErrorCode(failure, 'noConsent', 'checkDisabled')) {
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getHomework', assignmentId) });
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'listHomeworks') });
        const said = serverReason(failure);
        setRefused(said);
        if (said) announce(said);
        return;
      }
      const rejected = failure instanceof PhotosLeftError ? failure.rejected : 0;
      keepHandInFailure(queryClient, assignmentId, { checkId: press.checkId, photos: press.photos - rejected, reason: handInReason(failure, { tooOften: copy.tooOften, many: several ? copy.tooOftenMany : undefined }), rejected: rejected > 0, handedIn: press.handedIn, spoken: false });
      limit.note(failure);
      // Only the answer may have been lost: a check newer than the press says that it was handed in.
      if (isNetworkError(failure)) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getHomework', assignmentId), exact: true });
      // The server sees another state than the screen (a check already runs, the batch changed): read it again.
      if (hasErrorCode(failure, 'alreadyRunning', 'attachPhotosFirst', 'photosChanged', 'noNumbers')) {
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getHomework', assignmentId) });
      }
    },
  });

  const running = inFlight && !poller.broken;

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
    if (running) announce(`${copy.sent}. ${others ? copy.othersLater : copy.leave}`);
    else if (!isCheckRunning(check.status)) {
      const outcome = outcomeOf(check);
      if (outcome) announce(outcome);
    }
  }, [announce, check, copy, loaded, others, outcomeOf, running, settling]);

  // It stands until it has been handed in, closed, or is about other photos by now.
  const kept = useHandInFailure(assignmentId);
  const failure = !loaded || !handInFailureStands(kept, { checkId, photos }) ? null : kept;
  const failureTitle = failure === null ? null : failure.rejected ? copy.failedRejected : failure.handedIn ? startFailed : copy.failed;
  const over = loaded && kept !== null && failure === null;
  useEffect(() => {
    if (over) keepHandInFailure(queryClient, assignmentId, null);
  }, [assignmentId, over, queryClient]);
  useEffect(() => {
    if (!live || !failure || failure.spoken) return;
    keepHandInFailure(queryClient, assignmentId, { ...failure, spoken: true });
    announce([failureTitle?.replace(/\.$/, ''), failure.reason].filter(Boolean).join('. '));
  }, [announce, assignmentId, failure, failureTitle, live, queryClient]);

  const { mutate, isPending } = start;
  return {
    running,
    starting: isPending,
    pollBroken: inFlight && poller.broken,
    retryPoll: poller.retry,
    start: useCallback(
      (aiChecks, handedIn = false) => {
        if (!isPending) mutate({ checkId, photos, aiChecks, handedIn });
      },
      [checkId, isPending, mutate, photos],
    ),
    failure,
    failureTitle,
    dismissFailure: useCallback(() => keepHandInFailure(queryClient, assignmentId, null), [assignmentId, queryClient]),
    refused,
    dismissRefused: useCallback(() => setRefused(null), []),
    limit,
  };
}
