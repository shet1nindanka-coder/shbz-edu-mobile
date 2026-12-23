import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Appearance, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEVICE_ZONE } from '@/domain/time-zone';
import { I18nProvider } from '@/i18n';
import { FileServiceProvider } from '@/services/files';
import { startNetworkMonitor } from '@/services/network';
import { createPersistOptions, markRestoredQueriesStale } from '@/services/query';
import { ThemeProvider, useAppFonts, useTheme, type ThemeMode } from '@/theme';

import { LaunchCurtain } from './launch-curtain';
import { PreferencesProvider, usePreferences } from './preferences-provider';
import { getQueryClient } from './query';
import { getAppRuntime } from './services';
import { SessionProvider } from './session-provider';
import { ShellEffects } from './shell-effects';

// The native splash stays until the preferences are read, so the launch picture (`LaunchCurtain`) that takes over
// from it is already in the user's theme and language.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Start of this run of the app: cached data older than this was restored from disk. */
const APP_STARTED_AT = Date.now();

/** The restored cache predates this run and missed every realtime event meanwhile: refetch it once. */
const onCacheRestored = () => markRestoredQueriesStale(getQueryClient(), APP_STARTED_AT);

export type AppProvidersProps = { children: ReactNode };

/**
 * The composition root (React half). Order matters: preferences decide theme and language; the query
 * cache is restored before any screen asks for data; the session wraps everything that needs a user.
 */
export function AppProviders({ children }: AppProvidersProps) {
  const runtime = getAppRuntime();

  useEffect(() => {
    startNetworkMonitor();
  }, []);

  // The mock backend coalesces its saves; leaving the foreground is the last sure moment to write them
  // out (the OS may kill a backgrounded app without notice).
  useEffect(() => {
    const mock = runtime.mock;
    if (!mock) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') void mock.flush().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [runtime]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PreferencesProvider store={runtime.preferences}>
          <Themed>{children}</Themed>
        </PreferencesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Themed({ children }: { children: ReactNode }) {
  const runtime = getAppRuntime();
  const { preferences, loaded, setLocale } = usePreferences();
  const fonts = useAppFonts();
  const persistOptions = useMemo(() => createPersistOptions(runtime.storage), [runtime.storage]);
  // A font that failed to load must not keep the launch picture forever: the app renders with system fonts.
  const fontsReady = fonts.loaded || fonts.error !== null;
  const zoneEpoch = useZoneEpoch();

  if (!loaded) return null;

  return (
    <ThemeProvider mode={preferences.themeMode}>
      <SystemChrome mode={preferences.themeMode} />
      <I18nProvider locale={preferences.locale} onChangeLocale={setLocale} zoneEpoch={zoneEpoch}>
        {fontsReady ? (
          <PersistQueryClientProvider client={getQueryClient()} persistOptions={persistOptions} onSuccess={onCacheRestored}>
            <FileServiceProvider service={runtime.files}>
              <SessionProvider>
                <ShellEffects />
                {children}
              </SessionProvider>
            </FileServiceProvider>
          </PersistQueryClientProvider>
        ) : null}
        <LaunchCurtain fontsReady={fontsReady} />
      </I18nProvider>
    </ThemeProvider>
  );
}

/**
 * Dates are shown in the device zone, whose offset the engine reads on every call; a phone that changed zone
 * while in the background shows the new zone on the next render. The epoch makes memoised labels re-render
 * on return to the foreground — the twin of the site re-reporting the zone on `visibilitychange`
 * (docs/spec/91-sync-shell.md §2.2 item 7).
 *
 * Cached responses carry texts the server rendered in the old zone (lesson display titles, docs/spec/
 * 94-sync-contract.md R1; 93-sync-shell.md §2.3): when the device offset changed, every query is refetched,
 * as after a locale switch. Mounted screens refetch now, the rest when they open.
 */
function useZoneEpoch(): number {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    let offset = DEVICE_ZONE.offsetMinutesAt(Date.now());
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      const current = DEVICE_ZONE.offsetMinutesAt(Date.now());
      if (current !== offset) {
        offset = current;
        void getQueryClient().invalidateQueries();
      }
      setEpoch((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);
  return epoch;
}

/**
 * Status-bar icons and the window background follow the resolved theme (no white flash in dark mode), and
 * the native UI follows the in-app choice too: the Android date / time dialogs, iOS system sheets and
 * alerts. `system` removes the override, so the OS scheme applies again.
 *
 * Known limit (Android): the navigation-bar buttons and their contrast scrim do NOT follow an in-app theme
 * that differs from the system one. React Native sets them once, in the activity's `onCreate`
 * (`Window.enableEdgeToEdge`, from the system night mode), and the activity is not recreated on a night-mode
 * change (`uiMode` is in its configChanges); nothing installed can set them from JS (expo-system-ui only
 * paints the window background, StatusBar only the status bar, react-native-screens only hides the bar).
 * Sheets (RN `Modal` dialogs) run `enableEdgeToEdge` per dialog with the overridden mode, so under a sheet
 * the bar does follow the app. With expo-navigation-bar (not a dependency) the fix is one line in the
 * effect below: `if (Platform.OS === 'android') NavigationBar.setStyle(theme.dark ? 'light' : 'dark');`.
 */
function SystemChrome({ mode }: { mode: ThemeMode }) {
  const theme = useTheme();
  const background = theme.colors.pageBg;
  // Not touched until the user picks an explicit theme: the default needs no override, and on Android
  // every change of the night mode is a configuration change of the activity.
  const overridden = useRef(false);

  useEffect(() => {
    // react-native-web has no override: the page follows the browser, the JS theme is already right.
    if (Platform.OS === 'web' || typeof Appearance.setColorScheme !== 'function') return;
    if (mode === 'system' && !overridden.current) return;
    overridden.current = mode !== 'system';
    Appearance.setColorScheme(mode === 'system' ? 'auto' : mode);
  }, [mode]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(background).catch(() => undefined);
  }, [background]);

  return <StatusBar style={theme.statusBarStyle} />;
}

const styles = StyleSheet.create({ root: { flex: 1 } });
