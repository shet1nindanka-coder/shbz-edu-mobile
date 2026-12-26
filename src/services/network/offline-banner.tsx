import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { ThemeProvider, makeStyles, useTheme } from '@/theme';
import { Enter, Icon, Text, WindowFrameProvider, useStatusAnnouncement } from '@/ui';

import { useNowTick } from '../clock/use-now-tick';
import { offlineStripHeight, offlineWords, newestAnswerAt } from './offline-words';
import { useIsOnline, useOfflineSince } from './network-state';
import { useIsOfflineStripDark } from './strip-tone';

export type OfflineBannerHostProps = { children: ReactNode };

/** Answers older than this run of the app: what a start without a connection has to show. */
const STARTED_AT = Date.now();

/**
 * Wraps the navigator: while the device is offline a slim strip lies over the top edge of the app. It takes no room and changes no
 * inset, so nothing on a page moves when the connection blinks: it used to push the whole app down by 31 points, up to 93 on a page
 * that had been scrolled (test people, round 5). It covers the status bar and the first points under it, where no header, no island of
 * the whiteboard and no button of a call begins.
 *
 * It says since when there is no internet; after a start without it — of what time the data are. Never «показано на 17:45» in the
 * first case: a page that nobody has refreshed for hours is older than the moment the connection went.
 *
 * Over a video call it is dark, as the call is in both themes (`useDarkOfflineStrip`). Sheets and the photo viewer are windows of their
 * own above it, as before.
 */
export function OfflineBannerHost({ children }: OfflineBannerHostProps) {
  const online = useIsOnline();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { name } = useTheme();
  const dark = useIsOfflineStripDark();
  // The tree shape is the same online and offline: the strip must never remount the navigator.
  return (
    <View style={styles.root}>
      <WindowFrameProvider insets={insets} contentTop={0}>
        <View style={styles.content}>{children}</View>
      </WindowFrameProvider>
      {online ? null : (
        <ThemeProvider mode={dark ? 'dark' : name}>
          <OfflineStrip top={insets.top} />
        </ThemeProvider>
      )}
    </View>
  );
}

function OfflineStrip({ top }: { top: number }) {
  const styles = useStyles();
  const theme = useTheme();
  const { m, locale, zone } = useI18n();
  const since = useOfflineSince();
  // Midnight: «17:45» becomes «26 дек., 17:45».
  const now = useNowTick(60_000);
  const queryClient = useQueryClient();
  const restoring = useIsRestoring();
  const cache = queryClient.getQueryCache();
  const readAt = () => (since !== null || restoring ? 0 : newestAnswerAt(cache.getAll(), STARTED_AT));
  const dataAt = useSyncExternalStore((notify) => cache.subscribe(notify), readAt, readAt);
  // Once, when it appears: the time in it is no news.
  useStatusAnnouncement(m.common.offline.banner);
  const text = offlineWords({ since, dataAt: dataAt > 0 ? dataAt : null, now }, m.common.offline, locale, zone);
  return (
    <View style={styles.layer}>
      <Enter offset={0} duration={theme.motion.duration.enter}>
        <View accessibilityRole="alert" accessibilityLabel={text} testID="offline-banner" style={[styles.strip, { height: offlineStripHeight(top) }]}>
          <Icon name="wifiOff" size={14} color="yellowText" />
          <Text variant="chip" color="yellowText" numberOfLines={1} style={styles.text}>
            {text}
          </Text>
        </View>
      </Enter>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.pageBg },
  content: { flex: 1 },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
  // The words stand at its lower edge, under the clock and the island.
  strip: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: t.space.xs,
    paddingBottom: 1,
    paddingHorizontal: t.space.gutter,
    backgroundColor: t.colors.yellowSoft,
  },
  text: { flexShrink: 1 },
}));
