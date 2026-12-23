import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { StudentHomeworkDraft } from '@/api/types';
import { useRefetchOnFocus } from '@/navigation';

/** While the AI selects a set its number is on the way: the row asks again, for three and a half minutes at most. */
const SELECTING_POLL_MS = 3000;
const SELECTING_MAX_READS = 70;

export type StudentDraftsQuery = UseQueryResult<StudentHomeworkDraft[]>;

/** The homework prepared for the student and not issued to him yet: «Выдать» and «Проверка» show it on top (98 R19). */
export function useStudentDrafts(studentId: string): StudentDraftsQuery {
  const api = useApi();
  const drafts = useQuery({
    queryKey: qk('teacherStudents', 'getStudentHomeworkDrafts', studentId),
    queryFn: () => api.teacherStudents.getStudentHomeworkDrafts(studentId),
    refetchInterval: ({ state }) =>
      state.data?.some((draft) => draft.selecting) && state.dataUpdateCount < SELECTING_MAX_READS ? SELECTING_POLL_MS : false,
  });
  useRefetchOnFocus([drafts]);
  return drafts;
}
