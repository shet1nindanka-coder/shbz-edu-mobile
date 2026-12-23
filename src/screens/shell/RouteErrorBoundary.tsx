import { useQueryClient } from '@tanstack/react-query';
import { usePathname, type ErrorBoundaryProps } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { I18nProvider, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useSession } from '@/providers';
import { isOnline } from '@/services/network';
import { getInterfaceSnapshot } from '@/services/preferences';
import { ThemeProvider, makeStyles } from '@/theme';
import { ErrorState } from '@/ui';

import { crashedAgain, planRetry, rememberRetry } from './route-retry';

/**
 * Error shell of a route (docs/spec/01-shell-auth.md §1.6): shown when a screen throws while rendering.
 * "Try again" re-reads what the screen shows and re-mounts the route (`route-retry.ts`: the second crash in a minute
 * also drops the cached answers); "Home" resets to the role's first tab. Every route file re-exports it
 * as `ErrorBoundary`, so one broken screen never takes the tab bar or the other screens down.
 *
 * Not for the root layout: its boundary sits outside `AppProviders` (expo-router wraps the layout itself),
 * where `useSession` / `useAppNavigation` throw — see `RootErrorBoundary`.
 */
export function RouteErrorBoundary({ retry }: ErrorBoundaryProps) {
  const { dict } = useI18n();
  const { status } = useSession();
  const navigation = useAppNavigation();
  const queryClient = useQueryClient();
  const path = usePathname();
  // Decided when the screen has crashed, not when the button is pressed: the user may read for longer than a minute.
  const [again] = useState(() => crashedAgain(path, Date.now()));
  const [offline, setOffline] = useState(false);

  const tryAgain = async () => {
    const plan = planRetry({ again, online: isOnline() });
    setOffline(plan === 'offline');
    if (plan === 'offline') return;
    rememberRetry(path, Date.now());
    // The screens that are still shown keep their data: only what nobody looks at can go.
    if (plan === 'dropCache') queryClient.removeQueries({ type: 'inactive' });
    // Only marked: the re-mounted screen reads its queries itself.
    await queryClient.invalidateQueries({ refetchType: 'none' });
    await retry();
  };

  const signedIn = status === 'signedIn';
  return (
    <ErrorShell
      title={signedIn ? dict.shells.errorTitle : dict.shells.loginErrorTitle}
      description={signedIn ? dict.shells.errorDescription : dict.shells.loginErrorDescription}
      retryLabel={dict.common.retry}
      retry={tryAgain}
      note={offline ? dict.connection.offlineAny : undefined}
      onHome={navigation.goHome}
    />
  );
}

/**
 * Error shell of the root layout: a render error in anything above the routes (the providers, the lock,
 * the offline strip, the root stack). expo-router renders this boundary in place of `RootLayout`, so no
 * provider of the app is mounted (one of them may be what threw). The shell brings its own theme and
 * language providers, fed from the module-level copy of the user's choice (`getInterfaceSnapshot`, ru /
 * system until the preferences have loaded; `system` follows the OS scheme), and the safe-area provider
 * of `ExpoRoot`. "Reload" mounts the providers again; `onHome` comes from the route file (no session,
 * no `useAppNavigation`).
 */
export function RootErrorBoundary({ retry, onHome }: ErrorBoundaryProps & { onHome: (retry: () => Promise<void>) => void }) {
  const { locale, themeMode } = getInterfaceSnapshot();
  return (
    <ThemeProvider mode={themeMode}>
      <I18nProvider locale={locale} onChangeLocale={ignoreLocaleChange}>
        <RootErrorShell retry={retry} onHome={() => onHome(retry)} />
      </I18nProvider>
    </ThemeProvider>
  );
}

/** Nobody owns the preference while the providers are down: the shell has no language switch anyway. */
function ignoreLocaleChange(): void {}

/** The words of the site's `app/error.tsx`: whose screen it is, is not known here (the session's provider is gone). */
function RootErrorShell({ retry, onHome }: { retry: () => Promise<void>; onHome: () => void }) {
  const { dict } = useI18n();
  return (
    <ErrorShell
      title={dict.shells.pageErrorTitle}
      description={dict.shells.pageErrorDescription}
      retryLabel={dict.shells.reload}
      retry={retry}
      onHome={onHome}
    />
  );
}

type ErrorShellProps = {
  title: string;
  description: string;
  retryLabel: string;
  retry: () => Promise<void>;
  note?: string;
  onHome: () => void;
};

function ErrorShell({ title, description, retryLabel, retry, note, onHome }: ErrorShellProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { dict } = useI18n();
  const [retrying, setRetrying] = useState(false);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]} testID="route-error">
      <ErrorState
        title={title}
        description={description}
        retryLabel={retryLabel}
        retrying={retrying}
        onRetry={() => {
          setRetrying(true);
          void retry().finally(() => setRetrying(false));
        }}
        secondaryLabel={dict.common.home}
        onSecondary={onHome}
        note={note}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, justifyContent: 'center', paddingHorizontal: t.space.gutter, backgroundColor: t.colors.pageBg },
}));
