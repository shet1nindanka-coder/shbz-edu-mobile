import type { QueryClient } from '@tanstack/react-query';

import type { NavTarget } from '@/api/types';

/** What was typed last, and the page of the number that was opened from it. */
export type LastSearch = { digits: string; target: NavTarget };

/**
 * A search goes on from the page it has opened (Саша, Артём, round 7): «21» and its rows are there again for the next number of the list.
 * An entry of the query cache under a key that never goes to the disk (`isPersistableQueryKey`): a sign-out takes it with the rest.
 */
const KEY = ['numberSearchLast'] as const;

export function keepSearch(queryClient: QueryClient, last: LastSearch): void {
  queryClient.setQueryData<LastSearch>(KEY, last);
}

export function lastSearch(queryClient: QueryClient): LastSearch | null {
  return queryClient.getQueryData<LastSearch>(KEY) ?? null;
}
