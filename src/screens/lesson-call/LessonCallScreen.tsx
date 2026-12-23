// `lessonCall.main` — the page of a lesson's call (docs/spec/95-sync-lesson-call.md §3.8.4). It decides what may be done
// now — opens the check by itself, says «not open yet», «closed», «not yours» on paper — and tells the provider that the
// full place is here while it is in front. The picture itself is drawn above it by `CallHost`.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError } from '@/api';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { formatInZone } from '@/domain/dates';
import { zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useScreenFocused, useScreenLive, type ScreenParams } from '@/navigation';
import { useHintsEnabled, useLessonCall } from '@/providers';
import { DetailAppBar } from '@/screens/shell';
import type { CallEnd, CallEngine, CallStatus } from '@/services/call';
import { ThemeProvider, makeStyles, useTheme } from '@/theme';
import { EmptyState, IconButton, Screen, Spinner, useOverlayCovered, useWindowContentTop } from '@/ui';

import { CallEndCard } from './call-end';
import { registerCallPage } from './call-page';
import { callPageState } from './logic';
import { useCallPageQuery } from './use-call-page-query';

export type LessonCallScreenProps = ScreenParams['lessonCall.main'] & {
  /** The way the user came, or the lesson when a link opened this page (the route decides). */
  onBack: () => void;
};

/** Who is inside and whether the viewer may enter: asked for while the page is in front (the site's `POLL_MS`). */
const POLL_MS = 10_000;
/** A read that missed the opening by a little (a clock a second behind) asks again after this. */
const OPEN_RETRY_MS = 5_000;
/** A little after `opensAt`, so the server already counts the call as open. */
const OPEN_SLACK_MS = 500;

const subscribeNothing = () => () => undefined;

/** Status and end of the engine as one string: the page wakes when they change, not on every word said in the call. */
function useEngineEnd(engine: CallEngine | null): { status: CallStatus; ended: CallEnd | null } | null {
  const text = useSyncExternalStore(
    engine?.subscribe ?? subscribeNothing,
    () => (engine ? `${engine.getSnapshot().status} ${engine.getSnapshot().ended ?? ''}` : ''),
    () => '',
  );
  if (!text) return null;
  const [status, ended] = text.split(' ') as [CallStatus, CallEnd | ''];
  return { status, ended: ended || null };
}

