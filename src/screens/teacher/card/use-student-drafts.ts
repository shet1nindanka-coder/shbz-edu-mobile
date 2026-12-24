import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { StudentHomeworkDraft } from '@/api/types';
import { useSelectingPoll } from '@/components/selecting-poll';
import { useRefetchOnFocus } from '@/navigation';

export type StudentDraftsQuery = UseQueryResult<StudentHomeworkDraft[]>;

/** The homework prepared for the student and not issued to him yet: «Выдать» and «Проверка» show it on top (98 R19). */
export function useStudentDrafts(studentId: string): StudentDraftsQuery {
  const api = useApi();
  const drafts = useQuery({
    queryKey: qk('teacherStudents', 'getStudentHomeworkDrafts', studentId),
    queryFn: () => api.teacherStudents.getStudentHomeworkDrafts(studentId),
  });
  useRefetchOnFocus([drafts]);
  useSelectingPoll(drafts.data?.filter((draft) => draft.selecting).map((draft) => draft.id) ?? [], drafts.refetch);
  return drafts;
}
