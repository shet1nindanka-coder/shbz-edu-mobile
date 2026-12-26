import { useEffect, useState } from 'react';

import { useScreenFocused } from '@/navigation';

import { withKeptRows, type KeptRow } from './unstarred';

/** How long «Вернуть» stands. */
export const UNSTARRED_TOAST_MS = 8000;

type Memory<T> = { listKey: string; kept: readonly KeptRow<T>[]; toast: { id: string; name: string } | null };

export type Unstarred<T> = {
  /** The rows of the answer with the ones just taken off the favorites, each in its place. */
  withKept: (rows: readonly T[]) => T[];
  /** The student the toast is about: «Убрали из избранных: Даша Белова». */
  toast: { id: string; name: string } | null;
  /** The star of a row goes off; `at` — its place in the list. */
  takeOff: (row: T, at: number) => void;
  /** The star is on again, or it could not be taken off. */
  forget: (id: string) => void;
  /** The list was pulled: it is what the server says. */
  clear: () => void;
};

/**
 * Keeps a student who has just lost his star on the screen until the list is left, pulled, or shows something else (`listKey`:
 * the tab, the search, the filters), and says whom the press was about: the star is a thumb's width from the name.
 */
export function useUnstarred<T extends { id: string; name: string; favorite: boolean }>(listKey: string): Unstarred<T> {
  const focused = useScreenFocused();
  const [memory, setMemory] = useState<Memory<T>>({ listKey, kept: [], toast: null });
  const stale = memory.listKey !== listKey || (!focused && memory.kept.length > 0);
  if (stale) setMemory({ listKey, kept: [], toast: null });
  const { kept, toast } = stale ? { kept: [], toast: null } : memory;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setMemory((current) => ({ ...current, toast: null })), UNSTARRED_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return {
    withKept: (rows) => withKeptRows(rows, kept),
    toast,
    takeOff: (row, at) =>
      setMemory((current) => ({
        ...current,
        kept: [...current.kept.filter((entry) => entry.row.id !== row.id), { row: { ...row, favorite: false }, at }],
        toast: { id: row.id, name: row.name },
      })),
    forget: (id) => setMemory((current) => (current.toast?.id === id ? { ...current, toast: null } : current)),
    clear: () => setMemory((current) => ({ ...current, kept: [], toast: null })),
  };
}
