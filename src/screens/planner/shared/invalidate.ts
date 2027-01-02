import type { QueryClient, QueryKey } from '@tanstack/react-query';

import { qk } from '@/api';
import type { LessonListResponse, PlatformScheduleResponse, ScheduleResponse, TeacherStudentLesson } from '@/api/types';
import { DEVICE_ZONE, zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { mergeQueryData, refreshQueries } from '@/services/query';

import { isCountedAsPast } from '../lessons/lessons-list-logic';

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

/**
 * «Занятия» without this lesson, and one less of its section in the figures of the server: «Показать ещё» and the earlier ones of «Прошедшие
 * занятия (14)». Today's over ones are in neither, the page counts their rows (102 · 4.5).
 */
export function listWithoutLesson(list: LessonListResponse, lessonId: string, zone: DisplayZone = DEVICE_ZONE): LessonListResponse {
  const gone = list.lessons.find((lesson) => lesson.id === lessonId);
  if (!gone) return list;
  const past = isCountedAsPast(gone, list.serverNow, zone);
  const upcoming = gone.startsAt !== null && zonedDayKey(gone.startsAt, zone) > zonedDayKey(list.serverNow, zone);
  return {
    ...list,
    lessons: list.lessons.filter((lesson) => lesson.id !== lessonId),
    upcomingTotal: Math.max(0, list.upcomingTotal - (upcoming ? 1 : 0)),
    pastTotal: Math.max(0, list.pastTotal - (past ? 1 : 0)),
  };
}

/** The developer's calendar without this lesson: its day, the coming ones and the figure of the day in the month. */
export function platformWithoutLesson(schedule: PlatformScheduleResponse, lessonId: string, zone: DisplayZone = DEVICE_ZONE): PlatformScheduleResponse {
  const ofDay = schedule.lessons.find((lesson) => lesson.id === lessonId);
  const coming = schedule.upcoming.lessons.find((lesson) => lesson.id === lessonId);
  const gone = ofDay ?? coming;
  if (!gone) return schedule;
  const day = zonedDayKey(gone.startsAt, zone);
  const { [day]: held = 0, ...others } = schedule.counts;
  return {
    ...schedule,
    lessons: schedule.lessons.filter((lesson) => lesson.id !== lessonId),
    upcoming: {
      lessons: schedule.upcoming.lessons.filter((lesson) => lesson.id !== lessonId),
      total: Math.max(0, schedule.upcoming.total - (coming ? 1 : 0)),
    },
    // A day without lessons is absent, and its dot goes with it.
    counts: held > 1 ? { ...others, [day]: held - 1 } : others,
  };
}

/**
 * The lesson is deleted: its row leaves every list that is in the memory at once, before they are read again. The question used to leave
 * a page where the lesson still stood for a second — «сработало или нет?».
 */
export function dropLesson(queryClient: QueryClient, lessonId: string, zone: DisplayZone = DEVICE_ZONE): void {
  const each = <T>(queryKey: QueryKey, without: (current: T) => T) => {
    for (const cached of queryClient.getQueryCache().findAll({ queryKey })) mergeQueryData<T>(queryClient, cached.queryKey, without);
  };
  each<LessonListResponse>(qk('planner', 'listLessons'), (current) => listWithoutLesson(current, lessonId, zone));
  each<ScheduleResponse>(qk('planner', 'getSchedule'), (current) => ({ ...current, lessons: current.lessons.filter((lesson) => lesson.id !== lessonId) }));
  each<PlatformScheduleResponse>(qk('planner', 'getPlatformSchedule'), (current) => platformWithoutLesson(current, lessonId, zone));
  // «Занятия» of a student's card: it may be the page he comes back to.
  each<{ lessons: TeacherStudentLesson[] }>(qk('teacherStudents', 'listStudentLessons'), (current) => ({ ...current, lessons: current.lessons.filter((lesson) => lesson.id !== lessonId) }));
}
