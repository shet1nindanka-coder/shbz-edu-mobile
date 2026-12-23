import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { errorText, hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { ActiveLessonDto, GetLessonResponse, LessonItemDto, PhotoUpload } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { LESSON_SUBMISSION_MAX_TOTAL_BYTES } from '@/domain/lesson-live';
import { retryUntilDone } from '@/domain/retry-until-done';
import { checkErrorText } from '@/domain/solution-check-error-text';
import { format, useI18n } from '@/i18n';
import { useIsOnline } from '@/services/network';
import { mergeQueryData, refreshQueries } from '@/services/query';
import { useEventAnnouncement } from '@/ui';

import { applyLessonState, applySubmission, hasRunningSubmission, isCheckRunning, lessonItemChip, trackLessonOutcomes } from './logic';
import { mergeLocalWrite } from './merge-local-write';
import { canSendAgain, joinAnswer } from './sync-model';
import { usePoller } from './use-poller';

export type LiveLessonState = {
  /** Sends the photos of one item for checking. */
  submit: (item: LessonItemDto, files: PhotoUpload[]) => void;
  /** Item whose photos are being uploaded right now; every submit control is off meanwhile. */
  uploadingItemId: string | null;
  /** 0..100 of that upload. */
  uploadPercent: number;
  /** Last failed submit per item id. */
  submitErrors: Record<string, string>;
  /**
   * Items whose last hand-in may be sent once more: the shots are kept, because a camera shot is nowhere else
   * (95-sync-student §2.2 item 6).
   */
  canResend: (itemId: string) => boolean;
  /** Sends the kept shots of the item again. */
  resend: (item: LessonItemDto) => void;
  /** The student takes new shots, or closes a notice that offers no «Повторить»: the error goes, and the kept shots with it. */
  forgetFailed: (itemId: string) => void;
  pollBroken: boolean;
  retryPoll: () => void;
  /** Cool-down after `429 rateLimited` (the hourly limit), `503 queueFull` or `503 serverBusy`. */
  limit: RetryWait;
};

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

/**
 * The moving parts of a live lesson (docs/spec/03-student-homework-lesson.md §1 L2, §5.2; 90-addendum-5
 * A.5.8 – A.5.10, A.6; 95-sync-student §2.2, §2.3, §2.5): the "I am in class" call, submitting photos per item —
 * with the shots of a failed hand-in kept for «Повторить» — and following the checks with the site's polling loop. Every answer is folded into the cached lesson, so the cards, the summary
 * and the lock of the extra part follow without re-reading the whole lesson.
 */
export function useLiveLesson(lesson: ActiveLessonDto, live: boolean): LiveLessonState {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.student.lessonView;
  const lessonId = lesson.lessonId;

  const [uploading, setUploading] = useState<{ itemId: string; percent: number } | null>(null);
  const [submitErrors, setSubmitErrors] = useState<Record<string, string>>({});
  /** The shots of failed hand-ins by item, and the item's hand-in at the time they were sent. */
  const [kept, setKept] = useState<Record<string, { files: PhotoUpload[]; submissionId: string | null }>>({});
  // Grows with every accepted submission: the polling loop starts over with a clean failure counter.
  const [submitEpoch, setSubmitEpoch] = useState(0);
  const limit = useRetryWait();

  // Only the answer may have been lost: the shots are there, and the number says so by a hand-in newer than the one it had.
  // The notice about the failure is not true any more.
  const arrived = lesson.items.filter(({ id, submission: now }) => id in kept && (now?.id ?? null) !== kept[id].submissionId);
  if (arrived.length > 0) {
    setKept((current) => arrived.reduce((rest, { id }) => withoutKey(rest, id), current));
    setSubmitErrors((current) => arrived.reduce((rest, { id }) => withoutKey(rest, id), current));
  }

  // "I am in class": attendance and the teacher's hours hang on this call, and the student does not know about it. So
  // it is one of the two calls that are repeated by themselves (96 R38): after no answer, `429` or `5xx` in 3, 10, 30 and
  // then every 60 s, at once when the connection is back, and only while the tab is in front. Any other refusal ends
  // it; the next entry into the tab starts it again if it has not arrived. Idempotent, and a failure is never shown.
  const online = useIsOnline();
  const { mutateAsync: sendJoin } = useMutation({ mutationFn: (id: string) => api.studentWork.joinLesson(id) });
  const joinedFor = useRef<string | null>(null);
  const joining = useRef<ReturnType<typeof retryUntilDone> | null>(null);
  useEffect(() => {
    if (!live || joinedFor.current === lessonId) return;
    const loop = retryUntilDone(async () => {
      try {
        const { joinedAt } = await sendJoin(lessonId);
        joinedFor.current = lessonId;
        mergeQueryData<GetLessonResponse>(queryClient, qk('studentWork', 'getLiveLesson'), (current) =>
          current.active && current.active.lessonId === lessonId
            ? { ...current, active: { ...current.active, joinedAt } }
            : current,
        );
        return true;
      } catch (failure) {
        // The lesson is over or was removed: let the tab go back to the waiting state.
        if (hasErrorCode(failure, 'lessonNotActive', 'lessonNotFound')) {
          joinedFor.current = lessonId;
          void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
        }
        return joinAnswer(failure);
      }
    });
    joining.current = loop;
    return () => {
      loop.stop();
      joining.current = null;
    };
  }, [lessonId, live, queryClient, sendJoin]);
  useEffect(() => {
    if (online) joining.current?.retryNow();
  }, [online]);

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

  // The outcome of a photo the student is waiting for is spoken: the "checking" line it replaces was the
  // only live region, and the chip, the comment and the failure line that appear instead have none (an
  // `alert` role is silent on Android, iOS has no live regions). One direct announcement per finished
  // check, on both platforms, and nothing for the state the screen opened with (`trackLessonOutcomes`).
  // Only the screen the student is on speaks (another tab can be updated by a realtime re-read): an
  // outcome met in the background is held and spoken on return (`useEventAnnouncement`).
  const announce = useEventAnnouncement(live);
  const describeOutcome = useCallback(
    (item: Pick<LessonItemDto, 'number' | 'result' | 'submission'>): string | null => {
      const { submission } = item;
      if (!submission) return null;
      if (submission.status === 'FAILED') {
        return format(m.studentWork.lesson.outcomeA11y, { number: item.number, outcome: checkErrorText(submission.errorCode, dict.student.checkErrors) });
      }
      const chip = lessonItemChip(item);
      const label = chip?.kind === 'result' ? t.results[chip.result] : chip?.kind === 'verdict' ? t.verdicts[chip.verdict] : '';
      const outcome = [label, submission.comment ?? ''].filter((part) => part.trim() !== '').join('. ');
      return outcome ? format(m.studentWork.lesson.outcomeA11y, { number: item.number, outcome }) : null;
    },
    [dict.student.checkErrors, m.studentWork.lesson.outcomeA11y, t],
  );
  const runningSeen = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    const tracked = trackLessonOutcomes(runningSeen.current, lesson.items);
    runningSeen.current = tracked.running;
    if (tracked.finished.length === 0) return;
    const texts = tracked.finished.flatMap((itemId) => {
      const item = lesson.items.find((candidate) => candidate.id === itemId);
      return (item && describeOutcome(item)) ?? [];
    });
    if (texts.length > 0) announce(texts.join(' '));
  }, [announce, describeOutcome, lesson.items]);

  const checking = hasRunningSubmission(lesson.items);
  const poller = usePoller({ active: checking && live, poll, resetKey: `${lessonId}:${submitEpoch}` });

  const submission = useMutation({
    mutationFn: ({ item, files }: { item: LessonItemDto; files: PhotoUpload[] }) =>
      api.studentWork.submitLessonItem(lessonId, item.id, files, {
        onProgress: (percent) => setUploading({ itemId: item.id, percent }),
      }),
    onMutate: ({ item }) => {
      setUploading({ itemId: item.id, percent: 0 });
      setSubmitErrors((current) => withoutKey(current, item.id));
      setKept((current) => withoutKey(current, item.id));
    },
    onSuccess: (result, { item }) => {
      mergeLocalWrite<GetLessonResponse>(queryClient, qk('studentWork', 'getLiveLesson'), (current) =>
        applySubmission(current, result.submission),
      );
      setSubmitEpoch((value) => value + 1);
      if (isCheckRunning(result.submission.status)) return;
      // Accepted without an AI check: there is nothing to wait for, so the outcome is spoken now, and what follows from
      // it — «Пересдать», the lock of the extra part — is read from the server once.
      const outcome = describeOutcome({ number: item.number, result: null, submission: result.submission });
      if (outcome) announce(outcome);
      void poll().catch(() => undefined);
    },
    onError: (failure, { item, files }) => {
      // No answer at all is said in the site's words for it, not as a generic failure (91 §2.3).
      const text = isNetworkError(failure) ? t.networkError : errorText(failure, t.submitFailed);
      setSubmitErrors((current) => ({ ...current, [item.id]: text }));
      if (canSendAgain(failure)) setKept((current) => ({ ...current, [item.id]: { files, submissionId: item.submission?.id ?? null } }));
      limit.note(failure);
      // The server sees another state than the screen: the lesson ended, the item was accepted or is
      // being checked, the extra part is locked, the check was switched off. Read the lesson again.
      if (
        hasErrorCode(
          failure,
          'lessonNotActive',
          'lessonNotFound',
          'itemNotFound',
          'alreadyAccepted',
          'extraPartLocked',
          'alreadyRunning',
          'checkDisabled',
        )
      ) {
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
      }
    },
    onSettled: () => setUploading(null),
  });
  const { mutate: sendSubmission } = submission;

  return {
    submit: useCallback(
      (item: LessonItemDto, files: PhotoUpload[]) => {
        // Checked before sending, like the site (91 §2.3): the shots together may not exceed 15 MB.
        const total = files.reduce((sum, file) => sum + file.size, 0);
        if (total > LESSON_SUBMISSION_MAX_TOTAL_BYTES) {
          const size = Math.ceil(total / (1024 * 1024));
          setSubmitErrors((current) => ({ ...current, [item.id]: format(t.photosTooLarge, { size, max: LESSON_SUBMISSION_MAX_TOTAL_BYTES / (1024 * 1024) }) }));
          return;
        }
        sendSubmission({ item, files });
      },
      [sendSubmission, t.photosTooLarge],
    ),
    uploadingItemId: uploading?.itemId ?? null,
    uploadPercent: uploading?.percent ?? 0,
    submitErrors,
    canResend: useCallback((itemId) => itemId in kept, [kept]),
    resend: useCallback(
      (item) => {
        const shots = kept[item.id];
        if (shots) sendSubmission({ item, files: shots.files });
      },
      [kept, sendSubmission],
    ),
    forgetFailed: useCallback((itemId) => {
      setSubmitErrors((current) => withoutKey(current, itemId));
      setKept((current) => withoutKey(current, itemId));
    }, []),
    pollBroken: checking && poller.broken,
    retryPoll: poller.retry,
    limit,
  };
}
