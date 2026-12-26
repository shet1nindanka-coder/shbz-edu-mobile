import { useMutation } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { ApiError, errorText, failedActionText, isApiError, isNetworkError, isNotFoundError, useApi } from '@/api';
import type { ParentCallEntry, ParentCallOutcome, ParentCallStudentOverview, RecordCallRequest, RecordCallResponse } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import type { ParentCallDayChoice } from '@/domain/parent-call-state';
import { useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { isOnline } from '@/services/network';
import { untilReadAgain } from '@/services/query';

import { callMomentToSend, isCallDateError } from '../logic';
import { changedCallDraft, emptyCallDraft, lostSaveArrived, openedCallDraft, type CallDraft, type LostSave } from './call-draft';
import { useCallDraftStore } from './use-call-drafts';

/** `opening` — which press has opened his form: it stays when the window moves the form from the panel into the sheet. */
export type RecordCallTarget = { studentId: string; studentName: string; opening: number };

/** How long a repeated «Сохранить» waits for the journal: it is asked in the very network that has lost an answer a moment ago. */
const JOURNAL_WAIT_MS = 10_000;

export type RecordCallOptions = {
  /** The student the call is about; null = the form is closed (a sheet that is not shown). */
  target: RecordCallTarget | null;
  /** The live row of that student: his journal says whether a call whose answer was lost has been written all the same. */
  student: ParentCallStudentOverview | null;
  /**
   * The call is saved. The form keeps its spinner until the returned promise settles — the list has fetched
   * the student's new state (the site's «форма ждёт свежих данных») — and only then lets go.
   */
  onSaved: (response: RecordCallResponse, target: RecordCallTarget) => Promise<void> | void;
  /** The answer of the server was lost, but its journal has the call: the form is done with, as after a success. */
  onArrived: (target: RecordCallTarget) => void;
  /** Reads the list again: after a «Сохранить» without an answer, when the journal may have the call all the same. */
  readAgain: () => void;
  /** The student is gone (deleted): the list must drop the row. */
  onMissing: (message: string, target: RecordCallTarget) => void;
  /**
   * Empty the form as soon as a call is saved. A sheet lets go of it when it has closed; the tablet panel
   * stays on screen with the same student and must not offer the saved comment again. The tablet's panel.
   */
  clearOnSaved?: boolean;
};

type Call = { input: RecordCallRequest; target: RecordCallTarget; draft: CallDraft; knownIds: readonly string[] };

/** State of the «Записать звонок» form. One for the phone sheet and the tablet panel: it lives in the page (`CallsListScreen`). */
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
  /** Personal data: lives in memory only — never logged, never persisted (`CALL_DRAFTS_KEY`). */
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
  /** The form has closed: let go of the student. What was typed and not saved waits for him (`useCallDraftStore`). */
  reset: () => void;
};

/**
 * «Записать звонок» (06 §1.4 "Call form", §3.10; 93-sync-teacher-students §2.12): outcome, the day of the call
 * and an optional comment. The log is append-only, so a second submit is blocked while the request runs
 * (06 §7 Q9); after a save the form keeps its spinner until the list has the new state.
 *
 * What is typed is kept per student until it is saved or emptied: a form closed after a refused «Сохранить» used to come back empty.
 * Another student never sees it. When no answer came the journal is read again — and once more before the next press is sent — and a
 * call that is there after all ends the form (`lostSaveArrived`): the same press would write it twice. A journal that could not be read is
 * not «there is no such call»: that press writes nothing either and says so.
 */
