/**
 * What a person has typed into a form and has not sent. «Выдать», «Новое занятие», «Новое ДЗ» and the editor of a topic kept it in the
 * state of the page, and every segment and every item of the dock is another page: one look at the neighbour, or a call that made the
 * phone close the app, emptied the form (test people, round 5).
 *
 * The value lies in the query cache under `[member, 'keptForm.<name>', id]` (the pattern of `src/providers/check-records.ts`): it goes
 * to the disk with the cache, is back at the start, survives «Освободить память», is wiped by a sign-out and lives 7 days. A member whose
 * data never goes to the disk (`MEMORY_ONLY_MEMBERS` of the persist policy: `developer`, `accounts`) keeps its forms in memory only, by
 * itself.
 *
 * NEVER for personal data and passwords: what is written about a call to a parent does not go to the disk (06 §1.4), nor does a password.
 *
 * No React here (tests/kept-forms.test.ts); the hook is `useKeptForm`.
 */
import type { QueryClient } from '@tanstack/react-query';

import type { ApiMember } from '@/api/client';

export type KeptFormAddress = {
  /** Whose data the form is about: it decides whether the form may lie on the disk. */
  member: ApiMember;
  /** Of the form: «issue», «lessonNew». */
  name: string;
  /** What it is about — a student, a topic; without it there is one such form. */
  id?: string;
};

const METHOD = 'keptForm.';

export function keptFormKey({ member, name, id = '' }: KeptFormAddress): readonly [ApiMember, string, string] {
  return [member, `${METHOD}${name}`, id];
}

/** What lies there, or null: nothing, or something an older build has written that is not this form. */
export function readKeptForm<T extends object>(queryClient: QueryClient, address: KeptFormAddress, isForm: (value: unknown) => value is T): T | null {
  const data = queryClient.getQueryData<unknown>(keptFormKey(address));
  return data !== undefined && data !== null && isForm(data) ? data : null;
}

/**
 * Puts the form there; null — nothing is kept any more. Written with the time of now, null as well: what was typed, or sent, before the
 * cache has come from the disk is newer than what comes with it.
 */
export function writeKeptForm(queryClient: QueryClient, address: KeptFormAddress, value: object | null): void {
  queryClient.setQueryData<object | null>(keptFormKey(address), value);
}

export type KeptForm = { id: string; value: unknown; updatedAt: number };

/** Every kept form of one name, the latest first: the list of a page that says which of its rows has been begun. */
export function keptForms(queryClient: QueryClient, member: ApiMember, name: string): KeptForm[] {
  return queryClient
    .getQueryCache()
    .findAll({ queryKey: [member, `${METHOD}${name}`] })
    .flatMap(({ queryKey, state }) => (state.data === undefined || state.data === null ? [] : [{ id: String(queryKey[2] ?? ''), value: state.data as unknown, updatedAt: state.dataUpdatedAt }]))
    .sort((left, right) => right.updatedAt - left.updatedAt);
}
