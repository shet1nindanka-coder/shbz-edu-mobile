import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { AccountListPage, ParentCallsOverviewResponse, TeacherHomeSummary, TeacherStudentsPage } from '@/api/types';

/** The name of a student from the lists that lead to his card, as they were last read; null — none of them has him. */
export function knownStudentName(queryClient: QueryClient, studentId: string): string | null {
  const kept = <T>(queryKey: readonly unknown[]): T[] => queryClient.getQueriesData<T>({ queryKey }).flatMap(([, data]) => (data === undefined ? [] : [data]));
  const byId = (rows: readonly { id: string; name: string }[]) => rows.find((row) => row.id === studentId)?.name;
  for (const page of kept<TeacherStudentsPage>(qk('teacherStudents', 'listStudents'))) {
    const name = byId(page.students);
    if (name) return name;
  }
  for (const home of kept<TeacherHomeSummary>(qk('teacherStudents', 'getTeacherHome'))) {
    const name = byId(home.attention.flatMap((item) => (item.kind === 'calls' ? [] : [item]))) ?? byId(home.pulse.rows);
    if (name) return name;
  }
  for (const overview of kept<ParentCallsOverviewResponse>(qk('calls', 'getParentCallsOverview'))) {
    const name = overview.students.find((student) => student.studentId === studentId)?.studentName;
    if (name) return name;
  }
  for (const page of kept<AccountListPage>(qk('accounts', 'listAccounts'))) {
    const name = page.role === 'students' ? byId(page.rows) : undefined;
    if (name) return name;
  }
  return null;
}

/** The title of the card before it is read, and without a connection instead of «Ученик». It asks for nothing. */
export function useKnownName(studentId: string): string | null {
  return knownStudentName(useQueryClient(), studentId);
}
