import * as Linking from 'expo-linking';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { UserRole } from '@/api/types';

import { rememberPendingLink } from './pending-link';

/**
 * Keeps a call link that reaches the app while nobody is signed in (see `pending-link.ts`): the URL the app was opened
 * with, when the stored session resolves to «signed out», and the links that arrive over the login form.
 *
 * `resolved` = the session is known. The opening URL is read before that, on the first commit: on web the redirect to
 * the login form replaces the address. It counts once — a person who opened the app by a link and signs out an hour
 * later must not hand that link to whoever signs in next.
 */
export function useCallLinkKeeper(role: UserRole | null, resolved: boolean): void {
  const openingUrl = useRef<Promise<string | null> | null>(null);
  useEffect(() => {
    openingUrl.current = Linking.getInitialURL().catch(() => null);
  }, []);

  useEffect(() => {
    if (!resolved) return;
    const url = openingUrl.current;
    openingUrl.current = null;
    if (role === null) void url?.then(rememberPendingLink);
  }, [role, resolved]);

  const signedOut = resolved && role === null;
  useEffect(() => {
    // The browser opens a link as a new page: there is nothing to listen to.
    if (!signedOut || Platform.OS === 'web') return;
    const subscription = Linking.addEventListener('url', ({ url }) => rememberPendingLink(url));
    return () => subscription.remove();
  }, [signedOut]);
}
