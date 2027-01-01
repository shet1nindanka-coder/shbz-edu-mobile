// `board.main` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.8.2): the states of the site's
// `app/board/[lessonId]/page.tsx`. Loading → a white sheet with the islands' skeletons; 404 → not found with
// «К занятию»; not open yet / closed / no time → a paper screen with one empty state (and, before the window,
// a read again at `opensAt` by the server's clock — the site's `LessonStartWatcher`); open → the board, which
// stays on screen once opened (its edits live in its engine) even if a later read says the window ended or there is no
// access. Only a lesson that was moved takes it away: the board is not open yet by the new time (95-sync-whiteboard §3.8).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError, useApi, type BoardView } from '@/api';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { formatInZone } from '@/domain/dates';
import { zonedDayKey } from '@/domain/time-zone';
import type { WhiteboardItem, WhiteboardState } from '@/domain/whiteboard';
import { format, useI18n } from '@/i18n';
import { useCurrentUser, useHintsEnabled } from '@/providers';
import { boardDisk } from '@/services/board-outbox';
import { DetailAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, Screen, Skeleton } from '@/ui';

import { BoardNotFound } from './board-not-found';
import { BOARD_SHEET, BOARD_SKELETON } from './board-palette';
import { BoardRoom } from './board-room';
import { boardPlace } from './board-kept-outbox';

type OpenView = BoardView & { snapshot: { state: WhiteboardState; items: WhiteboardItem[] } };

function isOpen(view: BoardView | undefined): view is OpenView {
  return view?.phase === 'open' && view.snapshot !== null;
}

/** A read that missed the opening by a little (a clock a second behind) asks again after this. */
const OPEN_RETRY_MS = 5000;
/** A little after `opensAt`, so the server already counts the board as open. */
const OPEN_SLACK_MS = 500;

export type BoardScreenProps = {
  lessonId: string;
  /** «К занятию»: the route decides (history back, else the lesson's screen of the role). */
  onBack: () => void;
};

const useStyles = makeStyles(() => ({
  sheet: { flex: 1, backgroundColor: BOARD_SHEET },
  topRow: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', alignItems: 'center' },
  skeleton: { backgroundColor: BOARD_SKELETON },
}));

function LoadingSheet() {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const gap = theme.tablet ? theme.space.md : theme.space.xs;
  const height = theme.sizes.control.md + theme.space.xs;
  return (
    <View style={styles.sheet} testID="board-loading">
      <View style={[styles.topRow, { top: insets.top + gap, left: insets.left + gap, right: insets.right + gap }]}>
        <Skeleton width={height * 3} height={height} radius="lg" style={styles.skeleton} />
        <Skeleton width={height * 3} height={height} radius="lg" style={styles.skeleton} />
      </View>
      <View style={[styles.bottom, { bottom: insets.bottom + gap, left: insets.left + gap, right: insets.right + gap }]}>
        <Skeleton width={height * 6} height={height} radius="lg" style={styles.skeleton} />
      </View>
    </View>
  );
}

export function BoardScreen({ lessonId, onBack }: BoardScreenProps) {
  const api = useApi();
  const { dict, locale, m, zone } = useI18n();
  const hints = useHintsEnabled();
  const t = dict.whiteboard;

  // The stream drives an open board; this read is the page itself (and its window), not refetched on focus.
  const query = useQuery({
    queryKey: ['board', 'getBoard', lessonId],
    queryFn: ({ signal }) => api.board.getBoard(lessonId, { signal }),
  });
  const data = query.data;
  const receivedAt = query.dataUpdatedAt;

  // Once open, the board stays: a later read only refreshes its title, window and conditions.
  const [opened, setOpened] = useState<{ view: OpenView; receivedAt: number } | null>(null);
  if (isOpen(data)) {
    if (opened === null || opened.view !== data) setOpened({ view: data, receivedAt });
  } else if (opened !== null && (data?.phase === 'upcoming' || data?.phase === 'unscheduled')) {
    setOpened(null);
  }
  const noAccess = isApiError(query.error) && query.error.status === 404;
  // What an app that was closed had left unsent for it has nowhere to go any more.
  const userId = useCurrentUser().id;
  const isOver = data?.phase === 'closed' && opened === null;
  useEffect(() => {
    if (isOver) boardDisk.forget(boardPlace(userId, lessonId));
  }, [isOver, lessonId, userId]);

  // Before the window: read again when it opens (by the server's clock, as the site's watcher does).
  const upcomingAt = data?.phase === 'upcoming' ? data.opensAt : null;
  const serverNow = data?.serverNow ?? null;
  const { refetch } = query;
  useEffect(() => {
    if (!upcomingAt || !serverNow) return;
    const offset = Date.parse(serverNow) - receivedAt;
    const wait = Date.parse(upcomingAt) - (Date.now() + (Number.isFinite(offset) ? offset : 0));
    if (!Number.isFinite(wait)) return;
    const timer = setTimeout(() => void refetch(), wait > 0 ? Math.min(wait + OPEN_SLACK_MS, 2_147_483_000) : OPEN_RETRY_MS);
    return () => clearTimeout(timer);
  }, [receivedAt, refetch, serverNow, upcomingAt]);

  if (opened) {
    return (
      <BoardRoom
        lessonId={lessonId}
        view={opened.view}
        receivedAt={opened.receivedAt}
        closedByRead={data?.phase === 'closed' ? 'expired' : noAccess ? 'noAccess' : null}
        onBack={onBack}
      />
    );
  }

  if (!data) {
    if (noAccess) {
      return <BoardNotFound error={query.error} backLabel={t.back} onBack={onBack} testID="board-not-found" />;
    }
    if (isLoadFailed(query)) {
      return (
        <Screen header={<DetailAppBar title={t.open} backTitle={t.back} onBack={onBack} />} testID="board-error">
          <LoadFailure query={query} />
        </Screen>
      );
    }
    return <LoadingSheet />;
  }

  // Not open: when it opens, that it has closed, or that the lesson has no time yet. The moment is what the page is about, so
  // it is never a hint (96 R22) and names its day unless that is today.
  const today = data.opensAt !== null && zonedDayKey(data.opensAt, zone) === zonedDayKey(data.serverNow, zone);
  const time = formatInZone(data.opensAt, today ? 'time' : 'dayMonthTime', locale, zone) ?? '';
  const state =
    data.phase === 'upcoming'
      ? { title: t.upcomingTitle, hint: format(today ? (hints ? t.upcoming : m.board.opens.today) : m.board.opens.later, { time }) }
      : data.phase === 'closed'
        ? { title: t.closedTitle, hint: hints ? t.closed : undefined }
        : { title: t.unscheduledTitle, hint: hints ? t.unscheduled : undefined };
  return (
    <Screen header={<DetailAppBar title={data.title} backTitle={t.back} onBack={onBack} />} testID={`board-${data.phase}`}>
      <EmptyState icon="pen" title={state.title} hint={state.hint} />
    </Screen>
  );
}
