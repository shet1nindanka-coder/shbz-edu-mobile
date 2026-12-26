import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { StudentCardResponse, TeacherStudentHomeworks } from '@/api/types';
import { mergeQueryData } from '@/services/query';

import { isAssignmentCompleted } from './review-logic';

/**
 * A colour, a deadline or a lesson result of a student changed: every staff read that shows this student
 * is stale — the card's own segments, lesson boards (the number's current status) and the calls list.
 * The realtime event (`student-progress-changed`, `student-deadlines-changed`) does the same 1.5 s later;
 * this keeps the screens right when the stream is down. Only mounted queries refetch. Resolves when the reads of the student
 * card have come back (or failed): for whoever shows a result only together with what it has changed.
 */
export function invalidateStudentData(queryClient: QueryClient): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: qk('planner') });
  void queryClient.invalidateQueries({ queryKey: qk('calls') });
  return queryClient.invalidateQueries({ queryKey: qk('teacherStudents') });
}

/**
 * The homework is cancelled: it leaves what is kept at once, with its share of «ДЗ · 9», before the lists are read again. The question
 * used to close over the homework that still stood there with live buttons, and on a slow line it stood for seconds.
 */
export function dropHomework(queryClient: QueryClient, studentId: string, assignmentId: string): void {
  let wasActive = false;
  mergeQueryData<TeacherStudentHomeworks>(queryClient, qk('teacherStudents', 'getStudentHomeworks', studentId), (current) => {
    const gone = current.assignments.find((assignment) => assignment.id === assignmentId);
    if (!gone) return current;
    wasActive = !isAssignmentCompleted(gone);
    return { ...current, assignments: current.assignments.filter((assignment) => assignment.id !== assignmentId) };
  });
  if (!wasActive) return;
  mergeQueryData<StudentCardResponse>(queryClient, qk('teacherStudents', 'getStudentCard', studentId), (current) => ({
    ...current,
    activeHomeworksCount: Math.max(0, current.activeHomeworksCount - 1),
  }));
}
