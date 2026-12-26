import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { isApiError, isNetworkError, qk, useApi } from '@/api';
import { useI18n } from '@/i18n';

import type { ScheduleMutation } from './schedule-model';

export type ScheduleActionState = {
  /** The request in flight; one at a time on the whole screen, like the site's list. */
  pending: { lessonId: string; action: ScheduleMutation } | null;
  /** The last failure of each lesson, ready to show: the server's text, or the network / generic one. */
  errors: Readonly<Record<string, string>>;
  /** Runs the request; resolves `true` on success. A second call while one is pending is ignored. */
  run: (lessonId: string, action: ScheduleMutation) => Promise<boolean>;
};

/**
 * The four requests of a schedule row (site `ScheduleLessonList.run`): sign up, cancel the sign-up, ask to
 * join a lesson that is on, withdraw the request. Never retried. Success or failure, the schedule and the
 * «урок» tab are re-read — seats may have run out, the lesson may have started (the site refreshes too).
 */
export function useScheduleAction(): ScheduleActionState {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const t = dict.schedule.card;
  const [pending, setPending] = useState<ScheduleActionState['pending']>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The state above is one render late for a double tap; the ref is not.
  const busy = useRef(false);

  const run = useCallback(
    async (lessonId: string, action: ScheduleMutation): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setPending({ lessonId, action });
      setErrors((current) => ({ ...current, [lessonId]: '' }));
      try {
        const study = api.studentStudy;
        if (action === 'signUp') await study.signUpForLesson(lessonId);
        else if (action === 'cancel') await study.cancelLessonSignup(lessonId);
        else if (action === 'requestJoin') await study.requestToJoinLesson(lessonId);
        else await study.withdrawJoinRequest(lessonId);
        // The sheet stays open over the new state: its button runs until the schedule has it, not back to «Записаться» first.
        await queryClient.invalidateQueries({ queryKey: qk('studentStudy', 'getSchedule') });
        return true;
      } catch (error) {
        const message = isNetworkError(error) ? t.networkError : isApiError(error) && error.message ? error.message : t.actionFailed;
        setErrors((current) => ({ ...current, [lessonId]: message }));
        void queryClient.invalidateQueries({ queryKey: qk('studentStudy', 'getSchedule') });
        return false;
      } finally {
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
        busy.current = false;
        setPending(null);
      }
    },
    [api, queryClient, t.actionFailed, t.networkError],
  );

  return { pending, errors, run };
}
