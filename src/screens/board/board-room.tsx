// The open lesson whiteboard (93-sync-whiteboard §3.8.3 – §3.8.10, 95-sync-whiteboard): the white sheet with its 32-unit grid
// under liquid-glass islands — back / undo / redo top-left, people · pages · leader actions · «⋯» top-right,
// banner / follow pill / «К учителю» / selection bar / the question of «Сдать» top-centre, the tool and property islands at the bottom,
// zoom bottom-left on a tablet. The data half is `BoardEngine` (use-board-sync.ts), the touches are
// `BoardPointer`, where a page is shown — `board-places`, what is left of a visit — `board-memory`; this component holds the interface
// state of the site's `LessonWhiteboard`.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BoardView, PhotoUpload, WhiteboardConditionItem } from '@/api';
import { ActionSheet } from '@/components/action-sheet';
import { useAiConsent } from '@/components/ai-consent';
import { buildMathDocument } from '@/components/math';
import { estimateMathHeight } from '@/components/math/math-html';
import { formatInZone } from '@/domain/dates';
import { correctedNow } from '@/domain/server-clock';
import {
  WHITEBOARD_IMAGE_MAX_SIDE,
  WHITEBOARD_OPEN_BEFORE_MS,
  WHITEBOARD_PEN_COLORS,
  canDrawOnWhiteboard,
  canEditWhiteboardItem,
  fitImageSize,
  itemBounds,
  unionBounds,
  zoomAt,
  type Box,
  type ImageData,
  type TextData,
  type WhiteboardCloseReason,
  type WhiteboardItem,
  type WhiteboardItemData,
  type WhiteboardState,
  type WhiteboardView,
} from '@/domain/whiteboard';
import { presenceLabel, recolorItemData, scaleItemData, type ShapeKind } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useNowTick } from '@/services/clock';
import { useFileService } from '@/services/files';
import { callWindow, setBoardBar, type BoardBar } from '@/services/call';
import { useKeepScreenAwake } from '@/services/keep-awake';
import { isOnline, useIsOnline } from '@/services/network';
import { pickFromCamera, pickFromLibrary, type PickResult } from '@/services/photos';
import { makeStyles, useTheme } from '@/theme';
import { Dialog, Text, useStatusAnnouncement } from '@/ui';

import { readBoardAnswer } from '../student/work/board-answer';
import { BoardCanvas } from './board-canvas';
import { BoardCardSheet } from './board-card-sheet';
import { BoardConditionsSheet } from './board-conditions-sheet';
import type { BoardToast } from './board-engine';
import { handInRows, openChoice, openNumbers, ownNumberRows } from './board-hand-in';
import { imageSize, prepareBoardImage } from './board-image';
import {
  BoardBannerPill,
  BoardFollowPill,
  BoardPagesIsland,
  BoardTitleIsland,
  BoardToTeacher,
  BoardToolHint,
  BoardToolIsland,
  BoardZoomIsland,
  toolCount,
  type BoardLeaderActions,
} from './board-islands';
import {
  CONDITION_CARD_WIDTH,
  DUPLICATE_OFFSET,
  EMPTY_PAGE_VIEW,
  boardBanner,
  boardLayout,
  conditionCardText,
  hasWayBack,
  initialFollow,
  onlinePeople,
  pageItemsOf,
  submitWindowOpen,
  toolButtonWidth,
  type BoardBanner,
} from './board-logic';
import { forgetBoard, isSharedTold, markSharedTold, openingPage, recallBoard, rememberBoard } from './board-memory';
import { BoardMenuSheet } from './board-menu-sheet';
import { BoardNumbersSheet } from './board-numbers-sheet';
import { BOARD_SHEET } from './board-palette';
import { useBoardPenPrefs } from './board-pen-prefs';
import { conditionCardWidth, firstView, followedView, freeCardPlace, freeImagePlace, viewAfterResize, wholeView, type Drawn, type SheetPlace } from './board-places';
import { BoardPointer, afterHandIn, toolInForce, type BoardPointerUi, type BoardTool } from './board-pointer';
import { BoardProps, hasBoardProps } from './board-props';
import { BoardSelectionBar } from './board-selection-bar';
import { BoardSubmitBar } from './board-submit-bar';
import { BoardSubmitSheet } from './board-submit-sheet';
import { useBoardAuthors } from './use-board-authors';
import { useBoardGestures } from './use-board-gestures';
import { useBoardHandIn } from './use-board-hand-in';
import { useBoardOutcomes } from './use-board-outcomes';
import { useBoardPresence } from './use-board-presence';
import { useBoardSubmit } from './use-board-submit';
import { useAppActive, useBoardSync } from './use-board-sync';

/** So long the board may look for its server once the internet is back, before it says that there is none. */
const RETURN_MS = 6_000;
/** The site's toast stays 5 s. */
const TOAST_MS = 5000;
/** How long a tool that was pressed says what it is. */
const TOOL_NAME_MS = 3000;
/** The island's padding (4 + 4) and the 2-pt gaps between its buttons, for the phone's width rule. */
const ISLAND_CHROME = 8;
const ISLAND_GAP = 2;
/** The padding of a condition card (12 + 12) and a line of its text, for a guess of its height. */
const CARD_CHROME = 24;
const CARD_LINE = 24;

type OpenView = BoardView & {
  snapshot: { state: WhiteboardState; items: WhiteboardItem[] };
};

type SheetName = 'menu' | 'conditions' | 'photo' | 'clear' | 'numbers';

