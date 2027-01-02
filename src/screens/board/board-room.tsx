// The open lesson whiteboard (101-sync-contract §3 – §6, 93-sync-whiteboard §3.8.3 – §3.8.10): one A4 sheet on a desk
// under liquid-glass islands — back / undo / redo top-left, people · sheets · leader actions · «⋯» top-right,
// banner / follow pill / selection bar / the question of «Сдать» top-centre, the tool and property islands at the bottom,
// zoom bottom-left on a tablet. The data half is `BoardEngine` (use-board-sync.ts), the touches are
// `BoardPointer`, which sheet is open and who leads to it — `BoardFollow`, what the islands know of the sheets — `use-board-sheets`, what is left
// of a visit — `board-memory`; this component holds the interface state of the site's `LessonWhiteboard`.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, Platform, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BoardView, PhotoUpload, WhiteboardConditionItem } from '@/api';
import { ActionSheet } from '@/components/action-sheet';
import { useAiConsent } from '@/components/ai-consent';
import { estimateBoardCardHeight } from '@/components/math';
import { formatInZone } from '@/domain/dates';
import { correctedNow } from '@/domain/server-clock';
import {
  WHITEBOARD_IMAGE_MAX_SIDE,
  WHITEBOARD_OPEN_BEFORE_MS,
  WHITEBOARD_PEN_COLORS,
  canDrawOnSheet,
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
import { BOARD_CARD, BOARD_CARD_BASE_SIZE, boardCardLayout } from '@/domain/whiteboard-card';
import { presenceLabel, recolorItemData, scaleItemData, type ShapeKind } from '@/domain/whiteboard-select';
import { SHEET_BOX, SHEET_CELL, clampSheetView, copyShift, isWholeSheet, maxSheetScale, sheetTopLine, wholeSheetView, wideSheetView } from '@/domain/whiteboard-sheet';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useNowTick } from '@/services/clock';
import { useFileService } from '@/services/files';
import { boardOwnSheet } from '@/services/board-outbox';
import { callWindow, setBoardBar, setBoardNotes, type BoardBar } from '@/services/call';
import { useKeepScreenAwake } from '@/services/keep-awake';
import { isOnline, useIsOnline } from '@/services/network';
import { pickFromCamera, pickFromLibrary, type PickResult } from '@/services/photos';
import { makeStyles, useTheme } from '@/theme';
import { Dialog, Text, effectiveFontScale, useStatusAnnouncement } from '@/ui';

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
  BoardToolHint,
  BoardToolIsland,
  BoardZoomIsland,
  toolCount,
  type BoardLeaderActions,
} from './board-islands';
import { BOARD_ISLAND, boardInsets } from './board-insets';
import {
  DUPLICATE_OFFSET,
  ISLAND_GAP,
  ISLAND_PAD,
  boardBanner,
  boardLayout,
  boardNotes,
  boardTitleButton,
  conditionCardText,
  middleWidth,
  onlinePeople,
  pageItemsOf,
  phoneSheetButton,
  submitWindowOpen,
  toolButtonWidth,
  type BoardBanner,
} from './board-logic';
import { forgetBoard, isSharedTold, keepPhoto, markSharedTold, openingSheet, recallBoard, rememberBoard, type HeldPhoto } from './board-memory';
import { BoardMenuSheet } from './board-menu-sheet';
import { BoardNotes } from './board-notes';
import { BoardNumbersSheet } from './board-numbers-sheet';
import { BOARD_DESK } from './board-palette';
import { useBoardPenPrefs } from './board-pen-prefs';
import { bringInSight, callBox, fitsAcross, newestInSight, partInSight, placeCard, placeImageOnSheet, pullOut, replaceCard } from './board-places';
import { BoardPointer, afterHandIn, toolInForce, type BoardPointerUi, type BoardTool } from './board-pointer';
import { BoardProps, hasBoardProps } from './board-props';
import { BoardSelectionBar } from './board-selection-bar';
import { BoardSheetsSheet } from './board-sheets-sheet';
import { BoardSubmitBar } from './board-submit-bar';
import { BoardSubmitSheet } from './board-submit-sheet';
import { useBoardAuthors } from './use-board-authors';
import { useBoardGestures } from './use-board-gestures';
import { useBoardHandIn } from './use-board-hand-in';
import { useBoardOutcomes } from './use-board-outcomes';
import { useBoardPresence } from './use-board-presence';
import { sheetLabel, useBoardSheets } from './use-board-sheets';
import { useBoardSubmit } from './use-board-submit';
import { useAppActive, useBoardSync } from './use-board-sync';
import type { BoardWindow, SheetPlace } from './board-view';

/** So long the board may look for its server once the internet is back, before it says that there is none. */
const RETURN_MS = 6_000;
/** The site's toast stays 5 s. */
const TOAST_MS = 5000;
/** How long a tool that was pressed says what it is. */
const TOOL_NAME_MS = 3000;
/** Of what is seen of the sheet, how much a new picture takes at most. */
const PICTURE_SHARE = 0.7;
/** At its first line, the sheet stands right under whatever lies over its top (`clampSheetView` keeps it there); scrolled on, it stays. */
const fromFirstLine = (view: WhiteboardView, size: BoardWindow): WhiteboardView => (view.y > size.insets.top - 1 ? clampSheetView({ ...view, y: Infinity }, size) : view);
/** A card before it is laid out. */
const cardSize = (card: TextData) => ({ w: boardCardLayout(card).width, h: estimateBoardCardHeight(card) });

