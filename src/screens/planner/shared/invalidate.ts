import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import { refreshQueries } from '@/services/query';

const AROUND_LESSON_KEYS = [
  qk('planner', 'listLessons'),
  qk('planner', 'getSchedule'),
  qk('planner', 'getPlatformSchedule'),
  qk('teacherStudents'),
] as const;

/**
 * Everything besides the lesson board that shows a lesson, its set or its results: the lessons list, the
 * schedule of a teacher and of the developer (open lessons, their places and leaders) and the student card (its "Lessons" tab, the number
 * statuses a result mirrors onto, the homework built from them). Only open lessons have a realtime event
 * (`schedule-changed`), so every lesson mutation — on the board, in the list or in the schedule — calls
 * this one helper and no screen is left showing a lesson that is gone.
 */
export function invalidateAroundLesson(queryClient: QueryClient): void {
  for (const queryKey of AROUND_LESSON_KEYS) void queryClient.invalidateQueries({ queryKey });
}

/**
 * The same set re-read because the server side changed (a plan arrived or failed while the board was open):
 * unlike the invalidation after the teacher's own write it never cancels a read already in flight, which a
 * realtime event behind the same change has most likely started (`refreshQueries`).
 */
export function refreshAroundLesson(queryClient: QueryClient): void {
  for (const queryKey of AROUND_LESSON_KEYS) void refreshQueries(queryClient, { queryKey });
}

