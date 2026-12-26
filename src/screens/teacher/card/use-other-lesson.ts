import { useIsFetching, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { qk, useApi } from '@/api';
import type { ScheduleLessonDto, TeacherStudentLesson } from '@/api/types';
import { keepWhen } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';

import { keepTail } from '../facts-line';
import { otherTeacherLessonAt } from './lessons-logic';

/**
 * The teacher's schedule, as «Расписание» has read it: how many students a lesson of the card has, and whether anybody leads the open
 * one. A developer reads the calendar of the whole platform by months instead, so for him it is never there.
 */
export function useTeacherSchedule(): readonly ScheduleLessonDto[] | undefined {
  const api = useApi();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const schedule = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
    enabled: isTeacher,
  });
  return isTeacher ? schedule.data?.lessons : undefined;
}

/**
 * «Сегодня, 17:40 — занятие с другим учителем» for the lessons of a student, when the two pages would contradict each other
 * (`otherTeacherLessonAt`); else null. `nextLessonAt` — of his row in the list of students. Three reads are compared, so it is said
 * only when all of them stand still: a lesson that has just been moved is for a moment new in one and old in another.
 */
export function useOtherTeacherLesson(
  nextLessonAt: string | null,
  lessons: readonly TeacherStudentLesson[] | undefined,
  schedule: readonly ScheduleLessonDto[] | undefined,
  now: number,
): string | null {
  const { dict, m, locale, zone } = useI18n();
  const reading = useIsFetching({ queryKey: qk('teacherStudents') }) + useIsFetching({ queryKey: qk('planner', 'getSchedule') }) > 0;
  const found = lessons && schedule ? otherTeacherLessonAt(nextLessonAt, lessons, schedule, now) : null;
  const [at, setAt] = useState<string | null>(null);
  if (!reading && at !== found) setAt(found);
  if (at === null || !(Date.parse(at) > now)) return null;
  const when = keepWhen(capitalized(formatLessonWhen(at, now, locale, dict.planner.common.days, zone)));
  // «учителем» is not left alone in the narrow list of a tablet.
  return keepTail(format(m.teacher.lessons.otherTeacher, { when }));
}