type OpenView = BoardView & {
  snapshot: { state: WhiteboardState; items: WhiteboardItem[] };
};

/** A card that has just been put: where it may have to stand once it has been measured. */
type FreshCard = { id: string; topLine: number };

type WindowName = 'menu' | 'sheets' | 'conditions' | 'photo' | 'clear' | 'numbers';

export type BoardRoomProps = {
  lessonId: string;
  view: OpenView;
  /** When `view` was received (device clock): the server's clock offset for the closing timer. */
  receivedAt: number;
  /** Why a later read says the board is gone (the window ended while the app was away, no access any more). */
  closedByRead: WhiteboardCloseReason | null;
  /** The sheet he was at last time, kept on the device; null — none. */
  ownSheet: number | null;
  onBack: () => void;
};

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.dark ? BOARD_DESK.dark : BOARD_DESK.light },
  // The clock stands on the desk also when the sheet is zoomed in: the light digits of the dark theme were on white.
  clock: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: t.dark ? BOARD_DESK.dark : BOARD_DESK.light, pointerEvents: 'none' },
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
  // What the sheet can be scrolled past; the name of a pressed tool stands over it for a moment and does not count.
  column: { maxWidth: '100%', alignItems: 'center', gap: t.space.xs },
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
    // It lies on the first lines of a phone for five seconds: a tap on the condition and a line begun there go through it.
    pointerEvents: 'none',
  },
  toastText: { color: t.colors.pageBg },
}));