export function LessonCallScreen({ lessonId, onBack }: LessonCallScreenProps) {
  const { dict, locale, m, zone } = useI18n();
  const hints = useHintsEnabled();
  const t = dict.call;
  const focused = useScreenFocused();
  const inFront = useScreenLive();
  // The strip «нет сети» is light and lies under the clock itself.
  const underStrip = useWindowContentTop() > 0;
  const { call, live, resumable, open, close, setStage } = useLessonCall();
  const engine = call?.lessonId === lessonId ? call.engine : null;
  const here = useEngineEnd(engine);

  // Polled also after «удалён»: the leader may let the student back, and the check comes by itself.
  const [polling, setPolling] = useState(false);
  const query = useCallPageQuery(lessonId, { enabled: true, pollMs: inFront && polling ? POLL_MS : false });
  const { data: page, dataUpdatedAt, refetch } = query;
  const isOpen = page?.phase === 'open' && page.enabled;
  if (isOpen !== polling) setPolling(isOpen);

  // «Удалён» is what the room said; whether it is still true only the server knows, and the last read is older.
  const removed = here?.status === 'ended' && here.ended === 'removed';
  const [rechecked, setRechecked] = useState(false);
  useEffect(() => {
    if (!removed) return;
    let current = true;
    void refetch({ cancelRefetch: false }).then((result) => {
      if (current && result.isSuccess) setRechecked(true);
    });
    return () => {
      current = false;
      setRechecked(false);
    };
  }, [refetch, removed]);

  /** The viewer is going away: nothing opens by itself any more. */
  const [leaving, setLeaving] = useState(false);
  const state = callPageState({
    here,
    page,
    notFound: isApiError(query.error) && query.error.status === 404,
    failed: isLoadFailed(query),
    rechecked,
  });

  const title = page?.title ?? '';
  const role = page?.role ?? 'student';
  const joinNow = resumable?.lessonId === lessonId;
  // Opened by a link with the app still behind its lock: the camera, the question for it and the way back into a call
  // wait for the unlock.
  const covered = useOverlayCovered();
  useEffect(() => {
    if (!focused || covered || leaving || (state !== 'ready' && state !== 'reopen')) return;
    open({ lessonId, title, role }, { joinNow });
  }, [covered, focused, joinNow, leaving, lessonId, open, role, state, title]);

  // The full place is here while the page is in front; without it the call lives in its window.
  useEffect(() => {
    if (!focused) return;
    setStage(lessonId);
    return () => setStage(null);
  }, [focused, lessonId, setStage]);

  const leave = useCallback(() => {
    setLeaving(true);
    onBack();
  }, [onBack]);
  useEffect(() => (focused ? registerCallPage({ minimize: onBack, leave }) : undefined), [focused, leave, onBack]);

  // Android «back»: a live call only gets smaller, the check and an ended call are closed.
  useEffect(() => {
    if (!focused || !engine || live) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      close();
      return true;
    });
    return () => subscription.remove();
  }, [close, engine, focused, leave, live]);

  // Before the window: read again when it opens, by the server's clock.
  const upcomingAt = state === 'upcoming' ? (page?.opensAt ?? null) : null;
  const serverNow = page?.serverNow ?? null;
  useEffect(() => {
    if (!upcomingAt || !serverNow) return;
    const offset = Date.parse(serverNow) - dataUpdatedAt;
    const wait = Date.parse(upcomingAt) - (Date.now() + (Number.isFinite(offset) ? offset : 0));
    if (!Number.isFinite(wait)) return;
    const timer = setTimeout(() => void refetch(), wait > 0 ? Math.min(wait + OPEN_SLACK_MS, 2_147_483_000) : OPEN_RETRY_MS);
    return () => clearTimeout(timer);
  }, [dataUpdatedAt, refetch, serverNow, upcomingAt]);

  if (state === 'call' || state === 'loading' || state === 'ready' || state === 'reopen' || state === 'blocked') {
    return (
      <ThemeProvider mode="dark">
        <DarkField waiting={state !== 'call' && state !== 'blocked' && !leaving} removed={state === 'blocked'} onBack={leave} />
        {focused && !underStrip ? <StatusBar style="light" /> : null}
      </ThemeProvider>
    );
  }

  const header = <DetailAppBar title={title || t.title} backTitle={dict.whiteboard.back} onBack={leave} />;
  if (state === 'failed') {
    return (
      <Screen header={header} testID="call-error">
        <LoadFailure query={query} />
      </Screen>
    );
  }

  const opensAt = page?.opensAt ?? null;
  const today = opensAt !== null && zonedDayKey(opensAt, zone) === zonedDayKey(serverNow ?? opensAt, zone);
  const time = formatInZone(opensAt, 'time', locale, zone) ?? '';
  const moment = formatInZone(opensAt, 'dayMonthTime', locale, zone) ?? '';
  const [heading, text] =
    state === 'denied'
      ? [t.page.deniedTitle, t.page.denied]
      : state === 'disabled'
        ? [t.page.deniedTitle, t.page.disabled]
        : state === 'closed'
          ? [t.page.closedTitle, t.page.closed]
          : state === 'unscheduled'
            ? [t.page.upcomingTitle, t.page.unscheduled]
            : today
              ? [format(t.opensAt, { time }), hints ? format(t.page.upcoming, { time }) : undefined]
              : [t.page.upcomingTitle, format(hints ? t.page.upcoming : m.lessonCall.opens, { time: moment })];
  return (
    <Screen header={header} testID={`call-${state}`}>
      <EmptyState icon="video" title={heading} hint={text} />
    </Screen>
  );
}

/** Under the picture of the call: the same dark field, so that nothing white flashes when it comes and goes. */
function DarkField({ waiting, removed, onBack }: { waiting: boolean; removed: boolean; onBack: () => void }) {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { dict } = useI18n();
  return (
    <View style={styles.field} testID={removed ? 'call-blocked' : 'call-field'}>
      {/* Under the picture of the call there is nothing: it shows through while the window grows into the page. */}
      {waiting || removed ? <View style={[styles.back, { top: Math.max(insets.top, theme.space.sm) + theme.space.sm, left: insets.left + theme.space.lg }]}>
        <IconButton icon="chevronLeft" variant="glass" accessibilityLabel={dict.call.cancel} onPress={onBack} />
      </View> : null}
      {waiting ? <Spinner size={theme.sizes.icon.lg} color="textStrong" accessibilityLabel={dict.call.opening} /> : null}
      {removed ? <CallEndCard ended="removed" /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  field: { flex: 1, backgroundColor: t.colors.pageBg, alignItems: 'center', justifyContent: 'center', padding: t.space.xl },
  back: { position: 'absolute' },
}));
