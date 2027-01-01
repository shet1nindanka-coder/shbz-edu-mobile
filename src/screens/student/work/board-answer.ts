import { skipToken, useQuery, type QueryClient } from '@tanstack/react-query';

import type { SubmitBoardRegionResult } from '@/api';
import type { Box } from '@/domain/whiteboard';

/**
 * What the lesson has said to a solution framed on its whiteboard after the student had left the board: which number it is of, or why it was not taken. The
 * question and the toast are of the board, and «Занятие», where he had gone at once, knew of neither: he thought it was handed in (Мария, round 10).
 * The frame is kept with it — the board draws it again and asks.
 */
export type BoardAnswer = {
  area: { page: number; box: Box };
  /** «К какому номеру это решение?»; null — it was refused. */
  items: Extract<SubmitBoardRegionResult, { status: 'needsChoice' }>['items'] | null;
  /** Why it was refused, in words; null — no answer has come, or there is only a number to choose. */
  reason: string | null;
  /** Of a request without an answer: the newest hand-in the lesson had before it. A newer one is this one. */
  after: number | null;
  /** A screen reader has heard of it. */
  spoken: boolean;
};

// Beside the answers of the app, so a sign-out and new demo data take it along (the pattern of `hand-in-failure`). Not the shape of a key of the API: it
// stays in memory.
const keyOf = (lessonId: string) => ['boardHandIn', { lessonId }] as const;

export function useBoardAnswer(lessonId: string): BoardAnswer | null {
  return useQuery<BoardAnswer | null>({ queryKey: keyOf(lessonId), queryFn: skipToken, staleTime: Infinity }).data ?? null;
}

/** As the board opens: only looked at, it is forgotten with the hand-in (`keepBoardAnswer`). */
export function readBoardAnswer(queryClient: QueryClient, lessonId: string): BoardAnswer | null {
  return queryClient.getQueryData<BoardAnswer | null>(keyOf(lessonId)) ?? null;
}

/** null — it is handed in, or he has dropped it: «Отмена» on the board, the ✕ on «Занятие». */
export function keepBoardAnswer(queryClient: QueryClient, lessonId: string, answer: BoardAnswer | null): void {
  if (answer === null && readBoardAnswer(queryClient, lessonId) === null) return;
  queryClient.setQueryData<BoardAnswer | null>(keyOf(lessonId), answer);
}

/** Still true of the lesson as it is now: a solution whose answer alone was lost is there as a newer hand-in. */
export function boardAnswerStands(answer: BoardAnswer | null, latestHandInAt: number | null): answer is BoardAnswer {
  return answer !== null && (answer.after === null || (latestHandInAt ?? 0) <= answer.after);
}
