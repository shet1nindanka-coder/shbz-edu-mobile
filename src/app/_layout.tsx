// Root of the app (docs/spec/00-unified-contract.md §3.1):
//
//   RootNavigator
//   ├─ AuthStack ……… `index` (auth.launch) → `login` (auth.login)      no session
//   ├─ `consent` ………… the rules of the platform (auth.terms)            a teacher or a developer who has not accepted them: instead of RoleRoot
//   └─ RoleRoot ………… `(student)` | `(teacher)` | `(developer)`          chosen by user.role, never mixed
//      + root-level screens above the role's tree: `settings`, `notifications` (sheet),
//        `number-search` (modal), `file-viewer`, `board/[lessonId]` (the lesson whiteboard),
//        `board/[lessonId]/pdf`, `call/[lessonId]` (full screen, no dock), `demo` (mock builds)
//      + `legal`, `legal/[slug]` — the legal documents, outside every guard: signed out and before the rules are accepted too
//   <CallHost> …………… the lesson video call, above every screen and the dock, under the lock cover
//   <AiConsentEntry> … the question about the AI as a pupil comes in, a window over any page of his
//
// The full-screen routes are cards, not iOS modals (96 R28): a modal is a window of its own above the root one, and
// the window of a running call could not be seen over it.
//
// The guards make a role's tree unreachable for everyone else: a guarded route does not exist for the
// navigator, so there is no "access denied" screen and no bounce — the site's `requireUser` redirect has
// no visible equivalent here (90-addendum-2 B.7).
//
// `index` is only a redirect: `useRootStackKeeper` swaps it out as soon as something is above it, so the
// session's bottom route (the role tree, or `login`) is always the first route of this stack. The bottom
// routes also turn the iOS edge swipe off: there is nothing under them to swipe back to.
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider, router, type ErrorBoundaryProps, type Href } from 'expo-router';
import { useEffect, useMemo } from 'react';

import { AiConsentEntry } from '@/components/ai-consent';
import { DockHost, useRootStackKeeper } from '@/navigation';
import { AppProviders, IS_MOCK_BUILD, LessonCallProvider, markLaunchReady, useOpenRole, useSession } from '@/providers';
import { CallHost } from '@/screens/lesson-call';
import { LaunchScreen, LockGate, ReminderOpener } from '@/screens/shell';
import { RootErrorBoundary } from '@/screens/shell/RouteErrorBoundary';
import { OfflineBannerHost } from '@/services/network';
import { useOrientationPolicy } from '@/services/orientation';
import { useTheme } from '@/theme';

/**
 * expo-router renders the root layout's boundary in place of `RootLayout`, i.e. outside `AppProviders`:
 * the route boundary (session, role navigation) would throw there and take the whole app down.
 */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <RootErrorBoundary {...props} onHome={goHomeAfterRootError} />;
}

function goHomeAfterRootError(retry: () => Promise<void>): void {
  void retry().then(() => {
    try {
      router.replace('/' as Href);
    } catch {
      // No navigator yet: the launch route of the new root stack leads home by itself.
    }
  });
}

export const unstable_settings = { anchor: 'index' };

/**
 * A page over the whole window with its own way out. No edge swipe: it would fight a stroke drawn from the left edge
 * of the whiteboard (93-sync-whiteboard §3.8.1), a zoomed photo, and the back button of a call only minimises it.
 */
const FULL_SCREEN = { presentation: 'card', animation: 'fade', gestureEnabled: false } as const;

export default function RootLayout() {
  // A phone stays upright; a tablet turns both ways.
  useOrientationPolicy();
  return (
    <AppProviders>
      <LessonCallProvider>
        <RootNavigator />
      </LessonCallProvider>
    </AppProviders>
  );
}

