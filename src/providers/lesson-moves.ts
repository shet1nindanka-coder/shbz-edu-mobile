import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import { qk, useApi } from '@/api';
import type { ScheduleLessonDto, ScheduleResponse } from '@/api/types';
import { keepLessonMoves, movedFrom, type LessonMove } from '@/domain/lesson-move';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { useBellRows } from './check-records';
import { dataBeganAt } from './demo';

const NO_MOVES: readonly LessonMove[] = [];
const NO_LESSONS: readonly ScheduleLessonDto[] = [];

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it with the rest.
const MOVES_KEY = ['studentStudy', 'lessonMoves'] as const;

/** The schedule as the app has it: this observer never fetches, the pages and the reminders do. */
function useSchedule(): { schedule: ScheduleResponse | undefined; readAt: number } {
  const api = useApi();
  const query = useQuery({ queryKey: qk('studentStudy', 'getSchedule'), queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }), enabled: false });
  return { schedule: query.data, readAt: query.dataUpdatedAt };
}

/**
 * Notes every own lesson that stands at another time than in the answer before — the one the last run left on the disk, too. Mounted
 * once for a student (`ShellEffects`): a page would miss the answers that come while it is not there. Nothing is requested.
 */
export function useKeepLessonMoves(): void {
  const queryClient = useQueryClient();
  const { schedule, readAt } = useSchedule();
  const before = useRef<{ schedule: ScheduleResponse; readAt: number } | null>(null);
  useEffect(() => {
    const previous = before.current;
    if (schedule === undefined) return;
    before.current = { schedule, readAt };
    if (previous === null || previous.schedule === schedule) return;
    const began = dataBeganAt();
    const kept = queryClient.getQueryData<readonly LessonMove[]>(MOVES_KEY) ?? NO_MOVES;
    const moves = previous.readAt < began ? NO_MOVES : keepLessonMoves(kept, previous.schedule.lessons, schedule.lessons, Date.now());
    if (moves !== kept) queryClient.setQueryData(MOVES_KEY, moves);
  }, [queryClient, readAt, schedule]);
}

/** The moves of the student's lessons this device has seen (`lessonOfNotice`). */
export function useLessonMoves(): readonly LessonMove[] {
  return useQuery<readonly LessonMove[]>({ queryKey: MOVES_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS }).data ?? NO_MOVES;
}

/**
 * Whether a lesson of the student's schedule was moved: `{ from }` — its old start, null when only the bell knows of the move («Перенесено
 * учителем»); null — it stands where it stood. The words are `m.common.lessonMove`.
 */
export function useLessonMove(): (lesson: ScheduleLessonDto) => { from: string | null } | null {
  const rows = useBellRows();
  const moves = useLessonMoves();
  const lessons = useSchedule().schedule?.lessons ?? NO_LESSONS;
  return useCallback(
    (lesson) => {
      const from = movedFrom(lesson, rows ?? [], lessons, moves);
      return from === undefined ? null : { from };
    },
    [lessons, moves, rows],
  );
}
