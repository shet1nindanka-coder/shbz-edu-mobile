import type { Query, QueryCacheNotifyEvent, QueryClient, QueryKey } from '@tanstack/react-query';

import { backgroundRetryDelay, isPassingFailure } from './background-retry';

/**
 * Server-driven refreshes (a realtime event, a poll that saw a new signature, a schedule timer) that never
 * cancel a read in flight.
 *
 * `invalidateQueries` cancels a running fetch by default (`cancelRefetch: true`). When refreshes come
 * faster than a read answers — a busy group lesson, a slow network, the developer who receives every
 * event — every refresh cancels the read the previous one started and the screen never updates. With
 * `cancelRefetch: false` alone a refresh that joins a running read is lost instead: that read may have
 * left the server before the change, and its success clears the "invalidated" mark.
 *
 * So a refresh keeps the running read and marks the query dirty; when that read settles exactly one more
 * read follows (several refreshes during one read still give one follow-up), as the site's queued
 * `router.refresh()` calls run one after another. The follow-up is an ordinary invalidation: a query
 * without active observers is only marked stale. `cancelPendingRefreshes` forgets the follow-ups (sign-out,
 * the bridge unmounting).
 *
 * A refresh that finds no server (`network`, `503`) while its data is on the screen is tried again in the
 * background after 3, 6, 12 and then every 30 s, until one read succeeds, fails for another reason or the
 * screen goes away (95-sync-shell §2.6). Reconnecting reads stale queries at once by itself (TanStack). The
 * app's client does the same for the reads that do not come through here — the return to a screen, a pull —
 * once `retryBackgroundFailures` has been called on it.
 *
 * A user's own write keeps calling `invalidateQueries` / `refetch()` directly: cancelling a read that
 * started before the write is what keeps an older answer from overwriting the optimistic state.
 */
export type RefreshFilters = { queryKey: QueryKey; exact?: boolean };

/** A refreshed query until a read of it succeeds. */
type Watched = { query: Query; failures: number; timer: ReturnType<typeof setTimeout> | null };

type Coordinator = {
  /** Queries whose running read started before a refresh arrived, by hash. */
  dirty: Map<string, Query>;
  /** Queries whose refresh has not brought an answer yet, by hash. */
  watched: Map<string, Watched>;
  /** Every failed read over shown data is watched, not only a refresh (`retryBackgroundFailures`). */
  adopts: boolean;
  unsubscribe: (() => void) | null;
};

const coordinators = new WeakMap<QueryClient, Coordinator>();

function coordinatorOf(queryClient: QueryClient): Coordinator {
  let coordinator = coordinators.get(queryClient);
  if (!coordinator) {
    coordinator = { dirty: new Map(), watched: new Map(), adopts: false, unsubscribe: null };
    coordinators.set(queryClient, coordinator);
  }
  return coordinator;
}

function stopTimer(entry: Watched): void {
  if (entry.timer !== null) clearTimeout(entry.timer);
  entry.timer = null;
}

function unwatch(coordinator: Coordinator, hash: string): void {
  const entry = coordinator.watched.get(hash);
  if (!entry) return;
  stopTimer(entry);
  coordinator.watched.delete(hash);
}

function stopListeningWhenIdle(coordinator: Coordinator): void {
  if (coordinator.adopts || coordinator.dirty.size > 0 || coordinator.watched.size > 0) return;
  coordinator.unsubscribe?.();
  coordinator.unsubscribe = null;
}

/** A watched read ended: forget it, or arm the next silent try (`mayRetry` is false when another read follows anyway). */
function afterRead(queryClient: QueryClient, coordinator: Coordinator, query: Query, error: unknown, mayRetry: boolean): void {
  const entry = coordinator.watched.get(query.queryHash);
  if (!entry || entry.query !== query) return;
  stopTimer(entry);
  // Without data on the screen the failure is shown (`LoadFailure`) and the user decides.
  if (error === null || !isPassingFailure(error) || query.state.data === undefined || !query.isActive()) {
    coordinator.watched.delete(query.queryHash);
    return;
  }
  entry.failures += 1;
  if (!mayRetry) return;
  entry.timer = setTimeout(() => {
    entry.timer = null;
    // The screen went away meanwhile: its data stays stale and is read when it is shown again.
    if (query.isActive()) void refreshQueries(queryClient, { queryKey: query.queryKey, exact: true });
    else unwatch(coordinator, query.queryHash);
    stopListeningWhenIdle(coordinator);
  }, backgroundRetryDelay(entry.failures));
}

