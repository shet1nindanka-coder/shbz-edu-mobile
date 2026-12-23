/**
 * Reading a query that has nothing to show yet (pure; the React half is `load-failure.tsx`).
 *
 * Queries are `offlineFirst`: with no connection the retry of a failed first load is parked, and the app's
 * QueryClient then ends such a query with its network error (`failQueriesWaitingWithoutData`). Until that
 * happens — and for a query with placeholder data, which is left parked — the paused state is treated as a
 * failure here, so a screen never sits on its skeleton while the device is offline.
 */

import { isPassingFailure } from '@/services/query/background-retry';

/** The part of a query result these helpers read. */
export type LoadQueryState = {
  isError: boolean;
  error: unknown;
  /** The failure of the last attempt while the query is still retrying or parked. */
  failureReason?: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  data?: unknown;
};

/** A read that will not get its data by waiting: it failed, or it is parked because the device is offline. */
export function isLoadFailed(query: Pick<LoadQueryState, 'isError' | 'fetchStatus'>): boolean {
  return query.isError || query.fetchStatus === 'paused';
}

/** A first read parked offline with nothing cached (with cached data the screen keeps showing it). */
export function isWaitingForNetwork(query: Pick<LoadQueryState, 'fetchStatus' | 'data'>): boolean {
  return query.data === undefined && query.fetchStatus === 'paused';
}

/**
 * Why a read without data cannot show any: `{ error }` when it failed or is parked offline (the error is
 * then the failure of the attempt that was made), `null` while the first load is simply running.
 */
export function loadFailureOf(query: Pick<LoadQueryState, 'isError' | 'error' | 'failureReason' | 'fetchStatus'>): { error: unknown } | null {
  if (query.isError) return { error: query.error };
  if (query.fetchStatus === 'paused') return { error: query.failureReason ?? null };
  return null;
}

/**
 * The failure a refresh notice (`…-refresh-error`) shows over data that is already on the screen; null when
 * there is nothing to say. No connection or a `503` over shown data is not said: the read is repeated after
 * 3, 6, 12 and then every 30 s (`refreshQueries`), and the offline strip says why (95-sync-shell §2.6). Every
 * refresh notice reads this instead of `query.isError`.
 *
 *   const failure = refreshFailureOf(query);
 *   {failure ? <Notice tone="error" text={errorText(failure.error, …)} testID="…-refresh-error" /> : null}
 */
export function refreshFailureOf(query: Pick<LoadQueryState, 'isError' | 'error' | 'data'>): { error: unknown } | null {
  if (!query.isError) return null;
  if (query.data !== undefined && isPassingFailure(query.error)) return null;
  return { error: query.error };
}
