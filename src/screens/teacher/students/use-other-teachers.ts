import { useIsFetching } from '@tanstack/react-query';
import { useState } from 'react';

import { qk } from '@/api';
import type { TeacherStudentRow } from '@/api/types';

import { isOtherTeachersLesson } from '../card/lessons-logic';
import { useTeacherSchedule } from '../card/use-other-lesson';

/**
 * Whose nearest lesson in the list is with another teacher (`isOtherTeachersLesson`), by the teacher's own schedule — the read of
 * «Расписание». The two are compared only when both stand still: a lesson he has just made is for a moment new in one and unknown to the
 * other, and his own pupil would be «не у вас». Until the next answer the rows keep what was said of the same lesson. For a developer
 * there is no such schedule, and nothing is said.
 */
export function useOtherTeachers(rows: readonly TeacherStudentRow[] | undefined, now: number): (row: TeacherStudentRow) => boolean {
  const schedule = useTeacherSchedule();
  const reading = useIsFetching({ queryKey: qk('teacherStudents', 'listStudents') }) + useIsFetching({ queryKey: qk('planner', 'getSchedule') }) > 0;
  const keyOf = ({ id, nextLessonAt }: TeacherStudentRow) => `${id}@${nextLessonAt}`;
  const found = (rows ?? []).filter((row) => isOtherTeachersLesson(row, schedule, now)).map(keyOf).join(' ');
  const [settled, setSettled] = useState('');
  if (!reading && settled !== found) setSettled(found);
  const said = new Set(settled.split(' '));
  return (row) => said.has(keyOf(row));
}
