import { useIsFetching, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { qk, useApi } from '@/api';
import type { ScheduleLessonDto, TeacherStudentLesson } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';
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
  return useTeacherScheduleRead() ?? undefined;
}

/** The same, and null when it did not come: whoever waits for it waits no longer. */
export function useTeacherScheduleRead(): readonly ScheduleLessonDto[] | null | undefined {
  const api = useApi();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const schedule = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
    enabled: isTeacher,
  });
  if (!isTeacher) return undefined;
  return schedule.data?.lessons ?? (loadFailureOf(schedule) ? null : undefined);
}

/** The longest the list of lessons waits for the line about another teacher's lesson. */
const LINE_WAIT_MS = 3_000;

export type OtherTeacherLesson = {
  /** «Сегодня, 17:40 — занятие с другим учителем»; null — there is none, or it is not known. */
  text: string | null;
  /** Whether there is such a line is known, or waiting for it is over: the list may be shown. */
  settled: boolean;
  /** The list was first shown without the line: put in where it belongs, it would move the rows under the finger. */
  late: boolean;
};

/**
 * «Сегодня, 17:40 — занятие с другим учителем» for the lessons of a student, when the two pages would contradict each other
 * (`otherTeacherLessonAt`). `nextLessonAt` — of his row in the list of students. Three reads are compared, so it is said
 * only when all of them stand still: a lesson that has just been moved is for a moment new in one and old in another.
 *
 * `lessons` that were in hand when the page was opened wait for nothing, and for a developer there is no such line.
 */
export function useOtherTeacherLesson(
  nextLessonAt: string | null,
  lessons: readonly TeacherStudentLesson[] | undefined,
  schedule: readonly ScheduleLessonDto[] | undefined,
  now: number,
): OtherTeacherLesson {
  const { dict, m, locale, zone } = useI18n();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const ready = lessons !== undefined;
  const reading = useIsFetching({ queryKey: qk('teacherStudents') }) + useIsFetching({ queryKey: qk('planner', 'getSchedule') }) > 0;
  const found = lessons && schedule ? otherTeacherLessonAt(nextLessonAt, lessons, schedule, now) : null;
  const [at, setAt] = useState<string | null>(null);
  if (!reading && at !== found) setAt(found);

  const [settled, setSettled] = useState(ready || !isTeacher);
  if (!settled && ready && !reading) setSettled(true);
  const waiting = ready && !settled;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSettled(true), LINE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const ahead = at !== null && Date.parse(at) > now ? at : null;
  // Decided by the first show of the list and kept: a line does not change its place either.
  const [late, setLate] = useState<boolean | null>(null);
  if (late === null && ready && settled) setLate(ahead === null && found === null);

  // «учителем» is not left alone in the narrow list of a tablet.
  const text =
    ahead === null ? null : keepTail(format(m.teacher.lessons.otherTeacher, { when: keepWhen(capitalized(formatLessonWhen(ahead, now, locale, dict.planner.common.days, zone))) }));
  return { text, settled, late: late === true };
}
