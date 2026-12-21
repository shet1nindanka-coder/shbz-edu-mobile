import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { errorText, isApiError, isNetworkError, isNotFoundError, useApi } from '@/api';
import type { ParentCallOutcome, RecordCallRequest, RecordCallResponse } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import type { ParentCallDayChoice } from '@/domain/parent-call-state';
import { useI18n } from '@/i18n';

import { callMomentToSend, isCallDateError } from '../logic';

export type RecordCallTarget = { studentId: string; studentName: string };

export type RecordCallOptions = {
  /** The student the call is about; null = the form is closed (a sheet that is not shown). */
  target: RecordCallTarget | null;
  /**
   * The call is saved. The form keeps its spinner until the returned promise settles — the list has fetched
   * the student's new state (the site's «форма ждёт свежих данных») — and only then lets go.
   */
  onSaved: (response: RecordCallResponse, target: RecordCallTarget) => Promise<void> | void;
  /** The student is gone (deleted): the list must drop the row. */
  onMissing: (message: string) => void;
  /**
   * Empty the form as soon as a call is saved. A sheet empties itself when it has closed; the tablet panel
   * stays on screen with the same student and must not offer the saved comment again.
   */
  clearOnSaved?: boolean;
};

/** State of the «Записать звонок» form, shared by the phone sheet and the tablet panel. */
export type RecordCallForm = {
  /** The student the form is filled for; kept while a sheet slides away. */
  shown: RecordCallTarget | null;
  outcome: ParentCallOutcome;
  setOutcome: (outcome: ParentCallOutcome) => void;
  /** When the call took place: «Сегодня · Вчера · Другая дата». */
  day: ParentCallDayChoice;
  setDay: (day: ParentCallDayChoice) => void;
  /** «Другая дата»: `YYYY-MM-DD` on the device's calendar; '' = not picked. */
  customDay: string;
  setCustomDay: (day: string) => void;
  /** Personal data: lives in memory only — never logged, never persisted. */
  comment: string;
  setComment: (comment: string) => void;
  /** A refusal of the chosen day (no day picked, or `callDate*` of the server): shown under the day choice. */
  dayError: string | null;
  error: string | null;
  /** The cool-down of the teacher's limiter bucket: it outlives the student the form was opened for. */
  wait: RetryWait;
  /** From «Сохранить» until the list shows the saved call (or the refusal arrives). */
  pending: boolean;
  /** A request is on its way, known synchronously (`pending` reaches a render only later). */
  isBusy: () => boolean;
  submit: () => void;
  /** The form has closed: forget the student and everything typed. */
  reset: () => void;
};

/**
 * «Записать звонок» (06 §1.4 "Call form", §3.10; 93-sync-teacher-students §2.12): outcome, the day of the call
 * and an optional comment. The log is append-only, so a second submit is blocked while the request runs
 * (06 §7 Q9); after a save the form keeps its spinner until the list has the new state.
 */
export function useRecordCall({ target, onSaved, onMissing, clearOnSaved = false }: RecordCallOptions): RecordCallForm {
  const api = useApi();
  const { dict } = useI18n();
  const t = dict.planner.calls;
  const wait = useRetryWait();
  const [shown, setShown] = useState<RecordCallTarget | null>(target);
  const [outcome, setOutcome] = useState<ParentCallOutcome>('REACHED');
  const [day, setDayState] = useState<ParentCallDayChoice>('today');
  const [customDay, setCustomDayState] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);

  const clear = () => {
    setOutcome('REACHED');
    setDayState('today');
    setCustomDayState('');
    setComment('');
    setError(null);
    setDayError(null);
  };

  if (target !== null && target !== shown) {
    // A new opening always starts empty — also when it interrupts the exit animation of the previous
    // one, so a comment typed about one student can never appear under another.
    setShown(target);
    clear();
  }

  // The log is append-only: a second record cannot be undone. `record.isPending` reaches this render only
  // later, so a synchronous flag keeps a submit handled twice in a row from saving the call twice.
  const inFlight = useRef(false);
  const record = useMutation({
    mutationFn: (call: { input: RecordCallRequest; target: RecordCallTarget }) => api.calls.recordParentCall(call.input),
    onMutate: () => {
      setError(null);
      setDayError(null);
    },
    onSettled: () => {
      inFlight.current = false;
    },
    // Awaited by the mutation: `pending` (the spinner) lasts until the list has reloaded.
    onSuccess: async (response, call) => {
      await onSaved(response, call.target);
      if (clearOnSaved) clear();
    },
    onError: (failure) => {
      // 404 studentNotFound: nothing to retry here — the list reloads without the student.
      if (isNotFoundError(failure)) {
        onMissing(errorText(failure, t.saveFailed));
        return;
      }
      // 400 callDateInvalid / callDateFuture / callDateTooOld: the day is what to change (94 R12).
      if (isApiError(failure) && isCallDateError(failure.code)) {
        setDayError(errorText(failure, t.dateRequired));
        return;
      }
      // 400 studentRequired / outcomeRequired, 403 unauthorized, 429 rateLimited and 500 saveFailed
      // carry the server's own line; without an answer the site's sentence about the connection fits.
      setError(isNetworkError(failure) ? t.saveFailed : errorText(failure, t.saveFailed));
      wait.note(failure);
    },
  });

  const submit = () => {
    if (!shown || inFlight.current || wait.waiting) return;
    // The moment is taken now, not when the day was chosen: «Сегодня» after midnight is the new day.
    const moment = callMomentToSend(day, customDay, new Date());
    if (!moment.ok) {
      setDayError(t.dateRequired);
      return;
    }
    inFlight.current = true;
    const input: RecordCallRequest = { studentId: shown.studentId, outcome, comment };
    // «Сегодня» sends no moment: the server's now.
    if (moment.calledAt !== undefined) input.calledAt = moment.calledAt;
    record.mutate({ input, target: shown });
  };

  return {
    shown,
    outcome,
    setOutcome,
    day,
    setDay: (next) => {
      setDayState(next);
      // A refusal was about the previous day.
      setDayError(null);
      setError(null);
    },
    customDay,
    setCustomDay: (next) => {
      setCustomDayState(next);
      setDayError(null);
      setError(null);
    },
    comment,
    setComment,
    dayError,
    error,
    wait,
    pending: record.isPending,
    isBusy: () => inFlight.current,
    submit,
    reset: () => {
      setShown(null);
      clear();
    },
  };
}
