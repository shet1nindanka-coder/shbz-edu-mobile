import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { ApiError, failedActionText, hasErrorCode, isNetworkError, useApi } from '@/api';
import type { HomeworkAiEditView } from '@/api/types';
import { useI18n } from '@/i18n';

import { invalidateStudentData } from './invalidate';

/** The site's `POLL_INTERVAL_MS` of `HomeworkAiEdit`. */
export const AI_EDIT_POLL_MS = 2500;

/** Notices the teacher has closed: the server goes on sending the result for an hour, and it would come back with the card. */
const dismissed = new Set<string>();
const noticeKey = (assignmentId: string, edit: HomeworkAiEditView) => `${assignmentId}|${edit.requestedAt}`;

export type HomeworkAiEditState = {
  /** The last edit as the card shows it; null — none, or it finished more than an hour ago. */
  edit: HomeworkAiEditView | null;
  /** An edit is running and it is too early to ask for another one: «Изменить с ИИ» is off. */
  busy: boolean;
  submitting: boolean;
  /** Why the last request was refused; cleared by the next one. */
  error: string | null;
  dismissError: () => void;
  /** Takes the notice of the result away for good. */
  dismissResult: () => void;
  /** Sends the teacher's request; resolves true when it was accepted (the sheet closes then). */
  submit: (instruction: string) => Promise<boolean>;
};

/**
 * «Изменить с ИИ» of an issued homework (the site's `HomeworkAiEdit`, owner decision 01.12.2026): the
 * teacher asks in words («убери это, добавь то»), the model answers in up to a couple of minutes and the
 * change is applied at once, without a confirmation. While it runs the card says «ИИ меняет набор…» and polls
 * the state every 2.5 s; when it is done the homework is re-read, and the result is shown together with the new numbers: said
 * a second earlier, «ИИ изменил ДЗ» stood over the old set. The poll lives with the card, not with its unfolded part: folding
 * the card must not stop it.
 */
export function useHomeworkAiEdit(assignmentId: string, initial: HomeworkAiEditView | null): HomeworkAiEditState {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.students.review.aiEdit;
  const refusals: Partial<Record<string, string>> = m.teacher.aiEdit.errors;

  const [edit, setEdit] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(initial !== null && dismissed.has(noticeKey(assignmentId, initial)) ? initial.requestedAt : null);
  // The homework was re-read (pull to refresh, a realtime event): the server's state is fresher than ours.
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    setEdit(initial);
  }

  const pending = edit?.status === 'pending';
  const busy = pending && !edit?.canRetry;

  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    let settling = false;
    const timer = setInterval(() => {
      if (settling) return;
      api.teacherStudents.getHomeworkAiEdit(assignmentId).then(
        (result) => {
          if (cancelled) return;
          if (!result.edit) {
            setEdit(null);
          } else if (result.edit.status !== 'pending') {
            // The set changed on the server. The card that is read again brings the result with its new numbers (`initial`); a
            // read that fails must not leave the edit running for ever.
            settling = true;
            void invalidateStudentData(queryClient).finally(() => {
              if (!cancelled) setEdit(result.edit);
            });
          } else if (result.edit.canRetry) {
            // It takes longer than usual: the button comes back, a new request is accepted.
            setEdit(result.edit);
          }
        },
        (failure: unknown) => {
          if (cancelled) return;
          // The homework was cancelled meanwhile: there is nothing to poll.
          if (hasErrorCode(failure, 'homeworkNotFound')) {
            setEdit(null);
            void invalidateStudentData(queryClient);
          }
          // Otherwise the network blinked: the next tick tries again.
        },
      );
    }, AI_EDIT_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [api, assignmentId, pending, queryClient]);

  const request = useMutation({
    mutationFn: (instruction: string) => api.teacherStudents.requestHomeworkAiEdit(assignmentId, instruction),
    onSuccess: (result) => {
      setEdit(result.edit);
      setError(null);
    },
    onError: (failure) => {
      setError((failure instanceof ApiError && refusals[failure.code]) || failedActionText(failure, t.requestFailed));
      // Without an answer the edit may be running all the same.
      if (hasErrorCode(failure, 'homeworkNotFound') || isNetworkError(failure)) void invalidateStudentData(queryClient);
    },
  });

  const mutateAsync = request.mutateAsync;
  const submit = async (instruction: string) => {
    const text = instruction.trim();
    if (!text) {
      setError(t.instructionRequired);
      return false;
    }
    setError(null);
    try {
      await mutateAsync(text);
      return true;
    } catch {
      return false;
    }
  };

  const dismissResult = () => {
    if (!edit) return;
    dismissed.add(noticeKey(assignmentId, edit));
    setClosed(edit.requestedAt);
  };

  return {
    edit: edit && edit.status !== 'pending' && edit.requestedAt === closed ? null : edit,
    busy,
    submitting: request.isPending,
    error,
    dismissError: () => setError(null),
    dismissResult,
    submit,
  };
}
