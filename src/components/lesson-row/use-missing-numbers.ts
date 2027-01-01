import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { qk, useApi } from '@/api';
import type { LessonListItem } from '@/api/types';
import { lastPlanRequest } from '@/components/lessons';
import { correctedNow } from '@/domain/server-clock';
import { useI18n } from '@/i18n';
import { useNowTick } from '@/services/clock';

import { mayMissNumbers, withoutNumbers } from './logic';

/** So many pages of lessons are asked for: the nearest ones, the week of a teacher. */
const ASKED_AT_ONCE = 8;

/** Of the lessons asked about: how many of its students have no numbers yet. */
export type MissingNumbers = { countOf: (lessonId: string) => number };

/**
 * «У 1 нет номеров»: of a lesson with several students the list knows only whether anybody has numbers, and one empty set of four was found by
 * opening every lesson (Анна, round 10). So the pages of the nearest lessons of the coming week are asked, once, as of the lost picks
 * (`useLostPicks`): the answer is in the cache when the page is opened next. Until it is there, and when it does not come, nothing is said.
 *
 * `lessons` — a whole list, `now` — its server-corrected clock.
 */
export function useMissingNumbers(lessons: readonly LessonListItem[], now: number): MissingNumbers {
  const api = useApi();
  const { zone } = useI18n();
  const deviceNow = useNowTick(60_000);
  const asked = lessons
    .filter((lesson) => mayMissNumbers(lesson, now, zone))
    .sort((left, right) => (left.startsAt ?? '').localeCompare(right.startsAt ?? ''))
    .slice(0, ASKED_AT_ONCE)
    .map((lesson) => lesson.id);
  const boards = useQueries({
    queries: asked.map((id) => ({ queryKey: qk('planner', 'getLessonBoard', id), queryFn: () => api.planner.getLessonBoard(id), staleTime: 60_000 })),
  });
  // Somebody has signed up, or has left, since the page was read: the list, read again, knows how many they are now.
  const queryClient = useQueryClient();
  const countById = new Map(lessons.map((lesson) => [lesson.id, lesson.participantsCount] as const));
  const outdated = asked.filter((id, index) => boards[index]?.data !== undefined && boards[index].data.participants.length !== countById.get(id)).join(' ');
  useEffect(() => {
    for (const id of outdated.split(' ')) if (id !== '') void queryClient.invalidateQueries({ queryKey: qk('planner', 'getLessonBoard', id), exact: true });
  }, [outdated, queryClient]);
  const missing = new Map<string, number>();
  boards.forEach((board, index) => {
    const id = asked[index];
    const model = board.data;
    if (id === undefined || model === undefined) return;
    const participants = model.participants.map((participant) => ({ ...participant, planRequestedAt: lastPlanRequest(participant) }));
    missing.set(id, withoutNumbers(participants, correctedNow(model.serverNow, board.dataUpdatedAt, deviceNow)));
  });
  return { countOf: (lessonId) => missing.get(lessonId) ?? 0 };
}
