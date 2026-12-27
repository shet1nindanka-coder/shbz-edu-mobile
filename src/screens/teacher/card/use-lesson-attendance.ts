import { useQueries } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { AttendanceStatus } from '@/api/types';

export type LessonAttendance = {
  attendance: AttendanceStatus | undefined;
  /** The page is being asked for the first time: what stands there now is about to be replaced. */
  reading: boolean;
};

const UNKNOWN_YET: LessonAttendance = { attendance: undefined, reading: false };

/**
 * Whether the student was at a lesson whose results do not say it (`asksAttendance`). Neither the overview nor the lessons of the card
 * bring the attendance, so the pages of those few lessons are asked, once, as of the lost picks (`useLostPicks`): the answer is in the
 * cache when the lesson is opened next. Until it is there, and when it does not come, nothing new is said.
 */
export function useLessonAttendance(studentId: string, lessonIds: readonly string[]): (lessonId: string | null) => LessonAttendance {
  const api = useApi();
  const boards = useQueries({
    queries: lessonIds.map((id) => ({ queryKey: qk('planner', 'getLessonBoard', id), queryFn: () => api.planner.getLessonBoard(id), staleTime: 60_000 })),
  });
  const found = new Map<string, LessonAttendance>();
  boards.forEach((board, index) => {
    const id = lessonIds[index];
    if (id === undefined) return;
    found.set(id, { attendance: board.data?.participants.find((participant) => participant.studentId === studentId)?.attendance, reading: board.isLoading });
  });
  return (lessonId) => (lessonId === null ? undefined : found.get(lessonId)) ?? UNKNOWN_YET;
}
