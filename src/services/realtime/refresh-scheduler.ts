/**
 * When the realtime bridge re-reads what is on the screen (95-sync-shell §2.8, 96 R35; the site's
 * `components/dashboard-realtime-listener.tsx`). `planRefresh` decides WHETHER and WHEN from the page the user is
 * on, the table of `invalidation.ts` WHAT:
 *
 * - no plan → the queries are only marked stale: their screen reads them when it is shown (`useRefetchOnFocus`);
 * - a plan → one refresh after `max(now + delayMs, lastRefresh + minGapMs)`; events until then join it, and
 *   only an earlier moment moves it;
 * - the bell stays outside the plan: a student's is read 1.5 s after every delivered event; that of the staff 1 s after the
 *   first `notifications-changed` of a burst (photos are sent one by one), after a gap and on the return. That event says
 *   nothing about the page: it is not read and nothing is marked stale (98 R23);
 * - after a gap everything the role shows is read once, after a delay that spreads the clients of a
 *   restarted server; after the return to the app — in 300 ms.
 *
 * No React and no QueryClient: the bridge hook gives it the clock, the timers and the two actions.
 */
import type { RealtimeEvent, UserRole } from "@/api/types";
import { POLLING } from "@/api/types/limits";
import { planRefresh, reconnectRefreshDelay } from "@/domain/dashboard-refresh";
import { OVERLAY_SEGMENTS } from "@/navigation/routes";

import { BELL_PREFIX, dedupePrefixes, invalidationPrefixesAfterGap, invalidationPrefixesFor, type InvalidationPrefix } from "./invalidation";

/** The app is in front again: the user looks at the page right now. */
export const RETURN_REFRESH_MS = 300;

/**
 * The page inside the role's tree after a navigation: an overlay (settings, the bell, the board, a call …) keeps the
 * page under it, which is still there to be refreshed. Started on an overlay (a link to a board) no page is known
 * yet, and the role's home stands for it.
 */
export function pageAfterNavigation(page: string | null, pathname: string): string {
  return OVERLAY_SEGMENTS.includes(pathname.split("/")[1] ?? "") ? (page ?? "/") : pathname;
}

export type RefreshSchedulerOptions = {
  role: UserRole;
  userId: string;
  /** The path of the page inside the role's tree, also while an overlay covers it. */
  pathname: () => string;
  /** Re-reads the queries of a prefix that are on the screen, marks the rest stale. */
  refresh: (prefix: InvalidationPrefix) => void;
  /** Only marks the queries of a prefix stale. */
  markStale: (prefix: InvalidationPrefix) => void;
  now?: () => number;
  random?: () => number;
};

export type RefreshScheduler = {
  /** An event the stream delivered. */
  event: (event: RealtimeEvent) => void;
  /** The stream is back after a refusal or a break: events were lost. */
  gap: () => void;
  /** The app is in the foreground again after a time without a stream. */
  returned: () => void;
  /** Forgets everything that is waiting. */
  cancel: () => void;
};

type Wait = { timer: ReturnType<typeof setTimeout>; at: number };

export function createRefreshScheduler(options: RefreshSchedulerOptions): RefreshScheduler {
  const { role, userId, pathname, refresh, markStale, now = Date.now, random = Math.random } = options;
  let pending: InvalidationPrefix[] = [];
  let wait: Wait | null = null;
  let bell: ReturnType<typeof setTimeout> | null = null;
  let lastRefresh = Number.NEGATIVE_INFINITY;

  const flush = () => {
    wait = null;
    lastRefresh = now();
    const prefixes = dedupePrefixes(pending);
    pending = [];
    for (const prefix of prefixes) refresh(prefix);
  };

  const schedule = (prefixes: readonly InvalidationPrefix[], delayMs: number, minGapMs = 0) => {
    pending.push(...prefixes);
    const at = Math.max(now() + delayMs, lastRefresh + minGapMs);
    if (wait) {
      if (wait.at <= at) return;
      clearTimeout(wait.timer);
    }
    wait = { timer: setTimeout(flush, Math.max(0, at - now())), at };
  };

  const ringBell = (delayMs: number) => {
    bell ??= setTimeout(() => {
      bell = null;
      refresh(BELL_PREFIX);
    }, delayMs);
  };

  return {
    event(event) {
      if (role === "STUDENT") ringBell(POLLING.realtimeRefetchDebounceMs);
      if (event.kind === "notifications-changed") {
        ringBell(POLLING.bellSettleMs);
        return;
      }
      const prefixes = invalidationPrefixesFor(event, role);
      const plan = planRefresh({ role, userId, pathname: pathname(), event, random });
      if (plan) schedule(prefixes, plan.delayMs, plan.minGapMs);
      else for (const prefix of prefixes) markStale(prefix);
    },
    gap() {
      schedule(invalidationPrefixesAfterGap(role), reconnectRefreshDelay(pathname(), random));
    },
    returned() {
      schedule(invalidationPrefixesAfterGap(role), RETURN_REFRESH_MS);
    },
    cancel() {
      if (wait) clearTimeout(wait.timer);
      if (bell) clearTimeout(bell);
      wait = null;
      bell = null;
      pending = [];
    },
  };
}
