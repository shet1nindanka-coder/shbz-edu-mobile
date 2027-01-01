import { useQueries } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { TeacherHomeworkAssignment } from '@/api/types';

import { contestedMarks, isCorrection } from './review-logic';

/**
 * The checks of a homework that left a number to the teacher, who has marked it, or whose word about one he has changed: «Проверили ИИ и учитель» over
 * their photos. Of the few marks that may be his (`contestedMarks`) the history tells whose they are; until it has come, and when it did not, the photos
 * are «Проверил ИИ», which is true in any case. A mark made on this page reads the history again (`invalidateStudentData`).
 */
export function useCorrectedChecks(studentId: string, assignment: TeacherHomeworkAssignment): ReadonlySet<string> {
  const api = useApi();
  const contested = contestedMarks(assignment);
  const histories = useQueries({
    queries: contested.map(({ homeworkNumberId }) => ({
      queryKey: qk('teacherStudents', 'getProgressHistory', studentId, homeworkNumberId),
      queryFn: () => api.teacherStudents.getProgressHistory(studentId, homeworkNumberId),
    })),
  });
  return new Set(contested.filter((mark, index) => isCorrection(mark, histories[index]?.data?.entries ?? [])).map((mark) => mark.checkId));
}
