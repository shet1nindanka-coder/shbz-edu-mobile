import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useSectionOpened } from '@/navigation';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { INITIAL_STUDENT_LIST, withStudentChoice, withStudentQuery, type StudentListState } from './list-state';

/**
 * What «Ученики» shows: the tab, the search, the filters. Not a state of the page: «Звонки» takes its place in the section, and on the way
 * back «Все ученики» was «Избранные» again (Игорь). In the query cache, as the typed calls (`CALL_DRAFTS_KEY`): a sign-out takes it, and it
 * never comes to the disk.
 */
const STUDENT_LIST_KEY = ['teacherStudents', { list: 'memory' }] as const;

/**
 * «Все ученики» was chosen by hand, in the sheet: that alone goes to the disk, and a new start opens on it (promised in round 7, asked for in round
 * 10). Not the search, the filters and the order, nor the tab the first star or «Список учеников» has led to. Not `qk(…)`: there is no such method;
 * the shape of the key is what lets it onto the disk. «Избранные» is the default and needs no memory: without favorites it is everybody.
 */
const KEPT_TAB_KEY = ['teacherStudents', 'studentListTab'] as const;
type KeptTab = 'all' | null;

/** `choose` — one choice of the sheet, by hand. */
export function useStudentListState(): {
  state: StudentListState;
  setState: (update: StudentListState | ((current: StudentListState) => StudentListState)) => void;
  choose: (key: string, value: string) => void;
} {
  const queryClient = useQueryClient();
  const kept = useQuery<KeptTab>({ queryKey: KEPT_TAB_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS }).data ?? null;
  const memory = useQuery<StudentListState>({ queryKey: STUDENT_LIST_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity }).data;
  const state = memory ?? openedOn(kept);
  const setState = useCallback(
    (update: StudentListState | ((current: StudentListState) => StudentListState)) => {
      queryClient.setQueryData<StudentListState>(STUDENT_LIST_KEY, (current = openedOn(queryClient.getQueryData<KeptTab>(KEPT_TAB_KEY) ?? null)) =>
        typeof update === 'function' ? update(current) : update,
      );
    },
    [queryClient],
  );
  const choose = useCallback(
    (key: string, value: string) => {
      setState((current) => withStudentChoice(current, key, value));
      if (key === 'scope') queryClient.setQueryData<KeptTab>(KEPT_TAB_KEY, value === 'all' ? 'all' : null);
    },
    [queryClient, setState],
  );
  return { state, setState, choose };
}

const openedOn = (tab: KeptTab): StudentListState => (tab === null ? INITIAL_STUDENT_LIST : { ...INITIAL_STUDENT_LIST, scope: tab });

/**
 * «ученики» of the dock from another section: the name that was typed there last is done with, as on «Темы» — the list stood on «илья» an hour
 * later (Анна, round 10). The tab and the filters stay; «Назад» from the student and a look at «Звонки» keep the name. «Звонки» calls this as well: it
 * takes the place of the list, which then hears nothing.
 */
export function useTypedNameForgotten(): void {
  const queryClient = useQueryClient();
  useSectionOpened('teacher.students', () => {
    queryClient.setQueryData<StudentListState>(STUDENT_LIST_KEY, (current) => current && withStudentQuery(current, ''));
  });
}

/** «Список учеников» of the overview: everybody, whatever the list was left on. Called right before it is opened. */
export function useShowAllStudents(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.setQueryData<StudentListState>(STUDENT_LIST_KEY, { ...INITIAL_STUDENT_LIST, scope: 'all' });
  }, [queryClient]);
}