/** A read that failed for a passing reason, over data somebody looks at, and that nothing repeats by itself. */
function isLostRead(event: QueryCacheNotifyEvent): boolean {
  const { query } = event;
  return (
    event.type === 'updated' &&
    event.action.type === 'error' &&
    isPassingFailure(event.action.error) &&
    query.state.data !== undefined &&
    query.isActive() &&
    // A poll is its own next try.
    !query.observers.some((observer) => Boolean(observer.options.refetchInterval))
  );
}

function listen(queryClient: QueryClient, coordinator: Coordinator): void {
  if (coordinator.unsubscribe) return;
  coordinator.unsubscribe = queryClient.getQueryCache().subscribe((event: QueryCacheNotifyEvent) => {
    const query = event.query;
    if (coordinator.adopts && !coordinator.watched.has(query.queryHash) && isLostRead(event)) {
      coordinator.watched.set(query.queryHash, { query, failures: 0, timer: null });
    }
    const isDirty = coordinator.dirty.get(query.queryHash) === query;
    const isWatched = coordinator.watched.get(query.queryHash)?.query === query;
    if (!isDirty && !isWatched) return;
    if (event.type === 'removed') {
      if (isDirty) coordinator.dirty.delete(query.queryHash);
      if (isWatched) unwatch(coordinator, query.queryHash);
    } else if (event.type === 'updated' && query.state.fetchStatus === 'idle') {
      const settled = event.action.type === 'success' || event.action.type === 'error';
      if (isDirty) coordinator.dirty.delete(query.queryHash);
      // The follow-up of a dirty query is the next try by itself: no timer next to it.
      if (settled) afterRead(queryClient, coordinator, query, event.action.type === 'error' ? event.action.error : null, !isDirty);
      // The one follow-up read; a refresh arriving during it marks it dirty again. A read cancelled by
      // `cancelQueries` (reverted through `setState`) belongs to a write that re-reads after itself.
      if (isDirty && settled) void refreshQueries(queryClient, { queryKey: query.queryKey, exact: true });
    }
    stopListeningWhenIdle(coordinator);
  });
}

/** Re-reads the matching active queries (marks the rest stale) without cancelling a read in flight. */
export function refreshQueries(queryClient: QueryClient, filters: RefreshFilters): Promise<void> {
  const coordinator = coordinatorOf(queryClient);
  for (const query of queryClient.getQueryCache().findAll(filters)) {
    if (query.state.fetchStatus === 'fetching') coordinator.dirty.set(query.queryHash, query);
    if (query.isActive() && !query.isDisabled()) {
      const entry = coordinator.watched.get(query.queryHash);
      // This refresh reads now: a pending silent try is not needed next to it.
      if (entry?.query === query) stopTimer(entry);
      else coordinator.watched.set(query.queryHash, { query, failures: 0, timer: null });
    }
  }
  if (coordinator.dirty.size > 0 || coordinator.watched.size > 0) listen(queryClient, coordinator);
  return queryClient.invalidateQueries(filters, { cancelRefetch: false });
}

/**
 * Every read of `queryClient` that finds no server while its data is on the screen is tried again silently, the
 * ones screens start themselves included. Called once, for the app's client; lives as long as it does.
 */
export function retryBackgroundFailures(queryClient: QueryClient): void {
  const coordinator = coordinatorOf(queryClient);
  coordinator.adopts = true;
  listen(queryClient, coordinator);
}

/** Drops the silent tries (the app goes to the background: on its return everything shown is read once). */
export function cancelBackgroundRetries(queryClient: QueryClient): void {
  const coordinator = coordinators.get(queryClient);
  if (!coordinator) return;
  for (const entry of coordinator.watched.values()) stopTimer(entry);
  coordinator.watched.clear();
  stopListeningWhenIdle(coordinator);
}

/** Drops every pending follow-up read and silent try (sign-out, the realtime bridge unmounting). */
export function cancelPendingRefreshes(queryClient: QueryClient): void {
  const coordinator = coordinators.get(queryClient);
  if (!coordinator) return;
  coordinator.dirty.clear();
  cancelBackgroundRetries(queryClient);
}
