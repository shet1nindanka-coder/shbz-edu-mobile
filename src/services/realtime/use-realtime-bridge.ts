import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useApi, type RealtimeConnectionState, type UserRole } from '@/api';
import { cancelBackgroundRetries, cancelPendingRefreshes, refreshQueries } from '@/services/query';

import { publishRealtimeState } from './realtime-state';
import { createRefreshScheduler, pageAfterNavigation } from './refresh-scheduler';

/**
 * One realtime subscription while a user is signed in and the app is in the foreground
 * (docs/spec/01-shell-auth.md §5.7, 90-addendum-6 §8.4). Which event re-reads what is on the screen, and when, is
 * `createRefreshScheduler`. A refresh never cancels a read in flight: it is followed by one more read instead
 * (`refreshQueries`), so a steady stream of events cannot keep every read from landing; one that finds no
 * server is tried again silently. A refused handshake is never shown; after a gap (background, refusal)
 * everything shown is read once because the server has no replay.
 */
export function useRealtimeBridge(role: UserRole | null, userId: string | null): void {
  const api = useApi();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  // The page inside the role's tree, read when an event comes: a navigation must not re-open the stream.
  const page = useRef(pageAfterNavigation(null, pathname));
  useEffect(() => {
    page.current = pageAfterNavigation(page.current, pathname);
  }, [pathname]);

  useEffect(() => {
    if (role === null || userId === null) return;

    const scheduler = createRefreshScheduler({
      role,
      userId,
      pathname: () => page.current,
      refresh: (prefix) => void refreshQueries(queryClient, { queryKey: prefix }),
      markStale: (prefix) => void queryClient.invalidateQueries({ queryKey: prefix, refetchType: 'none' }),
    });

    let unsubscribe: (() => void) | null = null;
    // Events were missed while the stream was refused.
    let gap = false;
    // The stream of this subscription has opened before: a second `open` is a reconnect (sleep, server
    // restart, a stream the server closed), and events were lost in between (91-sync-shell §2.5).
    let openedBefore = false;

    const onState = (state: RealtimeConnectionState) => {
      publishRealtimeState(state);
      if (state.status === 'refused') gap = true;
      if (state.status === 'open') {
        if (gap || openedBefore) scheduler.gap();
        gap = false;
        openedBefore = true;
      }
    };
    const open = () => {
      if (unsubscribe) return;
      openedBefore = false;
      unsubscribe = api.shell.subscribeRealtime((event) => scheduler.event(event), { onState });
    };
    const close = () => {
      unsubscribe?.();
      unsubscribe = null;
    };

    if (AppState.currentState !== 'background') open();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        if (!unsubscribe) {
          // Back in the foreground: reconnect and read once what is shown (the "pending while hidden" refresh).
          gap = false;
          scheduler.returned();
          open();
        }
      } else if (next === 'background') {
        close();
        // Nobody looks: what waits is covered by the one read of the return.
        scheduler.cancel();
        cancelBackgroundRetries(queryClient);
      }
    });

    return () => {
      subscription.remove();
      close();
      scheduler.cancel();
      // Signed out or unmounted: the follow-up reads of refreshes still in flight are not wanted.
      cancelPendingRefreshes(queryClient);
      publishRealtimeState({ status: 'closed' });
    };
  }, [api, queryClient, role, userId]);
}
