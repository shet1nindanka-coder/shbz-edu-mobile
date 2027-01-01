import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import { useCurrentUser } from '@/providers';

/**
 * The lesson whose solutions of this student wait for a mark, and how many: the overview knows it («на проверку · 4 номера»), and at the
 * student nothing said it — the teacher who came by his list looked through nine homeworks in vain. Also while a homework waits beside it: № 226 of a
 * lesson had been waiting since noon and showed up after the last mark in the homeworks (Игорь, round 9). The overview's own answer, from its
 * cache; null — nothing waits, or it is not known. A developer has no overview.
 */
export function useWaitingLesson(studentId: string): { lessonId: string; count: number } | null {
  const api = useApi();
  const home = useQuery({
    queryKey: qk('teacherStudents', 'getTeacherHome'),
    queryFn: () => api.teacherStudents.getTeacherHome(),
    enabled: useCurrentUser().role === 'TEACHER',
  });
  const item = home.data?.attention.find((entry) => entry.kind === 'student' && entry.id === studentId);
  return (item?.kind === 'student' ? item.lessonReview : null) ?? null;
}