export function useRecordCall({ target, student, onSaved, onArrived, readAgain, onMissing, clearOnSaved = false }: RecordCallOptions): RecordCallForm {
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.planner.calls;
  const wait = useRetryWait();
  const teacherName = useCurrentUser().name;
  const drafts = useCallDraftStore();
  const [shown, setShown] = useState<RecordCallTarget | null>(target);
  const [form, setForm] = useState<CallDraft>(() => (target ? openedCallDraft(drafts.peek(target.studentId)) : emptyCallDraft()));
  const [error, setError] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);

  const show = (draft: CallDraft) => {
    setForm(draft);
    setError(null);
    setDayError(null);
  };

  if (target !== null && (target.studentId !== shown?.studentId || target.opening !== shown.opening)) {
    // A new opening has what was typed about THIS student, or nothing — also when it interrupts the exit animation of the
    // previous one, so a comment about one student can never appear under another.
    setShown(target);
    show(openedCallDraft(drafts.peek(target.studentId)));
  }

  // On a tablet another student may be picked while a call is on its way: its answer is not about the form that is shown then.
  const shownId = useRef<string | null>(null);
  useEffect(() => {
    shownId.current = shown?.studentId ?? null;
  }, [shown]);
  const isShown = (of: RecordCallTarget) => shownId.current === of.studentId;

  const change = (patch: Partial<CallDraft>) => {
    const next = changedCallDraft(form, patch);
    setForm(next);
    if (shown) drafts.keep(shown.studentId, next);
  };

  /**
   * The newest calls of the student straight from his journal — the list may hold him no longer; null — nobody has answered. A refusal of
   * the server (the student is gone, too many requests) is the answer to the press.
   */
  const readJournal = async (studentId: string): Promise<ParentCallEntry[] | null> => {
    let calls: ParentCallEntry[] | null = null;
    let refusal: unknown;
    await untilReadAgain(async () => {
      try {
        calls = (await api.calls.getParentCallHistory(studentId)).calls;
      } catch (failure) {
        if (!isNetworkError(failure)) refusal = failure;
      }
    }, JOURNAL_WAIT_MS);
    if (refusal !== undefined) throw refusal;
    return calls;
  };

  // The log is append-only: a second record cannot be undone. `record.isPending` reaches this render only
  // later, so a synchronous flag keeps a submit handled twice in a row from saving the call twice.
  const inFlight = useRef(false);
  const record = useMutation({
    mutationFn: async (call: Call): Promise<RecordCallResponse | null> => {
      // Without a connection there is nothing to read, and the request says so at once.
      if (call.draft.lost && isOnline()) {
        const history = await readJournal(call.target.studentId);
        if (history === null) throw ApiError.network(m.calls.form.notSaved);
        // Null — nothing to write: the journal has it.
        if (lostSaveArrived(call.draft, { history }, teacherName)) return null;
      }
      return api.calls.recordParentCall(call.input);
    },
    onMutate: () => {
      setError(null);
      setDayError(null);
    },
    onSettled: () => {
      inFlight.current = false;
    },
    // Awaited by the mutation: `pending` (the spinner) lasts until the list has reloaded.
    onSuccess: async (response, call) => {
      // First of all: while the list is read again the teacher may have left, and a logged call is not «не записан».
      drafts.forget(call.target.studentId);
      if (response === null) onArrived(call.target);
      else await onSaved(response, call.target);
      if (clearOnSaved && isShown(call.target)) show(emptyCallDraft());
    },
    onError: (failure, call) => {
      // 404 studentNotFound: nothing to retry here — the list reloads without the student.
      if (isNotFoundError(failure)) {
        drafts.forget(call.target.studentId);
        onMissing(errorText(failure, t.saveFailed), call.target);
        return;
      }
      // 400 callDateInvalid / callDateFuture / callDateTooOld: the day is what to change (94 R12).
      if (isApiError(failure) && isCallDateError(failure.code)) {
        if (isShown(call.target)) setDayError(errorText(failure, t.dateRequired));
        return;
      }
      // 400 studentRequired / outcomeRequired, 403 unauthorized, 429 rateLimited and 500 saveFailed carry the
      // server's own line; without an answer it is said what was not done.
      if (isShown(call.target)) setError(failedActionText(failure, m.calls.form.notSaved));
      wait.note(failure);
      if (!isNetworkError(failure)) return;
      const { outcome, comment, lost } = call.draft;
      // The journal of the FIRST such press: what has come since is what may be ours.
      const same = lost !== null && lost.outcome === outcome && lost.comment === comment;
      const draft: CallDraft = { ...call.draft, lost: { outcome, comment, knownIds: same ? lost.knownIds : call.knownIds } };
      drafts.keep(call.target.studentId, draft);
      if (isShown(call.target)) setForm(draft);
      readAgain();
    },
  });

  // The journal that was read again has the call: only its answer was lost.
  const arrived = !record.isPending && shown !== null && student?.studentId === shown.studentId && lostSaveArrived(form, student, teacherName);
  const [found, setFound] = useState<{ lost: LostSave; target: RecordCallTarget } | null>(null);
  if (arrived && shown && form.lost && form.lost !== found?.lost) {
    setFound({ lost: form.lost, target: shown });
    if (clearOnSaved) show(emptyCallDraft());
  }
  const finish = useEffectEvent((of: RecordCallTarget) => {
    drafts.forget(of.studentId);
    onArrived(of);
  });
  useEffect(() => {
    if (found) finish(found.target);
  }, [found]);

  const submit = () => {
    if (!shown || inFlight.current || wait.waiting) return;
    // The moment is taken now, not when the day was chosen: «Сегодня» after midnight is the new day.
    const moment = callMomentToSend(form.day, form.customDay, new Date());
    if (!moment.ok) {
      setDayError(t.dateRequired);
      return;
    }
    inFlight.current = true;
    const input: RecordCallRequest = { studentId: shown.studentId, outcome: form.outcome, comment: form.comment };
    // «Сегодня» sends no moment: the server's now.
    if (moment.calledAt !== undefined) input.calledAt = moment.calledAt;
    record.mutate({ input, target: shown, draft: form, knownIds: (student?.studentId === shown.studentId ? student.history : []).map((entry) => entry.id) });
  };

  return {
    shown,
    outcome: form.outcome,
    setOutcome: (outcome) => change({ outcome }),
    day: form.day,
    setDay: (next) => {
      change({ day: next });
      // A refusal was about the previous day.
      setDayError(null);
      setError(null);
    },
    customDay: form.customDay,
    setCustomDay: (next) => {
      change({ customDay: next });
      setDayError(null);
      setError(null);
    },
    comment: form.comment,
    setComment: (comment) => change({ comment }),
    dayError,
    error,
    wait,
    pending: record.isPending,
    isBusy: () => inFlight.current,
    submit,
    reset: () => {
      setShown(null);
      show(emptyCallDraft());
    },
  };
}
