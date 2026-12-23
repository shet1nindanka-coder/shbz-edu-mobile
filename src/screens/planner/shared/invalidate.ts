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

/**
 * Everything besides the board of a homework draft that shows the draft or the homework issued from it: «Черновики ДЗ»,
 * the form of a new one (the «уже в ДЗ до …» marks) and the student card — his drafts, his homework, his progress — with
 * the overview. The board itself is re-read by the action: a draft that was just deleted must not be asked for again.
 */
export function invalidateDraftLists(queryClient: QueryClient): void {
  for (const queryKey of [qk('planner', 'listHomeworkPlans'), qk('planner', 'getHomeworkPlanNewForm'), qk('teacherStudents')]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