function RootNavigator() {
  const theme = useTheme();
  const { status, user, legal } = useSession();
  const signedInRole = status === 'signedIn' ? (user?.role ?? null) : null;
  // Before the rules of the platform are accepted no route of the role exists (100 §8.1).
  const role = useOpenRole();
  // The role tree (or the login form) is the bottom of this stack: the launch route never stays under it,
  // so back / the edge swipe on a tab root leaves the app instead of rebuilding the role tree.
  useRootStackKeeper(signedInRole, legal.gate, status === 'signedIn' || status === 'signedOut');

  // The first screen (or «could not open») is mounted: the launch picture may leave.
  useEffect(() => {
    if (status !== 'restoring') markLaunchReady();
  }, [status]);

  // Navigator backgrounds follow the app theme, so a transition never flashes white in dark mode.
  const navigationTheme = useMemo(() => {
    const base = theme.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.accentSolid,
        background: theme.colors.pageBg,
        card: theme.colors.cardBg,
        text: theme.colors.textStrong,
        border: theme.colors.headerBorder,
        notification: theme.colors.dangerSolid,
      },
    };
  }, [theme]);

  // Until the stored session is resolved there is no navigator at all: the guards below are first
  // evaluated with the final role, so a deep entry (web reload, reminder tap) lands on its own screen.
  if (status === 'restoring' || status === 'restoreFailed') return <LaunchScreen />;

  const signedIn = signedInRole !== null;
  const open = role !== null;

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <OfflineBannerHost>
        <LockGate>
          {/* The dock floats above the role tree and settings; it is not a navigator's tab bar. */}
          <DockHost>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.pageBg } }}>
            <Stack.Screen name="index" options={{ animation: 'none' }} />

            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="login" options={{ animation: 'fade', gestureEnabled: false }} />
            </Stack.Protected>

            <Stack.Protected guard={signedIn && !open}>
              <Stack.Screen name="consent" options={{ animation: 'fade', gestureEnabled: false }} />
            </Stack.Protected>

            <Stack.Protected guard={role === 'STUDENT'}>
              <Stack.Screen name="(student)" options={{ animation: 'fade', gestureEnabled: false }} />
            </Stack.Protected>
            <Stack.Protected guard={role === 'TEACHER'}>
              <Stack.Screen name="(teacher)" options={{ animation: 'fade', gestureEnabled: false }} />
            </Stack.Protected>
            <Stack.Protected guard={role === 'DEVELOPER'}>
              <Stack.Screen name="(developer)" options={{ animation: 'fade', gestureEnabled: false }} />
            </Stack.Protected>

            <Stack.Protected guard={open}>
              <Stack.Screen name="settings" />
              {/* The sheet animates itself; its route only keeps the tabs visible underneath. */}
              <Stack.Screen
                name="notifications"
                options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }}
              />
              {/* The search panel drops from the top over the dimmed screen it was opened from. */}
              <Stack.Screen
                name="number-search"
                options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
              />
              <Stack.Screen name="file-viewer" options={FULL_SCREEN} />
              <Stack.Screen name="board/[lessonId]" options={FULL_SCREEN} />
              <Stack.Screen name="board/[lessonId]/pdf" options={{ presentation: 'card', animation: 'fade' }} />
              <Stack.Screen name="call/[lessonId]" options={FULL_SCREEN} />
            </Stack.Protected>

            {/* Read by everybody: from the login form, from the rules, from the settings. */}
            <Stack.Screen name="legal/index" />
            <Stack.Screen name="legal/[slug]" />

            <Stack.Protected guard={IS_MOCK_BUILD}>
              <Stack.Screen name="demo" />
            </Stack.Protected>

            {/* Verification galleries of the design system and of the math renderer; not linked from the app. */}
            <Stack.Screen name="dev-ui" />
            <Stack.Screen name="dev-math" />
          </Stack>
          </DockHost>
          <CallHost />
          <AiConsentEntry />
          <ReminderOpener />
        </LockGate>
      </OfflineBannerHost>
    </NavigationThemeProvider>
  );
}
