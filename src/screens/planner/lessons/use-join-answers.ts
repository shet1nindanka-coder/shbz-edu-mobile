import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import { failedActionText, qk, useApi } from '@/api';
import type { JoinDecision, LessonBoardModel } from '@/api/types';
import { useI18n } from '@/i18n';
import { useScreenLive } from '@/navigation';
import { mergeQueryData, untilReadAgain } from '@/services/query';

import { invalidateAroundLesson } from '../shared/invalidate';
import { useScreenReader } from '../shared/use-screen-reader';
import { JOIN_UNDO_HEARD_MS, JOIN_UNDO_MS, joinStep, joinWaiting, withoutAnsweredJoins, withoutJoinRequest, type JoinAnswers, type JoinEvent } from './board-logic';

const NO_ANSWERS: JoinAnswers = {};

// Not `qk(…)`: there is no such method, and the shape of the key keeps the entry in memory (`isPersistableQueryKey`). An answer that has
// waited when the app was killed was never sent, and the request is still there.
const answersKey = (lessonId: string) => ['planner.joinAnswers', { lessonId }] as const;

export type JoinAnswering = {
  answers: JoinAnswers;
  answer: (requestId: string, decision: JoinDecision) => void;
  undo: (requestId: string) => void;
  /** Sends what waits at once; resolves when the server has answered all of it. */
  flush: () => Promise<void>;
  /** The rows of the requests that have been answered go: something lies over the page. */
  settle: () => void;
};

/**
 * «Пустить» / «Отказать» of the late students of one lesson. The answer waits a few seconds with «Отменить» beside it, and goes at once
 * when the page is left, the app goes to the background or the lesson is being finished: whoever has pressed and gone has meant it.
 *
 * The answers live in the memory of the query cache and not in the page: a request whose answer is on its way looks the same after a
 * glance at another page, and a refusal that came meanwhile stands in its row when the teacher is back — a decision is never lost in
 * silence. Nothing is sent a second time by itself: the buttons are back, the press is the teacher's.
 */
export function useJoinAnswers(lessonId: string, onRefused: (error: unknown) => void): JoinAnswering {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const live = useScreenLive();
  const heard = useScreenReader();
  const { data: answers = NO_ANSWERS } = useQuery<JoinAnswers>({ queryKey: answersKey(lessonId), queryFn: skipToken, staleTime: Infinity, gcTime: Infinity });
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const step = useCallback(
    (requestId: string, event: JoinEvent): JoinAnswers => {
      const before = queryClient.getQueryData<JoinAnswers>(answersKey(lessonId)) ?? NO_ANSWERS;
      const after = joinStep(before, requestId, event);
      if (after !== before) queryClient.setQueryData<JoinAnswers>(answersKey(lessonId), after);
      return after;
    },
    [lessonId, queryClient],
  );

  const settle = useCallback(() => {
    const before = queryClient.getQueryData<JoinAnswers>(answersKey(lessonId)) ?? NO_ANSWERS;
    const after = withoutAnsweredJoins(before);
    if (after !== before) queryClient.setQueryData<JoinAnswers>(answersKey(lessonId), after);
  }, [lessonId, queryClient]);
  /** Asked after the answer: whoever has left the page finds it without the row. */
  const inFront = useRef(live);

  const failed = dict.schedule.board.joinDecisionFailed;
  const send = useCallback(
    async (requestId: string): Promise<void> => {
      clearTimeout(timers.current.get(requestId));
      timers.current.delete(requestId);
      const answer = step(requestId, { type: 'send' })[requestId];
      if (answer?.phase !== 'sending') return;
      const boardKey = qk('planner', 'getLessonBoard', lessonId);
      const readBoard = () => queryClient.refetchQueries({ queryKey: boardKey, exact: true });
      const request = queryClient.getQueryData<LessonBoardModel>(boardKey)?.joinRequests.find((row) => row.id === requestId) ?? null;
      try {
        await api.planner.decideJoinRequest(lessonId, requestId, answer.decision);
      } catch (error) {
        // `joinRequestNotFound`, `joinRequestDecided`, `lessonEnded`, `noSeatsLeft`, `rateLimited`, no connection.
        step(requestId, { type: 'refused', error: failedActionText(error, failed) });
        onRefused(error);
        // Only the answer may have been lost: what a success would have changed is read again.
        void readBoard();
        invalidateAroundLesson(queryClient);
        return;
      }
      invalidateAroundLesson(queryClient);
      // An admitted student is a new participant: his request says «На занятии» when he is on the page, in the place where it stood.
      void untilReadAgain(readBoard).then(() => {
        mergeQueryData<LessonBoardModel>(queryClient, boardKey, (board) => withoutJoinRequest(board, requestId));
        step(requestId, { type: 'done', request: inFront.current ? request : null });
      });
    },
    [api, failed, lessonId, onRefused, queryClient, step],
  );

  const flush = useCallback(async () => {
    const waiting = joinWaiting(queryClient.getQueryData<JoinAnswers>(answersKey(lessonId)) ?? NO_ANSWERS);
    await Promise.all(waiting.map(send));
  }, [lessonId, queryClient, send]);

  // The page is left, or the phone goes into the pocket.
  const flushNow = useRef(flush);
  useEffect(() => {
    flushNow.current = flush;
  });
  useEffect(() => {
    inFront.current = live;
    if (live) return;
    settle();
    void flushNow.current();
  }, [live, settle]);
  useEffect(
    () => () => {
      inFront.current = false;
      settle();
      void flushNow.current();
    },
    [settle],
  );

  return {
    answers,
    answer: (requestId, decision) => {
      if (step(requestId, { type: 'answer', decision })[requestId]?.phase !== 'waiting' || timers.current.has(requestId)) return;
      timers.current.set(
        requestId,
        setTimeout(() => void send(requestId), heard ? JOIN_UNDO_HEARD_MS : JOIN_UNDO_MS),
      );
    },
    undo: (requestId) => {
      clearTimeout(timers.current.get(requestId));
      timers.current.delete(requestId);
      step(requestId, { type: 'undo' });
    },
    flush,
    settle,
  };
}
