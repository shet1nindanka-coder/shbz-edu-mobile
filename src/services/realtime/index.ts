// Realtime: the event → query-invalidation table and the rule of when to read (pure), and the bridge hook the
// composition root mounts.
// Screens that need the raw events subscribe through `useApi().shell.subscribeRealtime` themselves.
export {
  BELL_PREFIX,
  dedupePrefixes,
  invalidationPrefixesAfterGap,
  invalidationPrefixesFor,
  prefixId,
  type InvalidationPrefix,
} from './invalidation';
export { getRealtimeState, useRealtimeState } from './realtime-state';
export { RETURN_REFRESH_MS, createRefreshScheduler, pageAfterNavigation, type RefreshScheduler, type RefreshSchedulerOptions } from './refresh-scheduler';
export { useRealtimeBridge } from './use-realtime-bridge';
