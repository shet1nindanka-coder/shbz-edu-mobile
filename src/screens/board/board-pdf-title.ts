// Which lesson the PDF of a board is of (people, round 5): «PDF доски» over every one of them, and of two notifications in a row the
// student opened the same board twice. The day comes first, so it survives when the header cuts the line. Only what the app has read
// already is asked — a title is no reason for a request, and without a connection it is there as well. Pure but for the cache:
// `tests/board-logic.test.ts`.
import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { LessonBoardModel, PlatformScheduleResponse, ScheduleLessonDto, ScheduleResponse } from '@/api/types';
import { shortDateTime } from '@/domain/dates';
import { factsOf } from '@/domain/keep-together';
import type { DisplayZone } from '@/domain/time-zone';
import { format, type Locale } from '@/lib/i18n';

/** As much of a lesson as its title needs. */
export type BoardLesson = { startsAt: string | null; autoTitle: boolean; nameNearTime: string; topics: readonly string[]; students: readonly string[] };

/** «27 дек., 16:05 · Логарифмические уравнения»: of a name in two parts its topic, in place of «Математика» whom or what it was about. */
export function boardPdfTitle(lesson: BoardLesson, topicMore: string, locale: Locale, zone: DisplayZone): string {
  const parts = factsOf(lesson.nameNearTime);
  const [topic, ...rest] = lesson.topics;
  const about = !lesson.autoTitle || topic === undefined ? null : rest.length > 0 ? format(topicMore, { topic, n: rest.length }) : topic;
  const student = lesson.autoTitle && lesson.students.length === 1 ? lesson.students[0] : null;
  const name = student ?? about ?? parts.at(-1) ?? lesson.nameNearTime;
  return [lesson.startsAt ? shortDateTime(lesson.startsAt, locale, zone) : null, name].filter(Boolean).join('\u00a0· ');
}

const ofRow = (row: ScheduleLessonDto): BoardLesson => ({ startsAt: row.startsAt, autoTitle: row.autoTitle, nameNearTime: row.nameNearTime, topics: row.topicTitles, students: row.studentNames });

/** The lesson as the app knows it, for any role: its schedule, or the page of the lesson; null — it has not been read here. */
export function knownBoardLesson(queryClient: QueryClient, lessonId: string): BoardLesson | null {
  const board = queryClient.getQueryData<LessonBoardModel>(qk('planner', 'getLessonBoard', lessonId));
  const rows = [
    ...(queryClient.getQueryData<ScheduleResponse>(qk('studentStudy', 'getSchedule'))?.lessons ?? []),
    ...queryClient.getQueriesData<ScheduleResponse>({ queryKey: qk('planner', 'getSchedule') }).flatMap(([, data]) => data?.lessons ?? []),
    ...queryClient.getQueriesData<PlatformScheduleResponse>({ queryKey: qk('planner', 'getPlatformSchedule') }).flatMap(([, data]) => (data ? [...data.lessons, ...data.upcoming.lessons] : [])),
  ];
  const row = rows.find((lesson) => lesson.id === lessonId);
  if (row) return ofRow(row);
  return board ? { startsAt: board.startsAt, autoTitle: board.autoTitle, nameNearTime: board.nameNearTime, topics: [], students: board.participants.map((participant) => participant.studentName) } : null;
}
