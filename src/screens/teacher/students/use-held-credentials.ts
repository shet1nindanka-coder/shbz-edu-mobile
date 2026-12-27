import { useSyncExternalStore } from 'react';

import { getAppRuntime, useCurrentUser } from '@/providers';

import type { CreatedCredentials } from './credentials-sheet';

/**
 * The one-time credentials of an account just created, or of one that has a new password, until «Готово» is pressed. They are shown
 * once and stored nowhere else, so they must outlive the page: «Звонки» is a segment of the same
 * section and replaces the list, and a reminder tap can take the teacher away before the password is copied.
 * In memory only — never in a query, a log or on the disk —, for the person who has made them and for this session of his: a sign-out
 * ends it (`sessionGeneration`).
 *
 * The lists and the card of a student stay mounted under each other, so all of them follow this one entry: with a copy of its own, a list
 * showed a password once more that had been confirmed on the card (review of round 7).
 */
let held: { owner: string; credentials: CreatedCredentials } | null = null;
const listeners = new Set<() => void>();

function set(next: typeof held): void {
  held = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type HeldCredentials = {
  /** The credentials that wait for «Готово» of this person, or null: confirmed on one page, they are gone from every other. */
  waiting: CreatedCredentials | null;
  hold: (credentials: CreatedCredentials) => void;
  release: () => void;
};

export function useHeldCredentials(): HeldCredentials {
  const userId = useCurrentUser().id;
  const entry = useSyncExternalStore(
    subscribe,
    () => held,
    () => held,
  );
  const owner = () => `${userId}|${getAppRuntime().sessionGeneration()}`;
  return {
    waiting: entry && entry.owner === owner() ? entry.credentials : null,
    hold: (credentials) => set({ owner: owner(), credentials }),
    release: () => set(null),
  };
}
