import { useQuery, type QueryClient } from '@tanstack/react-query';

import { qk, useApi } from '@/api';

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
 * The AI was turned on or off for a student, or his parent's answer was cancelled: what the AI had written about him may be gone — the summary,
 * the notes of the sets, «похоже на списанное» —, picks go by another rule, and the counters are other ones.
 */
export function invalidateAfterConsent(queryClient: QueryClient): void {
  for (const member of ['consent', 'teacherStudents', 'planner', 'calls', 'accounts'] as const) void queryClient.invalidateQueries({ queryKey: qk(member) });
}
