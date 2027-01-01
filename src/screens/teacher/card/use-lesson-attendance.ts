import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';

import { qk, useApi } from '@/api';
import type { AttendanceStatus } from '@/api/types';

export type LessonAttendance = {
  attendance: AttendanceStatus | undefined;
  /** The page is being asked for the first time: what stands there now is about to be replaced. */
  reading: boolean;
};

const UNKNOWN_YET: LessonAttendance = { attendance: undefined, reading: false };

/** So many pages of lessons are asked for at a time; the next ones as the answers come. */
const ASKED_AT_ONCE = 10;

/**
 * Whether the student was at a lesson whose results do not say it (`asksAttendance`). Neither the overview nor the lessons of the card
 * bring the attendance, so the pages of those few lessons are asked, once, as of the lost picks (`useLostPicks`): the answer is in the
 * cache when the lesson is opened next. Until it is there, and when it does not come, nothing new is said. Of a long list `lessonIds` are those that have
 * come into view, in that order: a lesson of June says «опоздала, без номеров» as well as one of last week (Анна, round 9).
 */
export function useLessonAttendance(studentId: string, lessonIds: readonly string[]): (lessonId: string | null) => LessonAttendance {
  const api = useApi();
  const [asked, setAsked] = useState(ASKED_AT_ONCE);
  const boards = useQueries({
    queries: lessonIds.map((id, index) => ({
      queryKey: qk('planner', 'getLessonBoard', id),
      queryFn: () => api.planner.getLessonBoard(id),
      staleTime: 60_000,
      enabled: index < asked,
    })),
  });
  const next = boards.filter((board) => board.data !== undefined || board.isError).length + ASKED_AT_ONCE;
  if (next > asked) setAsked(next);
  const found = new Map<string, LessonAttendance>();
  boards.forEach((board, index) => {
    const id = lessonIds[index];
    if (id === undefined) return;
    found.set(id, { attendance: board.data?.participants.find((participant) => participant.studentId === studentId)?.attendance, reading: board.isLoading });
  });
  return (lessonId) => (lessonId === null ? undefined : found.get(lessonId)) ?? UNKNOWN_YET;
}
