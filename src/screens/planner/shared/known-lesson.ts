// What the app already knows of a lesson whose page is still being read: its name and its time, for the header. Nothing is requested.
// Unit-tested in tests/planner-known-lesson.test.ts.
import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { DerivedLessonStatus } from '@/api/types';

export type KnownLesson = {
  /** Its name beside the day and the time (`nameNearTime`); null — a new lesson the server has named by itself, and the app builds no titles. */
  name: string | null;
  startsAt: string | null;
  durationMinutes: number;
  /** One finished before its time has no end to say yet (`lessonUntil`); a new one has not begun. */
  status?: DerivedLessonStatus;
};

/** A lesson in any of the answers that list lessons; each of them names it the same way. */
type ListedLesson = { id: string; nameNearTime: string; startsAt: string | null; durationMinutes: number; status: DerivedLessonStatus };

const LISTS = [
  qk('planner', 'listLessons'),
  qk('planner', 'getSchedule'),
  qk('planner', 'getPlatformSchedule'),
  qk('teacherStudents', 'listStudentLessons'),
] as const;

// Not `qk(…)`: there is no such method.
const namesKey = (lessonId: string) => ['planner', 'lessonNames', lessonId] as const;

/** A lesson that has just been made is in no list yet, and its page is the next one to open. */
export function noteNewLesson(queryClient: QueryClient, lessonId: string, input: { title?: string; startsAt: string; durationMinutes: number }): void {
  queryClient.setQueryData<KnownLesson>(namesKey(lessonId), { name: input.title ?? null, startsAt: input.startsAt, durationMinutes: input.durationMinutes });
}

/** The latest thing that was heard of this lesson; null — nothing. */
export function knownLesson(queryClient: QueryClient, lessonId: string): KnownLesson | null {
  const noted = queryClient.getQueryState<KnownLesson>(namesKey(lessonId));
  let best: { at: number; lesson: KnownLesson } | null = noted?.data ? { at: noted.dataUpdatedAt, lesson: noted.data } : null;
  for (const queryKey of LISTS) {
    for (const query of queryClient.getQueryCache().findAll({ queryKey })) {
      const { data, dataUpdatedAt } = query.state;
      const listed = listedIn(data).find((lesson) => lesson.id === lessonId);
      if (listed && (best === null || dataUpdatedAt >= best.at)) {
        best = { at: dataUpdatedAt, lesson: { name: listed.nameNearTime, startsAt: listed.startsAt, durationMinutes: listed.durationMinutes, status: listed.status } };
      }
    }
  }
  return best?.lesson ?? null;
}

function listedIn(data: unknown): readonly ListedLesson[] {
  if (typeof data !== 'object' || data === null) return [];
  const { lessons, upcoming } = data as { lessons?: unknown; upcoming?: { lessons?: unknown } };
  return [lessons, upcoming?.lessons].flatMap((list) => (Array.isArray(list) ? (list as ListedLesson[]) : []));
}