export type BoardRoomProps = {
  lessonId: string;
  view: OpenView;
  /** When `view` was received (device clock): the server's clock offset for the closing timer. */
  receivedAt: number;
  /** Why a later read says the board is gone (the window ended while the app was away, no access any more). */
  closedByRead: WhiteboardCloseReason | null;
  onBack: () => void;
};

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: BOARD_SHEET },
  topRow: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: t.space.xs,
  },
  topCentre: { position: 'absolute', alignItems: 'center', gap: t.space.xs },
  asks: { maxWidth: '100%', alignItems: 'center', gap: t.space.xs },
  bottom: { position: 'absolute', alignItems: 'center', gap: t.space.xs },
  zoom: { position: 'absolute' },
  // Nothing to press: a line begun under it goes on.
  toolName: { maxWidth: '100%', pointerEvents: 'none' },
  toast: {
    // Of a parent as wide as the line itself a smaller share tore it in two.
    maxWidth: '100%',
    paddingHorizontal: t.space.lg,
    paddingVertical: t.space.xs,
    borderRadius: t.radii.md,
    backgroundColor: t.colors.textStrong,
  },
  toastText: { color: t.colors.pageBg },
}));

export function BoardRoom({ lessonId, view, receivedAt, closedByRead, onBack }: BoardRoomProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.whiteboard;
  const user = useCurrentUser();
  const nav = useAppNavigation();
  const fileService = useFileService();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const layout = boardLayout(window.width, theme.tablet);
  const active = useAppActive();
  const online = useIsOnline();

  const { engine, presence, viewStore, snapshot, members } = useBoardSync({
    lessonId,
    userId: user.id,
    view,
    receivedAt,
  });
  const role = view.role;
  const leader = role === 'leader';
  // How the board was left on this phone: the page, the places, whether the teacher was followed, what can be undone.
  const [memory] = useState(() => recallBoard(user.id, lessonId));
  // He had pressed «Сдать» and gone before the answer came: the board begins where it was framed, with the question — and nobody leads him away from it.
  const queryClient = useQueryClient();
  const [kept] = useState(() => (!leader && submitWindowOpen(view.submitWindow, correctedNow(view.serverNow, receivedAt, Date.now())) ? readBoardAnswer(queryClient, lessonId) : null));
  const { follow, following } = useBoardPresence({ presence, engine, viewStore, role, initial: kept || (!leader && memory?.following === false) ? null : initialFollow(role) });
  const [prefs, setPrefs] = useBoardPenPrefs();

  const [page, setPage] = useState(() => kept?.area.page ?? openingPage({ role, memory, state: view.snapshot.state }));
  const places = useRef<Map<number, SheetPlace>>(new Map(memory?.places));
  const [chosenTool, setToolState] = useState<BoardTool>(kept ? 'submit' : 'pen');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [grid, setGrid] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  // The board opens for everybody at once, half an hour before the lesson: what is drawn «на пробу» is seen by whoever is there.
  const [shared] = useState<string | null>(() => {
    if (isSharedTold(user.id, lessonId)) return null;
    if (!leader) return canDrawOnWhiteboard(role, view.snapshot.state) ? m.board.shared.student : null;
    const isBefore = view.opensAt !== null && Date.parse(view.serverNow) < Date.parse(view.opensAt) + WHITEBOARD_OPEN_BEFORE_MS;
    return isBefore ? m.board.shared.staff : null;
  });
  const [toast, setToast] = useState<string | null>(null);
  // Without a connection nobody sees anything, and beside «Отправим, когда появится связь» it was not true (Мария, round 10): said once there is one.
  const [sharedSaid, setSharedSaid] = useState(shared === null);
  if (!sharedSaid && online) {
    setSharedSaid(true);
    setToast(shared);
  }
  useEffect(() => {
    if (shared !== null && sharedSaid) markSharedTold(user.id, lessonId);
  }, [lessonId, shared, sharedSaid, user.id]);
  // The internet is back, and the board needs a second more: its red «Нет связи с сервером» came just when all was well again.
  const [wasOnline, setWasOnline] = useState(online);
  const [returning, setReturning] = useState(false);
  if (online !== wasOnline) {
    setWasOnline(online);
    setReturning(online);
  } else if (returning && snapshot.connection === 'live') setReturning(false);
  useEffect(() => {
    if (!returning) return;
    const timer = setTimeout(() => setReturning(false), RETURN_MS);
    return () => clearTimeout(timer);
  }, [returning]);
  /** The tool that has just been pressed. */
  const [namedTool, setNamedTool] = useState<{ tool: BoardTool; at: number } | null>(null);
  const hideToolName = useCallback(() => setNamedTool(null), []);
  useEffect(() => {
    if (!namedTool) return;
    const timer = setTimeout(hideToolName, TOOL_NAME_MS);
    return () => clearTimeout(timer);
  }, [hideToolName, namedTool]);
  /** A condition card a student has pressed: its text at a size that is read. */
  const [card, setCard] = useState<WhiteboardItem | null>(null);

  const state = snapshot.state;
  const closed = snapshot.closed;
  const canDraw = !closed && canDrawOnWhiteboard(role, state);
  const pageLimit = Math.max(state.pageCount, view.pageLimit);
  // «Сдать» is there while the lesson takes solutions, by the server's clock; the server checks everything itself.
  const deviceNow = useNowTick(30_000);
  const canSubmit = !closed && submitWindowOpen(view.submitWindow, correctedNow(view.serverNow, receivedAt, deviceNow));
  const tool = toolInForce(chosenTool, { submit: canSubmit, draw: canDraw });
  const followCheck = useBoardOutcomes({ lessonId, onToast: setToast });
  // The number is handed in: the pen is in the hand again — unless he has taken another tool while it was on its way.
  const submit = useBoardSubmit({
    lessonId,
    engine,
    kept,
    onToast: setToast,
    onHandedIn: (submission) => {
      setToolState(afterHandIn);
      followCheck(submission);
    },
  });
  const { area: submitArea, busy: submitBusy, setArea: setSubmitArea, clear: clearSubmit } = submit;
  const sized = useSyncExternalStore(
    viewStore.subscribe,
    () => viewStore.sized,
    () => viewStore.sized,
  );
  const measureVersion = useSyncExternalStore(viewStore.subscribeMeasure, viewStore.getMeasureVersion, viewStore.getMeasureVersion);

  useKeepScreenAwake(active && !closed);

  // A later read of the board says it closed: the same as the closing timer.
  useEffect(() => {
    if (closedByRead) engine.setClosed(closedByRead);
  }, [closedByRead, engine]);

  // Another tool, or the window has closed: the frame goes (a hand-in that is already on its way still answers).
  useEffect(() => {
    if (tool !== 'submit') engine.setSubmitFrame(null);
  }, [engine, tool]);

  /* ───── items of the page and the selection ───── */

  const version = snapshot.version;
  const pageItems = useMemo(() => pageItemsOf(engine.items.values(), page), [engine, page, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // The condition cards of this page, as a snapshot: the engine's own map is mutable, and a render must not read it.
  const handIn = useBoardHandIn({ lessonId, enabled: canSubmit, chosen: tool === 'submit', items: pageItems.texts, area: submitArea, readAt: receivedAt });
  const nothingToSubmit = tool === 'submit' && !submitBusy && (handIn.question.kind === 'nothing' || handIn.question.kind === 'empty');
  // The lesson has said so after the frame was drawn.
  useEffect(() => {
    if (nothingToSubmit && submitArea) clearSubmit();
  }, [clearSubmit, nothingToSubmit, submitArea]);

  // He is asked about the AI when he hands something in for the first time, before the sheet of the numbers: two sheets never meet. Without the internet
  // nothing can be answered, and the press is answered as ever.
  const consent = useAiConsent(handIn.aiMode ?? view.aiMode);
  const aiChecks = consent.mode === 'on';
  const withConsent = async (go: (aiChecks: boolean) => void) => {
    if (consent.mode !== 'ask' || !isOnline()) return go(consent.mode !== 'off');
    const answer = await consent.ask();
    // Closed without an answer: nothing is sent, the frame stays.
    if (answer !== 'dismissed') go(answer === 'on');
  };

  const ownNumbers = leader ? [] : ownNumberRows(handIn.numbers);

  /** An item's real box: texts are measured on screen, the rest comes from the data. */
  const boundsOf = useCallback(
    (item: WhiteboardItem): Box => {
      if (item.kind === 'TEXT') {
        const size = viewStore.textSize(item.id);
        const text = item.data as TextData;
        if (size)
          return {
            minX: text.x,
            minY: text.y,
            maxX: text.x + size.w,
            maxY: text.y + size.h,
          };
      }
      return itemBounds(item);
    },
    [viewStore],
  );

  // What is selected and still on this page (erased, undone or moved items drop out by themselves).
  const selected = useMemo(
    () => selectedIds.map((id) => engine.items.get(id)).filter((item): item is WhiteboardItem => item !== undefined && item.page === page),
    [engine, page, selectedIds, version], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const selectionBox = useMemo(
    () => (selected.length > 0 ? unionBounds(selected.map(boundsOf)) : null),
    [boundsOf, selected, measureVersion], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const editable = selected.filter((item) => !closed && canEditWhiteboardItem(role, user.id, item, state));
  // Whose it is, when all of it is of one person and that is not the viewer himself.
  const selectedAuthor = leader && selected.length > 0 && selected.every((item) => item.authorId === selected[0].authorId) && selected[0].authorId !== user.id ? selected[0].authorId : null;
  const authorName = useBoardAuthors({ lessonId, leader, members, wanted: selectedAuthor !== null });

  /* ───── the window: what of it is between the islands ───── */

  const gap = theme.tablet ? theme.space.md : theme.space.xs;
  const topIslandHeight = theme.sizes.control.md + theme.space.xs;
  // On a phone «К учителю» has a row of its own under the islands: it comes when the pupil goes his own way, and lay on the first statement.
  const roomTop = insets.top + 2 * gap + topIslandHeight + (layout.phone && !leader ? theme.sizes.control.md + gap : 0);
  /** The tools and the colours over them. */
  const roomBottom = insets.bottom + 3 * gap + 2 * topIslandHeight;

  /* ───── the latest interface state, for the touches and the callbacks of the stores ───── */

  const ui: BoardPointerUi = {
    tool,
    shapeKind,
    penColor: prefs.penColor,
    penWidth: prefs.penWidth,
    highlighterColor: prefs.highlighterColor,
    highlighterWidth: prefs.highlighterWidth,
    page,
    selectedIds: selected.map((item) => item.id),
    selectionBox,
    submitBusy: submitBusy || nothingToSubmit,
  };
  const now = {
    page,
    pageCount: state.pageCount,
    active,
    phone: layout.phone,
    roomTop,
    roomBottom,
    // «Показать всё» sends a pupil his own way, and then «К учителю» stands under the islands of a tablet, too.
    allTop: roomTop + (!layout.phone && !leader ? theme.sizes.control.md + gap : 0),
  };
  const latest = useRef(now);
  useLayoutEffect(() => {
    latest.current = now;
    viewStore.setInsets({ top: roomTop, bottom: roomBottom });
  });

  const sheetWindow = useCallback(() => {
    const { width, height } = viewStore.size;
    const { roomTop, roomBottom, phone } = latest.current;
    return { width, height, readable: phone, room: { minX: 0, maxX: width, minY: roomTop, maxY: Math.max(roomTop + 1, height - roomBottom) } };
  }, [viewStore]);
  /** Everything on a page, thing by thing; the statement of a problem apart from the rest. `box` — a text as it is drawn, not as guessed. */
  const drawnOn = useCallback(
    (at: number, box: (item: WhiteboardItem) => Box = itemBounds): Drawn[] =>
      [...engine.items.values()].flatMap((item) => (item.page === at ? [{ box: box(item), card: item.kind === 'TEXT' && Boolean((item.data as TextData).card) }] : [])),
    [engine],
  );
  const writtenOn = useCallback((at: number) => unionBounds(drawnOn(at).map(({ box }) => box)), [drawnOn]);

  /** The own view changed: those who follow this viewer are told (only while the app is in front). */
  const viewChanged = useCallback(() => {
    if (!latest.current.active) return;
    presence.sendView(latest.current.page, viewStore.visibleWorld());
  }, [presence, viewStore]);

  const changePage = useCallback(
    (next: number) => {
      setPage(next);
      setSelectedIds([]);
      clearSubmit();
    },
    [clearSubmit],
  );

  const setTool = useCallback(
    (next: BoardTool) => {
      setToolState(next);
      if (next !== 'select') setSelectedIds([]);
      if (next !== 'submit') clearSubmit();
    },
    [clearSubmit],
  );

  const [pointer] = useState(() => new BoardPointer(engine, presence, viewStore, ui));
  useLayoutEffect(() => {
    pointer.setUi(ui);
  });
  useEffect(() => {
    pointer.setHost({
      setSelectedIds: (ids) => setSelectedIds(ids),
      stopFollowing: () => follow.stop(),
      viewChanged,
      boundsOf,
      setSubmitArea,
      erasedNothing: () => setToast(m.board.others.erase),
      tappedForeign: (item) => {
        if (leader) return;
        if (item.kind === 'TEXT' && (item.data as TextData).card) {
          setCard(item);
          return;
        }
        // While drawing is off the banner says why nothing is taken; what is his own is not «foreign» either.
        if (!engine.canDraw() || item.authorId === user.id) return;
        const name = item.authorId && authorName(item.authorId);
        setToast(name ? format(m.board.others.author, { name: presenceLabel(name) }) : m.board.others.foreign);
      },
    });
    return () => pointer.setHost(null);
  }, [authorName, boundsOf, engine, follow, leader, m, pointer, setSubmitArea, user.id, viewChanged]);
  const gesture = useBoardGestures(pointer, hideToolName);

  /* ───── view: fit, zoom ───── */

  /** A pupil on a phone reads what is shown to him by itself; a teacher looks at all of it. */
  const ownWindow = useCallback(() => {
    const window = sheetWindow();
    return { ...window, readable: window.readable && !leader };
  }, [leader, sheetWindow]);
  /** The place somebody has left, in the window there is now. */
  const viewOfPlace = useCallback(
    (place: SheetPlace) => {
      const window = ownWindow();
      const room = place.whole ? { ...window.room, minY: Math.min(window.room.maxY - 1, latest.current.allTop) } : window.room;
      return viewAfterResize({ seen: place, drawn: drawnOn(latest.current.page, boundsOf), window: { ...window, room } });
    },
    [boundsOf, drawnOn, ownWindow],
  );

  // A new page (and the first layout of the sheet): the place whoever is followed sees, else where one was on it, else everything on it.
  const showPage = useCallback(
    (at: number) => {
      const place = places.current.get(at);
      const followed = follow.viewOn(at);
      if (!followed && place) viewStore.openAt(place, viewOfPlace(place));
      else viewStore.setView(followed ?? firstView({ drawn: drawnOn(at), window: ownWindow() }) ?? { ...EMPTY_PAGE_VIEW });
      viewChanged();
    },
    [drawnOn, follow, ownWindow, viewChanged, viewOfPlace, viewStore],
  );
  useLayoutEffect(() => {
    if (!sized) return;
    const kept = places.current;
    showPage(page);
    return () => {
      kept.set(page, viewStore.place);
    };
  }, [page, showPage, sized, viewStore]);

  // The tablet is turned, or shares its screen: what was seen is seen after it, and of whom one follows — what he sees.
  useLayoutEffect(() => {
    viewStore.setResizeHandler((seen) => {
      if (pointer.busy) return null;
      // Told once the store has the new view.
      setTimeout(viewChanged, 0);
      return follow.viewOn(latest.current.page) ?? viewOfPlace(seen);
    });
    return () => viewStore.setResizeHandler(null);
  }, [follow, pointer, viewChanged, viewOfPlace, viewStore]);

  const fitToContent = () => {
    const { room } = sheetWindow();
    const all = wholeView(drawnOn(page, boundsOf), { ...room, minY: Math.min(room.maxY - 1, latest.current.allTop) });
    viewStore.setView(all ?? { ...EMPTY_PAGE_VIEW }, false, true);
    viewChanged();
  };

  // The way back to this place: everything it takes is there until the board closes.
  useEffect(() => {
    if (memory) engine.restoreAdditions(memory.added);
  }, [engine, memory]);
  const leave = useRef(() => undefined as void);
  useLayoutEffect(() => {
    leave.current = () => {
      if (closed) forgetBoard(user.id, lessonId);
      else rememberBoard(user.id, lessonId, { page, places: new Map(places.current), following: following !== null, added: engine.additions });
    };
  });
  useEffect(() => () => leave.current(), []);

  // The viewer's own zoom stops following (93 §3.8.6; the site calls `stopFollowing()` before every zoom
  // button and «Показать всё»), or the next view of the followed member would snap it back.
  const zoomBy = (factor: number) => {
    follow.stop();
    const { width, height } = viewStore.size;
    const current = viewStore.view;
    viewStore.setView(zoomAt(current, width / 2, height / 2, current.scale * factor));
    viewChanged();
  };

  const fitByViewer = () => {
    follow.stop();
    fitToContent();
  };

  // The app is in front again: tell the own view (it was not followed while away).
  useEffect(() => {
    if (active) viewChanged();
  }, [active, viewChanged]);

  /* ───── the stores' callbacks: state, toasts, follow ───── */

  useEffect(() => {
    follow.setHost({
      page: () => latest.current.page,
      pageCount: () => latest.current.pageCount,
      setPage: changePage,
      viewChanged,
      viewOf: (seen, focus, opening) => followedView({ seen, focus, window: sheetWindow(), drawn: drawnOn(latest.current.page), now: opening ? null : viewStore.view }),
    });
    return () => follow.setHost(null);
  }, [changePage, drawnOn, follow, sheetWindow, viewChanged, viewStore]);

  useEffect(() => {
    engine.onState((next, previous) => {
      // Students go after the leader through the pages — [MOBILE] those who follow: one may be writing on a page of his own.
      if (follow.getSnapshot() === 'leaders' && next.teacherPage !== previous.teacherPage) changePage(Math.min(next.teacherPage, next.pageCount - 1));
    });
    return () => engine.onState(null);
  }, [changePage, engine, follow]);

  const toTeacher = () => {
    if (!follow.toLeaders()) changePage(Math.min(state.teacherPage, state.pageCount - 1));
  };

  const toastText = useCallback(
    (value: BoardToast): string => {
      switch (value.kind) {
        case 'saveFailed':
          return value.error ? format(t.errors.saveFailed, { error: value.error }) : t.errors.generic;
        case 'imageFailed':
          return value.error ? format(t.errors.imageFailed, { error: value.error }) : t.errors.generic;
        case 'imageUnreadable':
          return t.errors.imageUnreadable;
        default:
          return t.errors.generic;
      }
    },
    [t],
  );

  useEffect(() => {
    engine.onToast((value) => setToast(toastText(value)));
    return () => engine.onToast(null);
  }, [engine, toastText]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // The live strokes whose stored line arrived go after the render that drew the line (no blink).
  useLayoutEffect(() => {
    engine.dropArrivedLive();
  }, [engine, version]);

  /* ───── Android back: a sheet closes itself (its modal); otherwise back to the lesson ───── */

  const backRef = useRef(onBack);
  useLayoutEffect(() => {
    backRef.current = onBack;
  });
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  /* ───── pages and the leader's state ───── */

  const goToPage = (next: number) => {
    if (next < 0 || next >= state.pageCount) return;
    // His own arrows are his own way: the next view of whoever is followed would bring him back.
    follow.stop();
    changePage(next);
    if (leader && writtenOn(next) === null) penOnCleanPaper();
    if (leader && !closed) engine.sendState({ teacherPage: next });
  };

  /** There is nothing to rub out and nothing to select on an empty page: a teacher drew there with the eraser and saw no line. */
  const penOnCleanPaper = () => {
    if (chosenTool === 'eraser' || chosenTool === 'select') setTool('pen');
  };

  const addPage = () => {
    if (state.pageCount >= pageLimit || closed) return;
    const next = state.pageCount;
    engine.sendState({ pageCount: next + 1, teacherPage: next });
    changePage(next);
    penOnCleanPaper();
  };

  const clearPage = () => {
    setSheet(null);
    const ids = [...engine.items.values()].filter((item) => item.page === page).map((item) => item.id);
    // Clearing is erasing every item of the page: «Отменить» brings them back in one step.
    engine.remove(ids);
  };

  const leaderActions: BoardLeaderActions | null = leader
    ? {
        canAdd: state.pageCount < pageLimit,
        pageLimit,
        onAdd: addPage,
        locked: state.studentsLocked,
        onLock: () => engine.sendState({ studentsLocked: !state.studentsLocked }),
        onClear: () => setSheet('clear'),
        disabled: closed,
      }
    : null;

  /* ───── selection actions ───── */

  const recolor = (color: string) => {
    engine.applyChanges(
      editable
        .map((item) => ({
          id: item.id,
          before: item.data,
          after: recolorItemData(item, color),
        }))
        .filter(
          (
            change,
          ): change is {
            id: string;
            before: WhiteboardItemData;
            after: WhiteboardItemData;
          } => change.after !== null,
        ),
    );
  };

  /** Bigger and smaller by buttons (the corner is small under a finger); the top-left corner stays. */
  const resize = (factor: number) => {
    if (!selectionBox) return;
    engine.applyChanges(
      editable.map((item) => ({
        id: item.id,
        before: item.data,
        after: scaleItemData(item, selectionBox.minX, selectionBox.minY, factor),
      })),
    );
  };

  const duplicate = () => {
    void engine.cloneItems(selected, DUPLICATE_OFFSET, page).then((ids) => {
      if (ids.length === 0) return;
      setTool('select');
      setSelectedIds(ids);
    });
  };

  const deleteSelected = () => {
    const ids = editable.map((item) => item.id);
    if (ids.length === 0) return;
    engine.remove(ids);
    setSelectedIds([]);
  };

  /** A condition card — the only text of the board (owner 18.12.2026). */
  const addCard = (data: TextData) => {
    const item = engine.create('TEXT', page, data);
    setTool('select');
    setSelectedIds([item.id]);
  };

  /* ───── pictures ───── */

  /** The boxes of everything on this page. */
  const taken = () => drawnOn(page, boundsOf).map(({ box }) => box);
  /** Something has been put out of sight: the sheet goes there. */
  const goTo = (view: WhiteboardView | null) => {
    if (!view) return;
    follow.stop();
    viewStore.setView(view);
    viewChanged();
  };

  /** A prepared picture goes on the board at once, in the middle of the view or on clean paper beside what is drawn there, and uploads. */
  const placeImage = (file: PhotoUpload, width: number, height: number) => {
    if (!engine.canDraw()) return;
    const window = sheetWindow();
    const scale = viewStore.view.scale;
    const size = fitImageSize(width, height, (window.width * 0.6) / scale, (window.height * 0.7) / scale);
    const place = freeImagePlace({ view: viewStore.view, window, room: window.room, taken: taken(), size, over: callWindow() });
    goTo(place.view);
    const data: ImageData = { x: place.x, y: place.y, w: size.w, h: size.h };
    const id = engine.uploadImage(file, data, page);
    engine.pushUndo({ kind: 'add', ids: [id] });
  };

  const handlePick = async (result: PickResult<PhotoUpload>) => {
    const photos = m.common.photos;
    switch (result.status) {
      case 'picked': {
        const file = result.files[0];
        if (!file) return;
        try {
          const natural = await imageSize(file.uri);
          placeImage(file, natural.width, natural.height);
        } catch {
          setToast(t.errors.imageUnreadable);
        }
        return;
      }
      case 'cancelled':
        return;
      case 'denied': {
        const camera = result.permission === 'camera';
        setToast(result.canAskAgain ? (camera ? photos.cameraPermissionBody : photos.galleryPermissionBody) : photos.permissionDenied);
        return;
      }
      case 'unavailable':
        setToast(photos.cameraUnavailable);
        return;
      case 'invalid':
        setToast(result.message);
        return;
      default:
        setToast(t.errors.imageUnreadable);
    }
  };

  /** The action sheet runs this once it has left the screen (a picker never meets a leaving modal). */
  const pickPhoto = async (source: 'camera' | 'library') => {
    if (!engine.canDraw()) return;
    // The board's own preparation (94 R20): ≤ 1600 px, JPEG 0.85, drawn over white.
    const options = {
      locale,
      maxSide: WHITEBOARD_IMAGE_MAX_SIDE,
      jpegQuality: 0.85,
      flattenOnWhite: true,
    };
    try {
      await handlePick(source === 'camera' ? await pickFromCamera(options) : await pickFromLibrary(options));
    } catch {
      setToast(t.errors.imageUnreadable);
    }
  };

  /* ───── «Условие на доску» ───── */

  const putConditionText = (item: WhiteboardConditionItem) => {
    setSheet(null);
    const text = conditionCardText(format(dict.common.numberSign, { n: item.number }), item.conditionLatex);
    const { width, room } = sheetWindow();
    // [MOBILE] As wide as the window shows and on clean paper: in the middle of the view it was cut at both ends and lay on what was drawn.
    const w = conditionCardWidth(viewStore.view, width, CONDITION_CARD_WIDTH);
    const h = CARD_CHROME + estimateMathHeight(buildMathDocument(text).blocks, w - CARD_CHROME, CARD_LINE);
    const place = freeCardPlace({
      view: viewStore.view,
      // It comes selected: the bar of the selection stands under the islands.
      room: { ...room, minY: Math.min(room.maxY, room.minY + (layout.phone ? 2 : 1) * topIslandHeight) },
      taken: taken(),
      card: { w, h },
      over: callWindow(),
    });
    goTo(place.view);
    addCard({ x: place.x, y: place.y, text, color: WHITEBOARD_PEN_COLORS[0], size: 16, card: true, w });
  };

  const putConditionImage = (item: WhiteboardConditionItem) => {
    setSheet(null);
    const file = item.homeworkFile;
    if (!file) return;
    void (async () => {
      try {
        const local = await fileService.download(file);
        const prepared = await prepareBoardImage(local);
        placeImage(prepared.file, prepared.width, prepared.height);
      } catch {
        setToast(t.errors.imageUnreadable);
      }
    })();
  };

  const openConditionPdf = (item: WhiteboardConditionItem, title: string) => {
    setSheet(null);
    const file = item.homeworkFile;
    if (!file) return;
    nav.openFiles(
      [
        {
          id: file.id,
          originalName: file.originalName,
          mimeType: file.mimeType,
          size: file.size,
        },
      ],
      { title },
    );
  };

  /* ───── layout ───── */

  const people = onlinePeople(members, user.id);
  const followed = following && following !== 'leaders' ? (people.find((person) => person.userId === following) ?? null) : null;
  const banner = boardBanner({
    closeReason: snapshot.closeReason,
    snapshotFailing: snapshot.snapshotFailing,
    role,
    state,
    connection: snapshot.connection,
    online: online && !returning,
    waiting: snapshot.waiting,
  });
  const bannerText = (shown: BoardBanner) => (shown.kind === 'closed' ? t.banners.closed[shown.reason] : shown.kind === 'queued' ? m.board.queued : t.banners[shown.kind]);
  const closesAt = { time: formatInZone(view.closesAt, 'time', locale, zone) ?? '' };
  const until = view.closesAt ? { short: format(m.board.openUntilShort, closesAt), full: format(m.board.openUntil, closesAt) } : null;

  const edges = { left: insets.left + gap, right: insets.right + gap };
  const available = window.width - edges.left - edges.right;
  const tools = toolCount(leader, canSubmit);
  const toolWidth = layout.phone ? toolButtonWidth(available, tools, ISLAND_CHROME + ISLAND_GAP * (tools - 1)) : theme.sizes.control.md;
  const wrapWidth = layout.phone ? available : undefined;
  // The scale stands in the row of the tools while there is air between them (an iPad held upright), else one row higher.
  const [toolsWidth, setToolsWidth] = useState(0);
  const [zoomWidth, setZoomWidth] = useState(0);
  const zoomBesideTools = zoomWidth + theme.space.xs <= (available - toolsWidth) / 2;
  const showProps = canDraw && hasBoardProps(tool);
  const toolNames = { pen: t.tools.pen, highlighter: t.tools.highlighter, eraser: t.tools.eraser, shape: t.tools.shapes };
  const showSelection = tool === 'select' && selected.length > 0;
  const showSubmit = tool === 'submit' && submitArea !== null && submitArea.page === page;
  // Without the stream nobody can be followed: the button did nothing and lay on the statement.
  const showWayBack = !closed && online && snapshot.connection !== 'offline' && !showSelection && !showSubmit && hasWayBack({ role, following, members });

  // The window of a call goes under what stands at the top in the middle: its strip lay on «Отмена» and on «Сдано: № 120» (Полина, round 10).
  const [barAt, setBarAt] = useState<BoardBar | null>(null);
  const centreTop = insets.top + gap + topIslandHeight + gap;
  const asksOnTop = showSelection || showSubmit || toast !== null;
  useEffect(() => {
    setBoardBar(asksOnTop ? barAt : null);
  }, [asksOnTop, barAt]);
  useEffect(() => () => setBoardBar(null), []);

  // «Сдать» has a line of its own for as long as it is chosen.
  const toolName = namedTool && namedTool.tool === tool && tool !== 'submit' ? { ...toolNames, ...m.board.toolHints }[tool] : null;
  // At the top, where the question of «Сдать» has just stood: at the bottom the window of a call lies on it — the folded one of a phone, and the open one
  // of an upright iPad (Полина, round 10).
  useStatusAnnouncement(toast);
  const toastView = toast ? (
    <View style={styles.toast} accessibilityRole="alert" testID="board-toast">
      <Text variant="captionStrong" style={styles.toastText}>
        {toast}
      </Text>
    </View>
  ) : null;

  return (
    <View style={styles.root} testID="board-screen">
      <BoardCanvas
        engine={engine}
        presence={presence}
        viewStore={viewStore}
        lessonId={lessonId}
        page={page}
        items={pageItems}
        grid={grid}
        selection={showSelection && selectionBox ? { box: selectionBox, handle: editable.length > 0 } : null}
        gesture={gesture}
        onMeasureText={viewStore.measureText}
        boundsOf={boundsOf}
        accessibilityLabel={m.board.a11y.canvas}
      />

      <View pointerEvents="box-none" style={[styles.topRow, { top: insets.top + gap, ...edges }]}>
        <BoardTitleIsland
          layout={layout}
          title={view.title}
          connection={snapshot.connection}
          closed={closed}
          until={until}
          onBack={onBack}
          canUndo={canDraw && snapshot.undo > 0}
          canRedo={canDraw && snapshot.redo > 0}
          onUndo={() => engine.undo()}
          onRedo={() => engine.redo()}
        />
        <BoardPagesIsland
          layout={layout}
          people={people}
          following={following}
          onFollow={(userId) => follow.toggleMember(userId)}
          student={!leader}
          onToggleLeaders={() => follow.toggleLeaders()}
          page={page}
          pageCount={state.pageCount}
          onPrev={() => goToPage(page - 1)}
          onNext={() => goToPage(page + 1)}
          leader={leaderActions}
          onMenu={() => setSheet('menu')}
        />
      </View>

      <View pointerEvents="box-none" style={[styles.topCentre, { top: centreTop, ...edges }]}>
        {banner ? <BoardBannerPill calm={banner.kind === 'locked' || banner.kind === 'queued'} text={bannerText(banner)} /> : null}
        {followed ? <BoardFollowPill name={followed.name} userId={followed.userId} student={!leader} onStop={() => follow.follow(null)} /> : null}
        {showWayBack ? <BoardToTeacher onPress={toTeacher} /> : null}
        {asksOnTop ? (
          <View
            pointerEvents="box-none"
            onLayout={({ nativeEvent: { layout: at } }) => setBarAt({ left: Math.floor(edges.left + at.x), right: Math.ceil(edges.left + at.x + at.width), bottom: Math.ceil(centreTop + at.y + at.height) })}
            style={styles.asks}
          >
            {showSelection ? (
              <BoardSelectionBar
                count={selected.length}
                author={selectedAuthor ? authorName(selectedAuthor) : null}
                recolor={editable.some((item) => item.kind !== 'IMAGE')}
                onRecolor={recolor}
                editable={editable.length > 0}
                canDuplicate={canDraw}
                onSmaller={() => resize(0.8)}
                onBigger={() => resize(1.25)}
                onDuplicate={duplicate}
                onDelete={deleteSelected}
                maxWidth={wrapWidth}
              />
            ) : null}
            {showSubmit ? (
              <BoardSubmitBar
                question={handIn.question}
                condition={handIn.condition}
                busy={submitBusy}
                finding={submit.finding && aiChecks}
                onSend={() =>
                  void withConsent((checks) => {
                    const choice = openChoice(handIn.question, handIn.numbers, checks);
                    if (choice) submit.ask(choice);
                    else submit.send(handIn.question.kind === 'number' ? handIn.question.itemId : undefined);
                  })
                }
                onChoose={() => void withConsent(() => submit.ask(openNumbers(handIn.numbers)))}
                onCancel={clearSubmit}
                stacked={layout.phone}
                width={available}
              />
            ) : null}
            {toastView}
          </View>
        ) : null}
      </View>

      {!layout.phone ? (
        <View
          pointerEvents="box-none"
          onLayout={(event) => setZoomWidth(event.nativeEvent.layout.width)}
          style={[styles.zoom, { left: edges.left, bottom: insets.bottom + gap + (zoomBesideTools ? 0 : topIslandHeight + gap) }]}
        >
          <BoardZoomIsland
            store={viewStore}
            onZoomOut={() => zoomBy(0.8)}
            onZoomIn={() => zoomBy(1.25)}
            onFit={fitByViewer}
            grid={grid}
            onGrid={layout.compact ? undefined : () => setGrid((value) => !value)}
          />
        </View>
      ) : null}

      <View pointerEvents="box-none" style={[styles.bottom, { bottom: insets.bottom + gap, ...edges }]}>
        {toolName ? (
          <View style={styles.toolName} testID="board-tool-named">
            <BoardToolHint named text={toolName} maxWidth={wrapWidth} />
          </View>
        ) : null}
        {showProps ? (
          <BoardProps tool={tool} shapeKind={shapeKind} onShapeKind={setShapeKind} prefs={prefs} onPrefs={setPrefs} maxWidth={wrapWidth} />
        ) : null}
        {tool === 'submit' && !submitArea ? (
          <BoardToolHint
            text={handIn.question.kind === 'empty' ? m.studentWork.lesson.noItems : nothingToSubmit ? dict.apiStudent.lessonSubmissions.boardNothingToSubmit : t.submit.frameHint}
            maxWidth={wrapWidth}
          />
        ) : null}
        <View onLayout={(event) => setToolsWidth(event.nativeEvent.layout.width)}>
          <BoardToolIsland
            tool={tool}
            shapeKind={shapeKind}
            onTool={(next) => {
              setTool(next);
              setNamedTool({ tool: next, at: Date.now() });
            }}
            canDraw={canDraw}
            leader={leader}
            submit={canSubmit}
            onImage={() => setSheet('photo')}
            onCondition={() => setSheet('conditions')}
            dividers={!layout.phone}
            width={toolWidth}
          />
        </View>
      </View>

      <BoardMenuSheet
        visible={sheet === 'menu'}
        onClose={() => setSheet(null)}
        layout={layout}
        title={view.title}
        connection={snapshot.connection}
        closed={closed}
        until={until}
        people={people}
        following={following}
        onFollow={(userId) => follow.toggleMember(userId)}
        student={!leader}
        onToggleLeaders={() => follow.toggleLeaders()}
        leader={leaderActions}
        store={viewStore}
        onZoomOut={() => zoomBy(0.8)}
        onZoomIn={() => zoomBy(1.25)}
        onFit={fitByViewer}
        grid={grid}
        onGrid={() => setGrid((value) => !value)}
        onNumbers={ownNumbers.length > 0 ? () => setSheet('numbers') : null}
      />
      <BoardNumbersSheet visible={sheet === 'numbers'} rows={ownNumbers} onClose={() => setSheet(null)} />

      {leader ? (
        <BoardConditionsSheet
          visible={sheet === 'conditions'}
          conditions={view.conditions ?? []}
          onClose={() => setSheet(null)}
          onPutText={putConditionText}
          onPutImage={putConditionImage}
          onOpenPdf={openConditionPdf}
        />
      ) : null}

      <BoardSubmitSheet
        rows={submit.choice && handInRows({ choice: submit.choice, numbers: handIn.numbers, framed: handIn.framed })}
        tried={aiChecks}
        busy={submitBusy}
        onPick={submit.send}
        onClose={submit.closeChoice}
      />
      {consent.sheet}
      <BoardCardSheet item={card} onClose={() => setCard(null)} />

      <ActionSheet
        visible={sheet === 'photo'}
        title={t.tools.image}
        place="bottom"
        actions={[
          {
            key: 'camera',
            label: m.common.photos.takePhoto,
            icon: 'camera',
            onPress: () => void pickPhoto('camera'),
          },
          {
            key: 'library',
            label: m.common.photos.chooseFromGallery,
            icon: 'image',
            onPress: () => void pickPhoto('library'),
          },
        ]}
        onClose={() => setSheet(null)}
      />

      <Dialog
        visible={sheet === 'clear'}
        title={format(t.actions.clearTitle, { n: page + 1 })}
        description={t.actions.clearDescription}
        confirmLabel={t.actions.clearConfirm}
        cancelLabel={dict.topics.widgets.confirm.cancel}
        tone="danger"
        onConfirm={clearPage}
        onCancel={() => setSheet(null)}
      />
    </View>
  );
}
