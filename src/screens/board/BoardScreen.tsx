// `board.main` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.8.2): the states of the site's
// `app/board/[lessonId]/page.tsx`. Loading → an empty sheet on the desk with the islands' skeletons; 404 → not found with
// «К занятию»; not open yet / closed / no time → a paper screen with one empty state (and, before the window,
// a read again at `opensAt` by the server's clock — the site's `LessonStartWatcher`); open → the board, which
// stays on screen once opened (its edits live in its engine) even if a later read says the window ended or there is no
// access. Only a lesson that was moved takes it away: the board is not open yet by the new time (95-sync-whiteboard §3.8).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError, useApi, type BoardView } from '@/api';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { formatInZone } from '@/domain/dates';
import { zonedDayKey } from '@/domain/time-zone';
import type { WhiteboardItem, WhiteboardState } from '@/domain/whiteboard';
import { wideSheetView } from '@/domain/whiteboard-sheet';
import { format, useI18n } from '@/i18n';
import { useCurrentUser, useHintsEnabled } from '@/providers';
import { boardDisk } from '@/services/board-outbox';
import { DetailAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, Screen, Skeleton } from '@/ui';

import { BoardIsland, BoardToolButton } from './board-controls';
import { BOARD_ISLAND, boardInsets } from './board-insets';
import { openingSheet, recallBoard } from './board-memory';
import { BoardNotFound } from './board-not-found';
import { BOARD_DESK } from './board-palette';
import { SheetClip, SheetGrid, SheetPaper, SheetShade } from './board-paper';
import { BoardRoom } from './board-room';
import { boardPlace } from './board-kept-outbox';
import { useOwnSheet } from './use-own-sheet';

type OpenView = BoardView & { snapshot: { state: WhiteboardState; items: WhiteboardItem[] } };

function isOpen(view: BoardView | undefined): view is OpenView {
  return view?.phase === 'open' && view.snapshot !== null;
}

/** A read that missed the opening by a little (a clock a second behind) asks again after this. */
const OPEN_RETRY_MS = 5000;
/** So long the board waits for the newer answer that knows his sheet: on a slow line it was an empty sheet for 20 s, with the board in the phone. */
const NEWER_WAIT_MS = 2000;
/** A little after `opensAt`, so the server already counts the board as open. */
const OPEN_SLACK_MS = 500;

export type BoardScreenProps = {
  lessonId: string;
  /** «К занятию»: the route decides (history back, else the lesson's screen of the role). */
  onBack: () => void;
};

const useStyles = makeStyles((t) => ({
  desk: { flex: 1, overflow: 'hidden', backgroundColor: t.dark ? BOARD_DESK.dark : BOARD_DESK.light },
  topRow: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', alignItems: 'center' },
  island: { borderRadius: t.radii.lg, backgroundColor: t.colors.cardBg },
}));

/** `onBack` — the one button that works already: an answer may be long in coming, and there was no way out. */
function LoadingSheet({ onBack }: Pick<BoardScreenProps, 'onBack'>) {
  const t = useI18n().dict.whiteboard;
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const gap = theme.tablet ? theme.space.md : theme.space.xs;
  // As a sheet opens: when the board is there only the lines come.
  const view = wideSheetView({ width, height, insets: boardInsets({ height, safe: insets, phone: !theme.tablet }) });
  return (
    <View style={styles.desk} testID="board-loading">
      <SheetPaper view={view} width={width} height={height} />
      <SheetClip view={view} width={width} height={height}>
        <SheetGrid view={view} width={width} height={height} />
        {/* As on the board: a white sheet that went grey a second later would flash. */}
        <SheetShade />
      </SheetClip>
      <View style={[styles.topRow, { top: insets.top + gap, left: insets.left + gap, right: insets.right + gap }]}>
        <BoardIsland>
          <BoardToolButton icon="back" label={t.back} onPress={onBack} testID="board-loading-back" />
        </BoardIsland>
        <Skeleton width={BOARD_ISLAND * 3} height={BOARD_ISLAND} radius="lg" />
      </View>
      <View style={[styles.bottom, { bottom: insets.bottom + gap, left: insets.left + gap, right: insets.right + gap }]}>
        {/* It may lie over the white sheet, where the see-through tone of the dark theme is not seen. */}
        <View style={styles.island}>
          <Skeleton width={BOARD_ISLAND * 6} height={BOARD_ISLAND} radius="lg" />
        </View>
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
  const userId = useCurrentUser().id;
  const ownSheet = useOwnSheet({ lessonId, userId });
  const [memory] = useState(() => recallBoard(userId, lessonId));

  // Once open, the board stays: a later read only refreshes its title, window and conditions.
  const [opened, setOpened] = useState<{ view: OpenView; receivedAt: number } | null>(null);
  // He has added a sheet since the kept answer: opened with that, the board stood at the teacher's for a second and turned under the eye. The newer answer is on
  // its way; without a connection, when it has failed once, or when it is long in coming, the kept one opens and the sheet is waited for (`BoardFollow`).
  const [waitedLong, setWaitedLong] = useState(false);
  const isSheetMissing = (view: OpenView, own: number | null) =>
    !waitedLong && query.isFetching && query.failureCount === 0 && openingSheet({ role: view.role, userId, memory, framed: null, own, state: view.snapshot.state }).awaited !== null;
  const waits = opened === null && isOpen(data) && (ownSheet === undefined || isSheetMissing(data, ownSheet));
  if (isOpen(data)) {
    if (!waits && (opened === null || opened.view !== data)) setOpened({ view: data, receivedAt });
  } else if (opened !== null && (data?.phase === 'upcoming' || data?.phase === 'unscheduled')) {
    setOpened(null);
  }
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => setWaitedLong(true), NEWER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waits]);
  const noAccess = isApiError(query.error) && query.error.status === 404;
  // What an app that was closed had left unsent for it has nowhere to go any more.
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

  if (waits) return <LoadingSheet onBack={onBack} />;
  if (opened) {
    return (
      <BoardRoom
        lessonId={lessonId}
        view={opened.view}
        receivedAt={opened.receivedAt}
        closedByRead={data?.phase === 'closed' ? 'expired' : noAccess ? 'noAccess' : null}
        ownSheet={ownSheet ?? null}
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
    return <LoadingSheet onBack={onBack} />;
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
