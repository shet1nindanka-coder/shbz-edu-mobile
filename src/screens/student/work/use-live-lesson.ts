import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { ActiveLessonDto, GetLessonResponse, LessonItemDto } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { LESSON_SUBMISSION_MAX_TOTAL_BYTES } from '@/domain/lesson-live';
import { retryUntilDone } from '@/domain/retry-until-done';
import { format, useI18n } from '@/i18n';
import { unsentPhotos } from '@/providers';
import { useIsOnline } from '@/services/network';
import { mergeLocalWrite, mergeQueryData, refreshQueries } from '@/services/query';
import type { UnsentPhoto } from '@/services/unsent-photos';
import { useEventAnnouncement } from '@/ui';

import { handInReason } from './hand-in-failure';
import { lessonCheckErrorText } from './lesson-check-error';
import { applySubmission, isCheckRunning, lessonFailure, lessonOutcome, trackLessonOutcomes } from './logic';
import { useLessonChecks } from './use-lesson-checks';
import { useLessonOutcomeTexts } from './use-lesson-outcome-texts';
import { canSendAgain, joinAnswer } from './sync-model';

export type LiveLessonState = {
  /** Sends the photos of one item for checking. They stay on the phone until the lesson has taken them (`@/services/unsent-photos`). */
  submit: (item: LessonItemDto, shots: readonly UnsentPhoto[]) => void;
  /** Item whose photos are being uploaded right now: one at a time, the others are sent after it. */
  uploadingItemId: string | null;
  /** 0..100 of that upload. */
  uploadPercent: number;
  /** Why the last hand-in of an item has failed, by item id. Memory only: after a restart its shots alone say that it has not arrived. */
  failures: Readonly<Record<string, SubmitFailure>>;
  /** ✕ of the notice: its words go, what is known of a repeat stays. */
  closeFailure: (itemId: string) => void;
  /** The shots are not the ones that were refused any more. */
  forgetFailure: (itemId: string) => void;
  pollBroken: boolean;
  retryPoll: () => void;
  /** Cool-down after `429 rateLimited` (the hourly limit), `503 queueFull` or `503 serverBusy`. */
  limit: RetryWait;
};

export type SubmitFailure = {
  /** Why, in words (`handInReason`); null — no answer has come. */
  reason: string | null;
  /** The same shots may be sent once more (`canSendAgain`). */
  again: boolean;
  closed?: boolean;
};

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

/**
 * The moving parts of a live lesson (docs/spec/03-student-homework-lesson.md §1 L2, §5.2; 90-addendum-5
 * A.5.8 – A.5.10, A.6; 95-sync-student §2.2, §2.3, §2.5): the "I am in class" call, submitting photos per item and following the
 * checks with the site's polling loop. Every answer is folded into the cached lesson, so the cards, the summary and the lock of the
 * extra part follow without re-reading the whole lesson. The shots of a hand-in that has not arrived stay in their store; when only the
 * answer was lost, the lesson shows a newer hand-in and the store lets them go, so nothing is sent twice.
 */
