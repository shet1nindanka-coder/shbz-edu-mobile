import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { INITIAL_STUDENT_LIST, type StudentListState } from './list-state';

/**
 * What «Ученики» shows: the tab, the search, the filters. Not a state of the page: «Звонки» takes its place in the section, and on the way
 * back «Все ученики» was «Избранные» again (Игорь). In the query cache, as the typed calls (`CALL_DRAFTS_KEY`): a sign-out takes it, and it
 * never comes to the disk — a new start opens on the default.
 */
const STUDENT_LIST_KEY = ['teacherStudents', { list: 'memory' }] as const;

export function useStudentListState(): [StudentListState, (update: StudentListState | ((current: StudentListState) => StudentListState)) => void] {
  const queryClient = useQueryClient();
  const state = useQuery<StudentListState>({ queryKey: STUDENT_LIST_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity }).data ?? INITIAL_STUDENT_LIST;
  const setState = useCallback(
    (update: StudentListState | ((current: StudentListState) => StudentListState)) => {
      queryClient.setQueryData<StudentListState>(STUDENT_LIST_KEY, (current = INITIAL_STUDENT_LIST) => (typeof update === 'function' ? update(current) : update));
    },
    [queryClient],
  );
  return [state, setState];
}

/** «Список учеников» of the overview: everybody, whatever the list was left on. Called right before it is opened. */
export function useShowAllStudents(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.setQueryData<StudentListState>(STUDENT_LIST_KEY, { ...INITIAL_STUDENT_LIST, scope: 'all' });
  }, [queryClient]);
}
