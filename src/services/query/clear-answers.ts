import type { QueryClient } from '@tanstack/react-query';

import { API_MEMBERS, API_METHODS } from '@/api/client';

/** An answer of the server (`qk(member, method, …)`): it can be asked for again. */
export function isServerAnswer(queryKey: readonly unknown[]): boolean {
  const member = API_MEMBERS.find((name) => name === queryKey[0]);
  return member !== undefined && (API_METHODS[member] as readonly string[]).includes(String(queryKey[1]));
}

/**
 * «Освободить память»: every kept answer of the server goes, and is read again when its page is opened. What only this device knows stays —
 * from when a lesson was moved, which numbers a check has counted, what the teacher has asked of the AI: it lies in the same cache under keys
 * of its own, takes next to no room and can be got from nowhere. «Удалены только копии на этом устройстве» was not true of it (test people,
 * round 4). A sign-out takes everything (`QueryClient.clear`).
 */
export function clearServerAnswers(queryClient: QueryClient): void {
  queryClient.removeQueries({ predicate: (query) => isServerAnswer(query.queryKey) });
  queryClient.getMutationCache().clear();
}
