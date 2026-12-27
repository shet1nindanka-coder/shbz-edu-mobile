import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { AssignBoardTopic, StudentCardResponse, TeacherHomeworkAssignment, TeacherStudentLesson } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';

/** A read of another page of the card: undefined — on its way, null — it did not come. */
type Read<T> = T | null | undefined;

export type AboutReads = {
  /** «ДЗ»: what a homework is called there, whether anything was sent and when. */
  assignments: Read<readonly TeacherHomeworkAssignment[]>;
  /** «Занятия»: a teacher's own lessons, for a developer all. */
  lessons: Read<readonly TeacherStudentLesson[]>;
  /** «Выдать»: the mark of every number. */
  topics: Read<readonly AssignBoardTopic[]>;
  /** The head of the card: since when he is at the school. */
  student: StudentCardResponse['student'] | undefined;
};

/**
 * What the other pages of the student card know and the overview does not: the page is drawn without it and is filled in when it comes.
 * They are the very reads of those pages, so a tab opened next has them already.
 */
export function useAboutReads(studentId: string) {
  const api = useApi();
  const homeworks = useQuery({ queryKey: qk('teacherStudents', 'getStudentHomeworks', studentId), queryFn: () => api.teacherStudents.getStudentHomeworks(studentId) });
  const lessons = useQuery({ queryKey: qk('teacherStudents', 'listStudentLessons', studentId), queryFn: () => api.teacherStudents.listStudentLessons(studentId) });
  const board = useQuery({ queryKey: qk('teacherStudents', 'getAssignBoard', studentId), queryFn: () => api.teacherStudents.getAssignBoard(studentId) });
  const card = useQuery({ queryKey: qk('teacherStudents', 'getStudentCard', studentId), queryFn: () => api.teacherStudents.getStudentCard(studentId) });
  const reads: AboutReads = {
    assignments: homeworks.data?.assignments ?? (loadFailureOf(homeworks) ? null : undefined),
    lessons: lessons.data?.lessons ?? (loadFailureOf(lessons) ? null : undefined),
    topics: board.data?.topics ?? (loadFailureOf(board) ? null : undefined),
    student: card.data?.student,
  };
  return { reads, queries: [homeworks, lessons, board] };
}
