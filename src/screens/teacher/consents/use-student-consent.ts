import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { qk, useApi } from '@/api';
import type { StudentConsentsPage } from '@/api/types';

/**
 * Who has answered about the AI for this student, what a teacher can do about it, and the parent's link. In memory only: the link is the right
 * to answer for a parent (100 §7.1).
 */
export function useStudentConsent(studentId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: qk('consent', 'getStudentConsent', studentId ?? ''),
    queryFn: () => api.consent.getStudentConsent(studentId ?? ''),
    enabled: studentId !== null,
  });
}

/**
 * «Согласия родителей» has said that this student works without the AI: the header of his card keeps the room of that line while his own answers are on
 * their way, or the tabs would go down under the finger. Of nobody else a room is kept: an empty one over the tabs of every card would be a hole.
 */
export function useKnownWithoutAi(studentId: string): boolean {
  const queryClient = useQueryClient();
  const [known] = useState(() =>
    queryClient
      .getQueriesData<StudentConsentsPage>({ queryKey: qk('consent', 'listStudentConsents') })
      .some(([, page]) => page?.students.some((row) => row.id === studentId && row.ai === 'off') === true),
  );
  return known;
}

/**
 * The AI was turned on or off for a student, or his parent's answer was cancelled: what the AI had written about him may be gone — the summary,
 * the notes of the sets, «похоже на списанное» —, picks go by another rule, and the counters are other ones.
 */
export function invalidateAfterConsent(queryClient: QueryClient): void {
  for (const member of ['consent', 'teacherStudents', 'planner', 'calls', 'accounts'] as const) void queryClient.invalidateQueries({ queryKey: qk(member) });
}