export function BoardRoom({ lessonId, view, receivedAt, closedByRead, ownSheet, onBack }: BoardRoomProps) {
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
  /** What the islands take at the edges of the window. */
  const sheetInsets = boardInsets({ height: window.height, safe: insets, phone: layout.phone });
  const active = useAppActive();
  const online = useIsOnline();

  const { engine, presence, viewStore, snapshot, members } = useBoardSync({
    lessonId,
    userId: user.id,
    view,
    receivedAt,
    window: { width: window.width, height: window.height, insets: sheetInsets },
  });
  const role = view.role;
  const leader = role === 'leader';
  // How the board was left on this phone: the page, the places, whether the teacher was followed, what can be undone.
  const [memory] = useState(() => recallBoard(user.id, lessonId));
  // He had pressed «Сдать» and gone before the answer came: the board begins where it was framed, with the question — and nobody leads him away from it.
  const queryClient = useQueryClient();
  const [kept] = useState(() => (!leader && submitWindowOpen(view.submitWindow, correctedNow(view.serverNow, receivedAt, Date.now())) ? readBoardAnswer(queryClient, lessonId) : null));
  const { follow, led } = useBoardPresence({
    presence,
    viewStore,
    role,
    userId: user.id,
    clientId: engine.clientId,
    opening: () => openingSheet({ role, userId: user.id, memory, framed: kept?.area.page ?? null, own: ownSheet, state: engine.state }),
  });
  const { page, following } = led;
  const [prefs, setPrefs] = useBoardPenPrefs();

  const places = useRef<Map<number, SheetPlace>>(new Map(memory?.places));
  const [chosenTool, setToolState] = useState<BoardTool>(kept ? 'submit' : 'pen');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [grid, setGrid] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sheet, setSheet] = useState<WindowName | null>(null);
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
  const hideToolName = useCallback(() => setNamedTool(null), [setNamedTool]);
  useEffect(() => {
    if (!namedTool) return;
    const timer = setTimeout(hideToolName, TOOL_NAME_MS);
    return () => clearTimeout(timer);
  }, [hideToolName, namedTool]);
  /** A condition card a student has pressed: its text at a size that is read. */
  const [card, setCard] = useState<WhiteboardItem | null>(null);

  const state = snapshot.state;
  const closed = snapshot.closed;
  const canDraw = !closed && canDrawOnSheet(role, user.id, state, page);
  // «Сдать» is there while the lesson takes solutions, by the server's clock; the server checks everything itself.
  const deviceNow = useNowTick(30_000);
  const canSubmit = !closed && submitWindowOpen(view.submitWindow, correctedNow(view.serverNow, receivedAt, deviceNow));
  /** There is nothing to rub out and nothing to select on an empty sheet: a teacher drew there with the eraser and saw no line. */
  const penOnCleanPaper = (at: number) => {
    if ([...engine.items.values()].some((item) => item.page === at)) return;
    if (chosenTool === 'eraser' || chosenTool === 'select') setToolState('pen');
  };
  const sheets = useBoardSheets({ lessonId, engine, follow, led, state, closed, role, userId: user.id, members, onToast: setToast, onTurned: penOnCleanPaper });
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
  // His framed solution is on another sheet, and he has been led to this one.
  const isLedAway = submitArea !== null && submitArea.page !== page && !led.stays;
  const tool = toolInForce(chosenTool, { submit: canSubmit, draw: canDraw, foreign: sheets.foreign, led: isLedAway });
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

  // Another tool, or the window has closed: the frame goes (a hand-in that is already on its way still answers). Another sheet only hides it.
  const framing = chosenTool === 'submit' && canSubmit;
  useEffect(() => {
    if (!framing) engine.setSubmitFrame(null);
  }, [engine, framing]);

  /* ───── items of the page and the selection ───── */

  const version = snapshot.version;
  const pageItems = useMemo(() => pageItemsOf(engine.items.values(), page), [engine, page, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // The condition cards of this page, as a snapshot: the engine's own map is mutable, and a render must not read it.
  const framedPage = submitArea?.page ?? page;
  // The frame stays on its sheet while he looks at another one.
  const framedItems = useMemo(() => (framedPage === page ? pageItems : pageItemsOf(engine.items.values(), framedPage)), [engine, framedPage, page, pageItems, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const handIn = useBoardHandIn({ lessonId, enabled: canSubmit, chosen: tool === 'submit', items: framedItems.texts, area: submitArea, readAt: receivedAt });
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

  /** An item's real box: texts are measured on screen — one of a sheet that has not been opened yet is guessed —, the rest comes from the data. */
  const boundsOf = useCallback(
    (item: WhiteboardItem): Box => {
      if (item.kind === 'TEXT') {
        const text = item.data as TextData;
        const size = viewStore.textSize(item.id) ?? (text.card ? cardSize(text) : null);
        if (size) return { minX: text.x, minY: text.y, maxX: text.x + size.w, maxY: text.y + size.h };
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

  const gap = theme.tablet ? theme.space.md : theme.space.xs;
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
  const latest = useRef({ active });
  useLayoutEffect(() => {
    latest.current = { active };
    viewStore.setInsets(sheetInsets);
  });

  /** The own view changed: those who follow this viewer are told (only while the app is in front). A kept answer of the server may be old: a leader waits for a newer one. */
  const viewChanged = useCallback(() => {
    if (!latest.current.active || (leader && !engine.stateReceived)) return;
    presence.sendView(follow.getSnapshot().page, viewStore.visibleWorld());
  }, [engine, follow, leader, presence, viewStore]);

  /** Something is done on this sheet: he stays at it, and it is remembered as he sees it now. */
  const worked = useCallback(() => {
    viewStore.see();
    follow.workDone();
  }, [follow, viewStore]);

  const setTool = useCallback(
    (next: BoardTool) => {
      setToolState(next);
      if (next !== 'select') setSelectedIds([]);
      if (next !== 'submit') clearSubmit();
      // He is going to frame something: a teacher who turns the sheets does not take it from under the frame.
      else worked();
    },
    [clearSubmit, worked],
  );

  const [pointer] = useState(() => new BoardPointer(engine, presence, viewStore, ui));
  useLayoutEffect(() => {
    pointer.setUi(ui);
  });
  useEffect(() => {
    pointer.setHost({
      setSelectedIds: (ids) => setSelectedIds(ids),
      moved: () => follow.moved(),
      workDone: worked,
      released: () => follow.released(),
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
      // [MOBILE] At full width the text of a card is 5 – 7 points on a phone: with the hand or a pen everybody opens it large (101 R6).
      tapped: (item) => {
        if (item.kind === 'TEXT' && (item.data as TextData).card) setCard(item);
      },
    });
    return () => pointer.setHost(null);
  }, [authorName, boundsOf, engine, follow, leader, m, pointer, setSubmitArea, user.id, viewChanged, worked]);
  const gesture = useBoardGestures(pointer, hideToolName);

  /* ───── the view of a sheet ───── */

  /** The same lines in a window of another size, and the newest thing that was in sight — the frame of «Сдать» first — still in sight. */
  const inSightAgain = useCallback(
    (at: number, seen: SheetPlace, moved: WhiteboardView): WhiteboardView => {
      const onSheet = [...engine.items.values()].filter((item) => item.page === at);
      const frame = engine.submitFrame?.page === at ? engine.submitFrame.box : null;
      const newest = newestInSight(onSheet, seen, boundsOf, frame);
      return newest ? bringInSight(moved, newest, viewStore.size) : moved;
    },
    [boundsOf, engine, viewStore],
  );

  /** This sheet is only looked at now, and what says so stands over it (`over`). */
  const isLooking = useRef(false);
  /** A sheet is opened: at the place whoever is followed sees, else where it was left on this visit, else at full width from its first line. */
  const showSheet = useCallback(
    (at: number) => {
      const followed = follow.viewOn(at);
      const place = places.current.get(at);
      // Under a banner that stands there already it is opened as it will stand: pulled out from under it a moment later, it jumped under a finger that scrolls.
      const opened = (view: WhiteboardView) => (isLooking.current ? fromFirstLine(view, viewStore.size) : view);
      if (followed) viewStore.setView(followed);
      else if (place) viewStore.openAt(place, opened(inSightAgain(at, place, viewStore.placeOf(place))));
      else viewStore.setView(opened(wideSheetView(viewStore.size)));
      // Two fingers that hold the sheet go on with this one.
      pointer.sheetChanged();
      viewChanged();
    },
    [follow, inSightAgain, pointer, viewChanged, viewStore],
  );
  useLayoutEffect(() => {
    if (sized) showSheet(follow.getSnapshot().page);
  }, [follow, showSheet, sized]);

  // The tablet is turned, or shares its screen: the first line stays, and the newest thing that was in sight is in sight after it. Of whom one follows —
  // what he sees. Always from what the viewer has last done, never from the window between: turned back, the sheet stands as it stood.
  useLayoutEffect(() => {
    viewStore.setResizeHandler((seen, moved) => {
      // Told once the store has the new view.
      setTimeout(viewChanged, 0);
      if (pointer.busy) return null;
      const at = follow.getSnapshot().page;
      const followed = follow.viewOn(at);
      if (followed) return followed;
      const next = inSightAgain(at, seen, moved);
      return isLooking.current ? fromFirstLine(next, viewStore.size) : next;
    });
    return () => viewStore.setResizeHandler(null);
  }, [follow, inSightAgain, pointer, viewChanged, viewStore]);

  /** Something has been put out of sight, or the button of the percent is pressed: the sheet goes there. */
  const showView = useCallback(
    (next: WhiteboardView) => {
      viewStore.setView(next);
      viewChanged();
    },
    [viewChanged, viewStore],
  );

  // The way back to this place: everything it takes is there until the board closes.
  useEffect(() => {
    if (memory) engine.restoreAdditions(memory.added);
  }, [engine, memory]);
  const heldPhotos = useRef<HeldPhoto[]>([...(memory?.photos ?? [])]);
  const leave = useRef(() => undefined as void);
  useLayoutEffect(() => {
    leave.current = () => {
      if (closed) forgetBoard(user.id, lessonId);
      else {
        const { stays, ownSheet: last } = led;
        rememberBoard(user.id, lessonId, {
          page,
          places: new Map(places.current).set(page, viewStore.place),
          state: following !== null ? 'F' : stays ? 'O' : 'S',
          ownSheet: last,
          photos: [...heldPhotos.current],
          added: engine.additions,
        });
      }
    };
  });
  useEffect(() => () => leave.current(), []);

  // The viewer's own zoom ends following, or the next view of whom he follows would snap it back.
  const zoomBy = (factor: number) => {
    follow.moved();
    const { width, height } = viewStore.size;
    const current = viewStore.view;
    showView(zoomAt(current, width / 2, height / 2, current.scale * factor));
  };

  /** «Лист целиком», and once more — «Во всю ширину». */
  const toggleWholeSheet = () => {
    follow.moved();
    const { size } = viewStore;
    showView(isWholeSheet(viewStore.view, size) ? wideSheetView(size) : wholeSheetView(size));
  };

  // The app is in front again: tell the own view (it was not followed while away).
  useEffect(() => {
    if (active) viewChanged();
    // After a break of the stream the server knows nothing of his sheet: in the list he would stand nowhere.
    presence.onJoined(viewChanged);
    return () => presence.onJoined(null);
  }, [active, presence, viewChanged]);

  /* ───── the stores' callbacks: state, toasts, follow ───── */

  /** Puts the photos that wait for drawing to be switched on again. `first` — he has just come: that they still wait he may not know. */
  const putHeldPhotos = useRef((_first: boolean) => undefined as void);
  useEffect(() => {
    follow.setHost({
      state: () => engine.state,
      working: () => pointer.working,
      touched: () => pointer.busy,
      turned: (from) => {
        places.current.set(from, viewStore.place);
        const { page: at } = follow.getSnapshot();
        engine.showPage(at);
        setSelectedIds([]);
        if (viewStore.sized) showSheet(at);
      },
      show: (next) => {
        viewStore.setView(next, true);
        viewChanged();
      },
      announce: (at) => {
        if (!engine.closed) engine.sendState({ teacherPage: at });
      },
      remember: (own) => boardOwnSheet.save({ lessonId, userId: user.id }, own),
      say: (call) => setToast(call === 'teacher' ? t.sheets.calledToTeacher : t.sheets.calledToOwn),
      teacherAt: (at) => engine.noteTeacherPage(at),
    });
    engine.onState((next, previous, source) => {
      follow.onState(next, previous, source);
      // Until now a leader has kept his sheet to himself.
      if (source.first) viewChanged();
      putHeldPhotos.current(source.first);
    });
    engine.onCall(follow.onCall);
    return () => {
      follow.setHost(null);
      engine.onState(null);
      engine.onCall(null);
    };
  }, [engine, follow, lessonId, pointer, showSheet, t, user.id, viewChanged, viewStore]);

  // «Отменить» and «Вернуть» are of the sheet that is open.
  useLayoutEffect(() => {
    engine.showPage(follow.getSnapshot().page);
  }, [engine, follow]);

  const toastText = useCallback(
    (value: BoardToast): string => {
      switch (value.kind) {
        case 'saveFailed':
          return value.error ? format(t.errors.saveFailed, { error: value.error }) : t.errors.generic;
        case 'lineLost':
          return format(t.errors.saveFailed, { error: dict.apiCommon.whiteboard[value.why] });
        case 'imageFailed':
          return value.error ? format(t.errors.imageFailed, { error: value.error }) : t.errors.generic;
        case 'imageUnreadable':
          return t.errors.imageUnreadable;
        default:
          return t.errors.generic;
      }
    },
    [dict, t],
  );

  useEffect(() => {
    engine.onToast((value) => setToast(toastText(value)));
    return () => engine.onToast(null);
  }, [engine, toastText]);

  /** Drawing was switched off while the camera was open, or while the photo was on its way. */
  const holdPhoto = useCallback(
    (photo: HeldPhoto) => {
      heldPhotos.current.push(photo);
      setToast(m.board.photo.held);
    },
    [m],
  );
  useEffect(() => {
    engine.onPhotoBack(holdPhoto);
    // The upload goes on after he has left: refused then, the photo waits for his next visit.
    return () => engine.onPhotoBack((photo) => keepPhoto(user.id, lessonId, photo));
  }, [engine, holdPhoto, lessonId, user.id]);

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

  /* ───── the leader's state ───── */

  /** The sheet the question is about: a student whom he watches may turn to another one while it stands there. */
  const [clearing, setClearing] = useState(page);
  const clearSheet = () => {
    setSheet(null);
    const ids = [...engine.items.values()].filter((item) => item.page === clearing).map((item) => item.id);
    // Clearing is erasing every item of the sheet: «Отменить» brings them back in one step.
    engine.remove(ids);
  };

  const leaderActions: BoardLeaderActions | null = leader
    ? {
        locked: state.studentsLocked,
        onLock: () => engine.sendState({ studentsLocked: !state.studentsLocked }),
        onClear: () => {
          setClearing(page);
          setSheet('clear');
        },
        disabled: closed,
      }
    : null;

  /* ───── selection actions ───── */

  const recolor = (color: string) => {
    worked();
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

  /** Bigger and smaller by buttons (the corner is small under a finger); the top-left corner stays, and nothing grows over the edge of the sheet. */
  const resize = (factor: number) => {
    const scale = selectionBox ? Math.min(factor, maxSheetScale(selectionBox)) : 1;
    if (!selectionBox || scale === 1) return;
    worked();
    engine.applyChanges(
      editable
        .map((item) => ({ id: item.id, before: item.data, after: scaleItemData(item, selectionBox.minX, selectionBox.minY, scale) }))
        // The size of a card is a whole number: near the edge it does not change, and «Отменить» would go a step for nothing.
        .filter(({ before, after }) => JSON.stringify(after) !== JSON.stringify(before)),
    );
  };

  const duplicate = () => {
    worked();
    void engine.cloneItems(selected, copyShift(selectionBox ?? SHEET_BOX, DUPLICATE_OFFSET), page).then((ids) => {
      if (ids.length === 0) return;
      setTool('select');
      setSelectedIds(ids);
    });
  };

  const deleteSelected = () => {
    const ids = editable.map((item) => item.id);
    if (ids.length === 0) return;
    worked();
    engine.remove(ids);
    setSelectedIds([]);
  };

  /* ───── pictures ───── */

  /** The boxes of everything on this sheet, and of the window of a call that lies over it. */
  const takenOn = (at: number, but: string | null = null): Box[] => {
    const over = at === follow.getSnapshot().page ? callBox(callWindow(), viewStore.view) : null;
    return [...[...engine.items.values()].filter((item) => item.page === at && item.id !== but).map(boundsOf), ...(over ? [over] : [])];
  };

  /** Where «Фото» was pressed: the picture goes there, also when the teacher has called him away meanwhile. */
  const photoPage = useRef(page);
  const choosePhoto = () => {
    photoPage.current = page;
    worked();
    setSheet('photo');
  };

  /** Why nothing can be put on the sheet «Фото» was pressed on. */
  const refusal = () => dict.apiCommon.whiteboard[engine.closed ? 'closed' : canDrawOnWhiteboard(role, engine.state) ? 'foreignSheet' : 'locked'];

  /** Not under a finger: the sheet goes to where the picture is put. */
  const placeImage = (photo: HeldPhoto) => follow.whenStill(() => putImage(photo, false));
  /**
   * A prepared picture goes on the sheet, in the middle of what is seen of it or on the first free place, and uploads. `late` — one that has waited for the
   * drawing to be switched on again: it takes nobody back to its sheet.
   */
  const putImage = (photo: HeldPhoto, late: boolean) => {
    const { file, width, height, at } = photo;
    if (!engine.canDraw(at)) {
      if (!engine.closed && !canDrawOnWhiteboard(role, engine.state)) holdPhoto(photo);
      else setToast(format(t.errors.imageFailed, { error: refusal() }));
      return;
    }
    // He comes back to it with the picture. On the sheet that is open he is already: to turn to it anew would end a leader's watching of whose it is.
    if (!late) {
      if (follow.getSnapshot().page === at) follow.workDone();
      else follow.go(at);
    }
    // Refused, and the server has had it all the same since an attempt whose answer was lost: it stands on the sheet, and stays where it stands.
    const there = photo.id === undefined ? undefined : engine.items.get(photo.id);
    const isOpen = follow.getSnapshot().page === at;
    const place = isOpen ? undefined : places.current.get(at);
    const sheetView = isOpen ? viewStore.view : place ? viewStore.placeOf(place) : wideSheetView(viewStore.size);
    const part = partInSight({ view: sheetView, size: viewStore.size });
    const size = fitImageSize(width, height, (part.maxX - part.minX) * PICTURE_SHARE, (part.maxY - part.minY) * PICTURE_SHARE);
    const data = there ? (there.data as ImageData) : placeImageOnSheet({ size, part, taken: takenOn(at), topLine: sheetTopLine(sheetView, viewStore.size) });
    if (isOpen && !there) showView(bringInSight(sheetView, itemBounds({ kind: 'IMAGE', data }), viewStore.size));
    const id = engine.uploadImage(file, data, at, photo.id);
    engine.pushUndo({ kind: 'add', ids: [id] });
  };
  useLayoutEffect(() => {
    putHeldPhotos.current = (first) => {
      const held = heldPhotos.current;
      if (held.length === 0) return;
      if (!canDrawOnWhiteboard(role, engine.state)) {
        if (first) setToast(m.board.photo.held);
        return;
      }
      // All of them: one whose sheet is somebody else's by now — the board was begun anew — cannot be put, and that is said (`putImage`). Until the finger is
      // off they stay here: he may leave before.
      follow.whenStill(() => heldPhotos.current.splice(0).forEach((photo) => putImage(photo, true)));
    };
  });

  const handlePick = async (result: PickResult<PhotoUpload>) => {
    const photos = m.common.photos;
    switch (result.status) {
      case 'picked': {
        const file = result.files[0];
        if (!file) return;
        try {
          const natural = await imageSize(file.uri);
          placeImage({ file, width: natural.width, height: natural.height, at: photoPage.current });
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
    if (!engine.canDraw(photoPage.current)) {
      setToast(refusal());
      return;
    }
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

  /**
   * A condition card — the only text of the board (owner 18.12.2026) — on the first free place from the top. The tool stays in his hand and nothing is
   * selected (the test people of the site, 01.01.2027; Игорь had asked for it here).
   */
  const freshCard = useRef<FreshCard | null>(null);
  const putConditionText = (item: WhiteboardConditionItem) => {
    setSheet(null);
    const text = conditionCardText(format(dict.common.numberSign, { n: item.number }), item.conditionLatex);
    const { size } = viewStore;
    if (!fitsAcross(viewStore.view, size, BOARD_CARD.width + SHEET_CELL * 2)) viewStore.setView(wideSheetView(size));
    const fresh: TextData = { x: SHEET_CELL * 2, y: SHEET_CELL, text, color: WHITEBOARD_PEN_COLORS[0], size: BOARD_CARD_BASE_SIZE, card: true, w: BOARD_CARD.width };
    const topLine = sheetTopLine(viewStore.view, size);
    const { card: data, box } = placeCard({ card: fresh, size: cardSize(fresh), taken: takenOn(page), topLine });
    freshCard.current = { id: engine.create('TEXT', page, data).id, topLine };
    showView(bringInSight(viewStore.view, box, size));
  };

  /** Its real height is known now: it makes room for it if it must. No step of «Отменить»: the card was never anywhere else. */
  useLayoutEffect(() => {
    const fresh = freshCard.current;
    const size = fresh && viewStore.textSize(fresh.id);
    const item = fresh && engine.items.get(fresh.id);
    if (!fresh || (item && !size)) return;
    freshCard.current = null;
    if (!item || !size) return;
    const placed = replaceCard({ card: item.data as TextData, size, taken: takenOn(item.page, item.id), topLine: fresh.topLine });
    if (!placed) return;
    engine.setItemData(item.id, placed.card);
    engine.enqueue({ type: 'update', id: item.id, data: placed.card });
    if (item.page === page) showView(bringInSight(viewStore.view, placed.box, viewStore.size));
  });

  const putConditionImage = (item: WhiteboardConditionItem) => {
    setSheet(null);
    const file = item.homeworkFile;
    if (!file) return;
    const at = page;
    void (async () => {
      try {
        const local = await fileService.download(file);
        const prepared = await prepareBoardImage(local);
        placeImage({ file: prepared.file, width: prepared.width, height: prepared.height, at });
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
  const until = view.closesAt ? { short: format(t.keptUntil, closesAt), full: format(t.keptUntilFull, closesAt) } : null;

  const edges = { left: insets.left + gap, right: insets.right + gap };
  const available = window.width - edges.left - edges.right;
  // The sheet can be scrolled past what stands over the tools, and does not move by itself: past the notes, and past the second and third row of colours and
  // shapes. Whatever tool is in the hand now: with the hand there are no colours, the sheet stopped lower, and then the pen's note lay on its last lines.
  const propsRoom = sheetInsets.bottom - insets.bottom - 2 * gap - BOARD_ISLAND;
  const [props, setProps] = useState({ room: propsRoom, width: available, height: 0 });
  if (props.room !== propsRoom || props.width !== available) setProps({ room: propsRoom, width: available, height: 0 });
  const [notesHeight, setNotesHeight] = useState(0);
  const tools = toolCount(leader, canSubmit);
  const toolWidth = layout.phone ? toolButtonWidth(available, tools, ISLAND_PAD + ISLAND_GAP * (tools - 1)) : theme.sizes.control.md;
  const wrapWidth = layout.phone ? available : undefined;
  // The scale stands in the row of the tools while there is air between them (an iPad held upright), else one row higher.
  const [toolsWidth, setToolsWidth] = useState(0);
  const [zoomWidth, setZoomWidth] = useState(0);
  const zoomBesideTools = zoomWidth + theme.space.xs <= (available - toolsWidth) / 2;
  // … and then what stands over the tools keeps between it and the other edge: on a tablet of 768 the shapes and their colours lay on it.
  const middle = middleWidth(available, layout.phone || zoomBesideTools ? null : zoomWidth);
  const showProps = canDraw && hasBoardProps(tool);
  const toolNames = { pen: t.tools.pen, highlighter: t.tools.highlighter, eraser: t.tools.eraser, shape: t.tools.shapes };
  const showSelection = tool === 'select' && selected.length > 0;
  const showSubmit = tool === 'submit' && submitArea !== null && submitArea.page === page;
  // Without the stream nobody can be followed: the button did nothing and lay on the statement.
  const teacher = !closed && online && snapshot.connection !== 'offline' ? sheets.teacher : null;
  // Larger letters of the device: the words take what a narrower phone has for them.
  const notes = boardNotes({ available: available / effectiveFontScale(window.fontScale), compact: layout.compact, sheets, teacher });

  const below = (notes ? notesHeight + theme.space.xs : 0) + Math.max(0, props.height + theme.space.xs - propsRoom);
  useLayoutEffect(() => viewStore.setBelow(below), [below, viewStore]);
  const measureProps = ({ nativeEvent }: LayoutChangeEvent) => {
    const { height } = nativeEvent.layout;
    setProps((known) => (height > known.height ? { ...known, height } : known));
  };

  // … and at the top: from under the question of «Сдать», the bar of a selection, whom he watches, a banner. By itself comes out what the bar is about, what is
  // seen of whom he follows, and the first line of a sheet that is only looked at now: on a small phone a bar takes a quarter of the sheet, and always its
  // beginning. A banner over a sheet he writes on moves nothing, nor does it when it goes: the next line would begin in another place.
  const [standingHeight, setStandingHeight] = useState(0);
  const isStanding = banner !== null || followed !== null || showSelection || showSubmit;
  const above = isStanding && standingHeight > 0 ? standingHeight + gap : 0;
  const asked = showSubmit ? submitArea : showSelection ? selectedIds : null;
  const isLookedAt = followed !== null || banner?.kind === 'locked' || banner?.kind === 'closed';
  const over = asked !== null ? 'bar' : isLookedAt ? 'look' : null;
  const wasOver = useRef(over);
  const comeOut = useRef(() => undefined as void);
  useLayoutEffect(() => {
    comeOut.current = () => {
      // The finger it has waited for may have let another sheet come: what the bar is about is not on that one.
      const at = follow.getSnapshot().page;
      const seen = follow.viewOn(at);
      const box = at !== page ? null : showSubmit ? submitArea.box : showSelection ? selectionBox : null;
      const { view: now, size } = viewStore;
      if (seen) {
        showView(seen);
        return;
      }
      const next = box ? pullOut(now, box, size) : over === 'look' ? fromFirstLine(now, size) : now;
      if (next === now) return;
      viewStore.pull(next);
      viewChanged();
    };
  });
  useLayoutEffect(() => {
    // The bar has gone: the sheet stands as it would without it, whatever banner still stands there — that one has moved nothing, and moves nothing when it goes.
    // Of a sheet he only looks at the first line stays right under what is left: how high that is comes with the next layout.
    const isGone = over === null && wasOver.current !== null;
    wasOver.current = over;
    isLooking.current = over === 'look';
    // Not under a finger: one that has just selected it may be moving it, one that scrolls would have it jump.
    follow.whenStill(() => {
      const isLower = over === 'look' && above < (viewStore.size.above ?? 0);
      viewStore.setAbove(above);
      if ((isGone || isLower) && viewStore.settle(isGone ? 0 : above)) viewChanged();
      if (above > 0) comeOut.current();
    });
  }, [above, asked, follow, over, viewChanged, viewStore]);

  // The window of a call goes under what stands at the top in the middle: its strip lay on «Отмена» and on «Сдано: № 120» (Полина, round 10).
  const [barAt, setBarAt] = useState<BoardBar | null>(null);
  const centreTop = insets.top + gap + BOARD_ISLAND + gap;
  const asksOnTop = showSelection || showSubmit || toast !== null;
  useEffect(() => {
    setBoardBar(asksOnTop ? barAt : null);
  }, [asksOnTop, barAt]);
  useEffect(() => () => setBoardBar(null), []);
  // … and over the notes: they stand on the tools and the colours, in the middle.
  const [columnHeight, setColumnHeight] = useState(0);
  const [notesWide, setNotesWide] = useState(0);
  const hasNotes = notes !== null && notesWide > 0 && columnHeight > 0;
  const notesLeft = Math.floor(edges.left + (available - notesWide) / 2);
  const notesRight = Math.ceil(edges.left + (available + notesWide) / 2);
  const notesTop = Math.floor(window.height - insets.bottom - gap - columnHeight);
  useEffect(() => setBoardNotes(hasNotes ? { left: notesLeft, right: notesRight, top: notesTop } : null), [hasNotes, notesLeft, notesRight, notesTop]);
  useEffect(() => () => setBoardNotes(null), []);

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
        name={sheets.names?.[page] ?? null}
        items={pageItems}
        grid={grid}
        selection={showSelection && selectionBox ? { box: selectionBox, handle: editable.length > 0 } : null}
        gesture={gesture}
        onMeasureText={viewStore.measureText}
        boundsOf={boundsOf}
        accessibilityLabel={sheetLabel(sheets, t)}
      />
      <View style={[styles.clock, { height: insets.top }]} />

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
          button={layout.phone ? boardTitleButton(available) : theme.sizes.control.md}
        />
        <BoardPagesIsland
          layout={layout}
          people={people}
          following={following}
          onFollow={(userId) => follow.toggleMember(userId)}
          student={!leader}
          sheets={sheets}
          teacher={teacher}
          sheetButton={layout.phone ? phoneSheetButton(available) : layout.sheetButton}
          onSheets={() => setSheet('sheets')}
          leader={leaderActions}
          onMenu={() => setSheet('menu')}
        />
      </View>

      <View pointerEvents="box-none" style={[styles.topCentre, { top: centreTop, ...edges }]}>
        {isStanding || toast ? (
          <View
            pointerEvents="box-none"
            onLayout={({ nativeEvent: { layout: at } }) => setBarAt({ left: Math.floor(edges.left + at.x), right: Math.ceil(edges.left + at.x + at.width), bottom: Math.ceil(centreTop + at.y + at.height) })}
            style={styles.asks}
          >
            {isStanding ? (
              <View pointerEvents="box-none" onLayout={({ nativeEvent }) => setStandingHeight(nativeEvent.layout.height)} style={styles.asks}>
                {banner ? <BoardBannerPill calm={banner.kind === 'locked' || banner.kind === 'queued'} text={bannerText(banner)} /> : null}
                {followed ? <BoardFollowPill name={followed.name} userId={followed.userId} student={!leader} onStop={() => follow.moved()} /> : null}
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
              </View>
            ) : null}
            {toastView}
          </View>
        ) : null}
      </View>

      {!layout.phone ? (
        <View
          pointerEvents="box-none"
          onLayout={(event) => setZoomWidth(event.nativeEvent.layout.width)}
          style={[styles.zoom, { left: edges.left, bottom: insets.bottom + gap + (zoomBesideTools ? 0 : BOARD_ISLAND + gap) }]}
        >
          <BoardZoomIsland
            store={viewStore}
            onZoomOut={() => zoomBy(0.8)}
            onZoomIn={() => zoomBy(1.25)}
            onFit={toggleWholeSheet}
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
        <View pointerEvents="box-none" style={styles.column} onLayout={(event) => setColumnHeight(event.nativeEvent.layout.height)}>
          {notes ? (
            <View
              pointerEvents="box-none"
              onLayout={({ nativeEvent }) => {
                setNotesWide(nativeEvent.layout.width);
                setNotesHeight(nativeEvent.layout.height);
              }}
            >
              <BoardNotes shown={notes} sheets={sheets} maxWidth={middle} />
            </View>
          ) : null}
          {showProps ? (
            <View pointerEvents="box-none" onLayout={measureProps}>
              <BoardProps tool={tool} shapeKind={shapeKind} onShapeKind={setShapeKind} prefs={prefs} onPrefs={setPrefs} maxWidth={wrapWidth ?? (tool === 'shape' && !zoomBesideTools ? middle : undefined)} />
            </View>
          ) : null}
          {tool === 'submit' && !showSubmit ? (
            <View pointerEvents="box-none" onLayout={measureProps}>
              <BoardToolHint
                text={handIn.question.kind === 'empty' ? m.studentWork.lesson.noItems : nothingToSubmit ? dict.apiStudent.lessonSubmissions.boardNothingToSubmit : t.submit.frameHint}
                maxWidth={wrapWidth}
              />
            </View>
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
              foreign={sheets.foreign}
              onImage={choosePhoto}
              onCondition={() => setSheet('conditions')}
              dividers={!layout.phone}
              width={toolWidth}
            />
          </View>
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
        sheets={sheets}
        leader={leaderActions}
        store={viewStore}
        onZoomOut={() => zoomBy(0.8)}
        onZoomIn={() => zoomBy(1.25)}
        onFit={toggleWholeSheet}
        grid={grid}
        onGrid={() => setGrid((value) => !value)}
        onNumbers={ownNumbers.length > 0 ? () => setSheet('numbers') : null}
      />
      <BoardSheetsSheet visible={sheet === 'sheets'} onClose={() => setSheet(null)} sheets={sheets} calls={leader && !closed} />
      <BoardNumbersSheet visible={sheet === 'numbers'} rows={ownNumbers} onClose={() => setSheet(null)} />

      {leader ? (
        <BoardConditionsSheet
          visible={sheet === 'conditions'}
          conditions={view.conditions ?? []}
          first={state.owners[page]?.id ?? null}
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
        title={sheets.names ? format(t.sheets.clearTitle, { name: sheets.names[clearing] }) : format(t.actions.clearTitle, { n: clearing + 1 })}
        description={t.actions.clearDescription}
        confirmLabel={t.actions.clearConfirm}
        cancelLabel={dict.topics.widgets.confirm.cancel}
        tone="danger"
        onConfirm={clearSheet}
        onCancel={() => setSheet(null)}
      />
    </View>
  );
}
