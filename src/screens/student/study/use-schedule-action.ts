import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { isApiError, isNetworkError, qk, useApi } from '@/api';
import type { ScheduleResponse } from '@/api/types';
import { mergeQueryData } from '@/services/query';

import { withAccepted, type ScheduleMutation } from './schedule-model';

/** A request that did not go through. `text` — the server's own words of its refusal; null — there was no answer. */
export type ScheduleActionError = { action: ScheduleMutation; text: string | null };

export type ScheduleActionState = {
  /** The request in flight; one at a time on the whole screen, like the site's list. */
  pending: { lessonId: string; action: ScheduleMutation } | null;
  /** The last failure of each lesson. */
  errors: Readonly<Record<string, ScheduleActionError>>;
  /** Runs the request; resolves `true` on success. A second call while one is pending is ignored. */
  run: (lessonId: string, action: ScheduleMutation) => Promise<boolean>;
  /** Forgets the failure of a lesson: what the student does next answers it. */
  clear: (lessonId: string) => void;
};

/**
 * The four requests of a schedule row (site `ScheduleLessonList.run`): sign up, cancel the sign-up, ask to
 * join a lesson that is on, withdraw the request. Never retried. Success or failure, the schedule and the
 * «урок» tab are re-read — seats may have run out, the lesson may have started (the site refreshes too).
 *
 * What the server has accepted is put into the schedule at once (`withAccepted`), and nothing waits for the read after it: with the
 * connection lost in that very moment the read stands still, and the window said «Записываем…» for as long, with no way out of it.
 */
export function useScheduleAction(): ScheduleActionState {
  const api = useApi();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ScheduleActionState['pending']>(null);
  const [errors, setErrors] = useState<ScheduleActionState['errors']>({});
  // The state above is one render late for a double tap; the ref is not.
  const busy = useRef(false);

  const clear = useCallback((lessonId: string) => {
    setErrors((current) => {
      const { [lessonId]: gone, ...rest } = current;
      return gone ? rest : current;
    });
  }, []);

  const run = useCallback(
    async (lessonId: string, action: ScheduleMutation): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setPending({ lessonId, action });
      clear(lessonId);
      const scheduleKey = qk('studentStudy', 'getSchedule');
      try {
        const study = api.studentStudy;
        if (action === 'signUp') await study.signUpForLesson(lessonId);
        else if (action === 'cancel') await study.cancelLessonSignup(lessonId);
        else if (action === 'requestJoin') await study.requestToJoinLesson(lessonId);
        else await study.withdrawJoinRequest(lessonId);
        mergeQueryData<ScheduleResponse>(queryClient, scheduleKey, (schedule) => withAccepted(schedule, lessonId, action));
        return true;
      } catch (error) {
        const text = isApiError(error) && !isNetworkError(error) && error.message ? error.message : null;
        setErrors((current) => ({ ...current, [lessonId]: { action, text } }));
        return false;
      } finally {
        void queryClient.invalidateQueries({ queryKey: scheduleKey });
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
        busy.current = false;
        setPending(null);
      }
    },
    [api, clear, queryClient],
  );

  return { pending, errors, run, clear };
}
