// «ИИ не изменил набор»: the answer of the AI to an edit of a set that has numbers, on a lesson and in a homework draft alike.
// What was asked is kept in memory (a sign-out takes it), what the teacher has closed — on the device. Pure parts are
// unit-tested in tests/planner-plan-state.test.ts.
import { skipToken, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { ParticipantPlanRequest } from '@/api/types';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { answerKeyOf, withClosedAnswer, withoutClosedAnswers, type PlanAnswerOf } from './plan-state';

const NONE: readonly string[] = [];

// Not `qk(…)`: there are no such methods. The shape of a key is what lets its entry onto the disk: the words of a teacher stay in
// memory, that a notice is closed goes there.
const wishKey = (participantId: string) => ['planner.editWish', { participantId }] as const;
const closedKeys = ['planner', 'closedPlanAnswers'] as const;
const closedKey = (planId: string) => [...closedKeys, planId] as const;

/**
 * Called when a pick is accepted: its answer is a new one, and is shown though the last was closed. Only an edit has words to be quoted,
 * any other pick leaves nothing to quote.
 */
export function noteEditWish(queryClient: QueryClient, participantId: string, params: ParticipantPlanRequest | undefined): void {
  queryClient.setQueriesData<readonly string[]>({ queryKey: closedKeys }, (closed) => closed && withoutClosedAnswers(closed, participantId));
  // «Повторить» sends no words: the student's last request runs once more.
  if (!params) return;
  if ('edit' in params) queryClient.setQueryData(wishKey(participantId), params.teacherNote);
  else queryClient.removeQueries({ queryKey: wishKey(participantId), exact: true });
}

/** What the AI was asked to change in this set; null — nothing, or before the app was started. */
export function useEditWish(participantId: string): string | null {
  return useQuery<string>({ queryKey: wishKey(participantId), queryFn: skipToken, staleTime: Infinity }).data ?? null;
}

export type ClosedPlanAnswers = {
  /** The teacher has closed this very answer; the next request of the student has an answer of its own. */
  isClosed: (participant: PlanAnswerOf) => boolean;
  close: (participant: PlanAnswerOf) => void;
};

/** The answers of the AI closed on one lesson or draft. */
export function useClosedPlanAnswers(planId: string): ClosedPlanAnswers {
  const queryClient = useQueryClient();
  const { data: closed = NONE } = useQuery<readonly string[]>({ queryKey: closedKey(planId), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  const isClosed = useCallback((participant: PlanAnswerOf) => closed.includes(answerKeyOf(participant)), [closed]);
  const close = useCallback(
    (participant: PlanAnswerOf) =>
      queryClient.setQueryData<readonly string[]>(closedKey(planId), (current = NONE) => withClosedAnswer(current, answerKeyOf(participant))),
    [planId, queryClient],
  );
  return { isClosed, close };
}
