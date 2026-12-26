// The students whose star was taken off on «★ Избранные», while the teacher still looks at the list. No React — unit-tested in
// tests/teacher-list-state.test.ts; the memory itself is `useUnstarred`.
import type { StudentListScope } from '@/api/types';

/** `row` — as it is shown, with the empty star; `at` — its place in the list at the press. */
export type KeptRow<T> = { row: T; at: number };

/**
 * The rows of the answer with the kept ones in their places: the server drops a student from the favorites at once, and the row
 * went from under the thumb without a word. One that is back in the answer (the star was put again) stands as the server says.
 */
export function withKeptRows<T extends { id: string }>(rows: readonly T[], kept: readonly KeptRow<T>[]): T[] {
  const list = [...rows];
  const here = new Set(rows.map((row) => row.id));
  for (const { row, at } of [...kept].sort((left, right) => left.at - right.at)) {
    if (!here.has(row.id)) list.splice(Math.min(at, list.length), 0, row);
  }
  return list;
}

/**
 * A star is taken off on the favorites, which the list shows by itself: the tab is named at the press, as `withFirstStar` names
 * the other one — with the last star gone the server's default would turn into everyone.
 */
export function withNamedFavorites<S extends { scope: StudentListScope | null }>(state: S, resolvedScope: StudentListScope | null): S {
  return state.scope === null && resolvedScope === 'favorites' ? { ...state, scope: 'favorites' } : state;
}
