import { useQuery, useQueryClient } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { StudentListQuery, TeacherStudentRow, TeacherStudentsPage } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';
import { useRole } from '@/providers';

/** As much of a query as the server reads (`parseStudentListParams`). */
const QUERY_MAX = 80;

const NOT_ASKED = { row: null, reading: false } as const;

const hasRow = (page: TeacherStudentsPage | undefined, id: string) => page?.students.some((row) => row.id === id) === true;

/**
 * When the student's nearest lesson with ANY teacher begins, within the two weeks the list of students looks ahead: «занятие 28 дек.
 * в 18:00» of his row there, for the pages that would otherwise let a teacher put a second lesson beside it — the form of a lesson,
 * the lessons of his card. It is that very row, found by his name: no request of its own and no new data. What a list has read
 * already is shown at once. Null: none, not known yet, the request has failed, or only a namesake was found — then nothing is said.
 *
 * TEACHER only: the list is a teacher's, so a DEVELOPER asks nothing and gets null.
 */
export function useStudentNextLesson(student: { id: string; name: string } | null, enabled = true): string | null {
  return useStudentNextLessonRead(student, enabled).at;
}

/** The same, and whether it is still being asked: a page that would move under the finger when the answer comes waits for it. */
export function useStudentNextLessonRead(student: { id: string; name: string } | null, enabled = true): { at: string | null; reading: boolean } {
  const { row, reading } = useStudentRowRead(student, enabled);
  return { at: row?.nextLessonAt ?? null, reading };
}

/** That row itself: what only the list of students knows of him — the nearest lesson with anybody, the star of this teacher. */
export function useStudentRowRead(student: { id: string; name: string } | null, enabled = true): { row: TeacherStudentRow | null; reading: boolean } {
  const api = useApi();
  const queryClient = useQueryClient();
  const teacher = useRole() === 'TEACHER';
  const id = student?.id ?? '';
  const query: StudentListQuery = { q: (student?.name ?? '').trim().slice(0, QUERY_MAX) };
  const found = useQuery({
    queryKey: qk('teacherStudents', 'listStudents', query),
    queryFn: () => api.teacherStudents.listStudents(query),
    enabled: enabled && teacher && id !== '' && query.q !== '',
    placeholderData: () =>
      queryClient
        .getQueriesData<TeacherStudentsPage>({ queryKey: qk('teacherStudents', 'listStudents') })
        .map(([, page]) => page)
        .find((page) => hasRow(page, id)),
  });
  if (!enabled || !teacher) return NOT_ASKED;
  return { row: found.data?.students.find((row) => row.id === id) ?? null, reading: loadFailureOf(found) === null && (found.isLoading || found.isPlaceholderData) };
}
