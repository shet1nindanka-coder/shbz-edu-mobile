import { useQueries } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { LessonBoardModel } from '@/api/types';
import { lastPlanRequest } from '@/components/lessons';
import { correctedNow } from '@/domain/server-clock';
import { useNowTick } from '@/services/clock';

import { mayBeLost, planStateOf } from './plan-state';

/** Of the lessons asked about: the participants whose pick was lost. */
export type LostPicks = { has: (lessonId: string, participantId: string) => boolean; countOf: (lessonId: string) => number };

/**
 * Which of the picks that are «still running» were lost. A list and the student card are told only that a pick runs, not since when, and
 * drew the spinner of a job that had died days ago, while the page of that very lesson said «ИИ не подобрал номера» (test people, round 4:
 * Анна watched it for a quarter of an hour). So the page itself is asked, once, for a lesson old enough to have lost one: the answer is in
 * the cache when the page is opened next. Until it is there, and when it does not come, the pick runs.
 *
 * `lessons` — those with a pick on its way.
 */
export function useLostPicks(lessons: readonly { id: string; createdAt: string }[]): LostPicks {
  const api = useApi();
  const deviceNow = useNowTick(30_000);
  const asked = lessons.filter((lesson) => mayBeLost(lesson, deviceNow)).map((lesson) => lesson.id);
  const boards = useQueries({
    queries: asked.map((id) => ({ queryKey: qk('planner', 'getLessonBoard', id), queryFn: () => api.planner.getLessonBoard(id), staleTime: 60_000 })),
  });
  const lost = new Map<string, readonly string[]>();
  boards.forEach((board, index) => {
    const id = asked[index];
    const model: LessonBoardModel | undefined = board.data;
    if (id === undefined || model === undefined) return;
    const now = correctedNow(model.serverNow, board.dataUpdatedAt, deviceNow);
    const ids = model.participants.filter((participant) => planStateOf(participant, now, lastPlanRequest(participant)).stale).map((participant) => participant.id);
    if (ids.length > 0) lost.set(id, ids);
  });
  return {
    has: (lessonId, participantId) => lost.get(lessonId)?.includes(participantId) === true,
    countOf: (lessonId) => lost.get(lessonId)?.length ?? 0,
  };
}
