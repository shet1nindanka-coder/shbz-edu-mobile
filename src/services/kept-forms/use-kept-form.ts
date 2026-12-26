import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

import { PERSIST_MAX_AGE_MS } from '../query/persist-policy';
import { keptFormKey, readKeptForm, writeKeptForm, type KeptFormAddress } from './kept-forms';

export type KeptFormRules<T extends object> = {
  /** The form as it opens by itself. It may change with the page (a suggested deadline): a field that was touched keeps its value. */
  empty: T;
  /** Guards what is read back: another build may have written it. */
  isForm: (value: unknown) => value is T;
  /** Nothing in it is worth keeping: it is then removed. */
  isEmpty: (value: T) => boolean;
};

export type KeptFormState<T extends object> = {
  value: T;
  /** Some fields, or a function of the form as it stands now: several changes of one press do not lose each other. */
  change: (next: Partial<T> | ((current: T) => T)) => void;
  /** The form has been sent, or the person has emptied it. */
  forget: () => void;
  /** Something the person has typed is there: on the first render — from another visit, or another run of the app. */
  kept: boolean;
};

/**
 * `useState` for a form that must not be lost; see `kept-forms.ts` for where it lies and for what it is not for.
 *
 *   const form = useKeptForm<IssueForm>({ member: 'teacherStudents', name: 'issue', id: studentId }, { empty: EMPTY, isForm, isEmpty });
 *   <TextField value={form.value.note} onChangeText={(note) => form.change({ note })} />
 *   onSuccess: form.forget
 */
export function useKeptForm<T extends object>(address: KeptFormAddress, rules: KeptFormRules<T>): KeptFormState<T> {
  const { member, name, id } = address;
  const queryClient = useQueryClient();
  const latest = useRef(rules);
  useEffect(() => {
    latest.current = rules;
  });

  // Keeps the entry from being collected while the page is open. It is not read through this observer: that one is silent until the
  // cache has come from the disk, and the first letters typed meanwhile would not appear.
  useQuery({ queryKey: keptFormKey({ member, name, id }), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS, notifyOnChangeProps: [] });
  const cache = queryClient.getQueryCache();
  const snapshot = () => queryClient.getQueryData<unknown>(keptFormKey({ member, name, id }));
  // Only what happens to this very entry: a neighbour that asks for its first query while it is being drawn tells every listener of the
  // cache, and the form would be updated in the middle of that render.
  const own = String(keptFormKey({ member, name, id }));
  const data = useSyncExternalStore(
    (notify) =>
      cache.subscribe(({ type, query }) => {
        if (String(query.queryKey) === own && (type === 'updated' || type === 'removed' || (type === 'added' && query.state.data !== undefined))) notify();
      }),
    snapshot,
    snapshot,
  );
  const kept = data !== undefined && data !== null && rules.isForm(data) ? data : null;

  const change = useCallback(
    (next: Partial<T> | ((current: T) => T)) => {
      const { empty, isForm, isEmpty } = latest.current;
      const current = readKeptForm(queryClient, { member, name, id }, isForm) ?? empty;
      const value = typeof next === 'function' ? next(current) : { ...current, ...next };
      writeKeptForm(queryClient, { member, name, id }, isEmpty(value) ? null : value);
    },
    [id, member, name, queryClient],
  );
  const forget = useCallback(() => writeKeptForm(queryClient, { member, name, id }, null), [id, member, name, queryClient]);

  return { value: kept ?? rules.empty, change, forget, kept: kept !== null };
}