export function useLiveLesson(lesson: ActiveLessonDto, live: boolean): LiveLessonState {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.student.lessonView;
  const lessonId = lesson.lessonId;

  const [uploading, setUploading] = useState<{ itemId: string; percent: number } | null>(null);
  const [failures, setFailures] = useState<Record<string, SubmitFailure & { submissionId: string | null }>>({});
  // Grows with every accepted submission: the polling loop starts over with a clean failure counter.
  const [submitEpoch, setSubmitEpoch] = useState(0);
  const limit = useRetryWait();

  // Only the answer may have been lost: the shots are there, and the number says so by a hand-in newer than the one it had.
  // The notice about the failure is not true any more.
  const arrived = lesson.items.filter(({ id, submission: now }) => id in failures && (now?.id ?? null) !== failures[id].submissionId);
  if (arrived.length > 0) setFailures((current) => arrived.reduce((rest, { id }) => withoutKey(rest, id), current));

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

  const checks = useLessonChecks(lesson, live, submitEpoch);
  const { poll } = checks;

  // The outcome of a photo the student is waiting for is spoken: the "checking" line it replaces was the
  // only live region, and the chip, the comment and the failure line that appear instead have none (an
  // `alert` role is silent on Android, iOS has no live regions). One direct announcement per finished
  // check, on both platforms, and nothing for the state the screen opened with (`trackLessonOutcomes`).
  // Only the screen the student is on speaks (another tab can be updated by a realtime re-read): an
  // outcome met in the background is held and spoken on return (`useEventAnnouncement`).
  const announce = useEventAnnouncement(live);
  const outcomeTexts = useLessonOutcomeTexts();
  const describeOutcome = useCallback(
    (item: Pick<LessonItemDto, 'number' | 'result' | 'submission' | 'closed'>): string | null => {
      if (!item.submission) return null;
      const failure = lessonFailure(item);
      const shown = lessonOutcome(item, outcomeTexts);
      // The words of the card, in its order.
      const outcome = failure
        ? lessonCheckErrorText(failure.errorCode, dict, m)
        : [shown?.text, shown?.remark].filter((part) => part?.trim()).join('. ');
      return outcome ? format(m.studentWork.lesson.outcomeA11y, { number: item.number, outcome }) : null;
    },
    [dict, m, outcomeTexts],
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

  const submission = useMutation({
    mutationFn: ({ item, shots }: { item: LessonItemDto; shots: readonly UnsentPhoto[] }) =>
      api.studentWork.submitLessonItem(
        lessonId,
        item.id,
        shots.map((shot) => shot.file),
        { onProgress: (percent) => setUploading({ itemId: item.id, percent }) },
      ),
    onMutate: ({ item, shots }) => {
      setUploading({ itemId: item.id, percent: 0 });
      setFailures((current) => withoutKey(current, item.id));
      // Written down before the request: a phone that is switched off in the middle of it knows that they were sent.
      unsentPhotos.markTried(shots.map((shot) => shot.key), item.submission?.id ?? null);
    },
    onSuccess: (result, { item, shots }) => {
      unsentPhotos.remove(shots.map((shot) => shot.key));
      mergeLocalWrite<GetLessonResponse>(queryClient, qk('studentWork', 'getLiveLesson'), (current) =>
        applySubmission(current, result.submission),
      );
      setSubmitEpoch((value) => value + 1);
      if (isCheckRunning(result.submission.status)) return;
      // Accepted without an AI check — its limit is over, it is off, or he does without it: there is nothing to wait for, so the outcome is spoken now, and what follows from
      // it — «Пересдать», the lock of the extra part — is read from the server once.
      const outcome = describeOutcome({ number: item.number, result: null, submission: result.submission, closed: false });
      if (outcome) announce(outcome);
      void poll().catch(() => undefined);
    },
    onError: (failure, { item }) => {
      setFailures((current) => ({ ...current, [item.id]: { reason: handInReason(failure, { tooOften: m.studentWork.check.tooOften }), again: canSendAgain(failure), submissionId: item.submission?.id ?? null } }));
      limit.note(failure);
      // Only the answer may have been lost: the lesson says so by a newer hand-in.
      if (isNetworkError(failure)) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getLiveLesson'), exact: true });
      // The server sees another state than the screen: the lesson ended, the item was accepted or is
      // being checked, the extra part is locked. Read the lesson again.
      if (
        hasErrorCode(
          failure,
          'lessonNotActive',
          'lessonNotFound',
          'itemNotFound',
          'alreadyAccepted',
          'extraPartLocked',
          'alreadyRunning',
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
      (item: LessonItemDto, shots: readonly UnsentPhoto[]) => {
        // Checked before sending, like the site (91 §2.3): the shots together may not exceed 15 MB.
        const total = shots.reduce((sum, { file }) => sum + file.size, 0);
        if (total > LESSON_SUBMISSION_MAX_TOTAL_BYTES) {
          const reason = format(t.photosTooLarge, { size: Math.ceil(total / (1024 * 1024)), max: LESSON_SUBMISSION_MAX_TOTAL_BYTES / (1024 * 1024) });
          setFailures((current) => ({ ...current, [item.id]: { reason, again: false, submissionId: item.submission?.id ?? null } }));
          return;
        }
        sendSubmission({ item, shots });
      },
      [sendSubmission, t.photosTooLarge],
    ),
    uploadingItemId: uploading?.itemId ?? null,
    uploadPercent: uploading?.percent ?? 0,
    failures,
    closeFailure: useCallback((itemId) => setFailures((current) => (itemId in current ? { ...current, [itemId]: { ...current[itemId], closed: true } } : current)), []),
    forgetFailure: useCallback((itemId) => setFailures((current) => withoutKey(current, itemId)), []),
    pollBroken: checks.broken,
    retryPoll: checks.retry,
    limit,
  };
}
