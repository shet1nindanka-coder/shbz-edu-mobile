// The open lesson whiteboard (93-sync-whiteboard §3.8.3 – §3.8.10): the white sheet with its 32-unit grid
// under liquid-glass islands — back / undo / redo top-left, people · pages · leader actions · «⋯» top-right,
// banner / follow pill / selection bar top-centre, the tool and property islands at the bottom, zoom
// bottom-left on a wide tablet. The data half is `BoardEngine` (use-board-sync.ts), the touches are
// `BoardPointer`; this component holds the interface state of the site's `LessonWhiteboard`.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, Platform, View, useWindowDimensions } from 'react-native';

import type { BoardView, PhotoUpload, WhiteboardConditionItem } from '@/api';
import { ActionSheet } from '@/components/action-sheet';
import { formatInZone } from '@/domain/dates';
import {
  WHITEBOARD_IMAGE_MAX_SIDE,
  WHITEBOARD_MAX_PAGES,
  WHITEBOARD_PEN_COLORS,
  WHITEBOARD_TEXT_SIZES,
  canEditWhiteboardItem,
  fitImageSize,
  fitView,
  itemBounds,
  screenToWorld,
  unionBounds,
  zoomAt,
  type Box,
  type ImageData,
  type TextData,
  type WhiteboardItem,
  type WhiteboardItemData,
  type WhiteboardState,
} from '@/domain/whiteboard';
import { recolorItemData, scaleItemData, type ShapeKind } from '@/domain/whiteboard-select';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useFileService } from '@/services/files';
import { useKeepScreenAwake } from '@/services/keep-awake';
import { pickFromCamera, pickFromLibrary, type PickResult } from '@/services/photos';
import { makeStyles, useTheme } from '@/theme';
import { Dialog, Text, useWindowInsets } from '@/ui';

import { BoardCanvas } from './board-canvas';
import { BoardConditionsSheet } from './board-conditions-sheet';
import type { BoardToast } from './board-engine';
import { imageSize, prepareBoardImage } from './board-image';
import {
  BoardBannerPill,
  BoardFollowPill,
  BoardPagesIsland,
  BoardTitleIsland,
  BoardToolIsland,
  BoardZoomIsland,
  toolCount,
  type BoardLeaderActions,
} from './board-islands';
import {
  DUPLICATE_OFFSET,
  EMPTY_PAGE_VIEW,
  boardBanner,
  boardLayout,
  conditionCardText,
  onlinePeople,
  pageItemsOf,
  toolButtonWidth,
} from './board-logic';
import { BoardMenuSheet } from './board-menu-sheet';
import { BOARD_SHEET } from './board-palette';
import { useBoardPenPrefs } from './board-pen-prefs';
import { BoardPointer, type BoardPointerUi, type BoardTool } from './board-pointer';
import { BoardProps, hasBoardProps } from './board-props';
import { BoardSelectionBar } from './board-selection-bar';
import { BoardTextSheet, type BoardTextValue } from './board-text-sheet';
import { useBoardGestures } from './use-board-gestures';
import { useBoardPresence } from './use-board-presence';
import { useAppActive, useBoardSync } from './use-board-sync';

/** The site's toast stays 5 s. */
const TOAST_MS = 5000;
/** The island's padding (4 + 4) and the 2-pt gaps between its buttons, for the phone's width rule. */
const ISLAND_CHROME = 8;
const ISLAND_GAP = 2;

type OpenView = BoardView & {
  snapshot: { state: WhiteboardState; items: WhiteboardItem[] };
};

type TextDialog = { mode: 'create'; x: number; y: number } | { mode: 'edit'; id: string };
type SheetName = 'menu' | 'conditions' | 'photo' | 'clear';

export type BoardRoomProps = {
  lessonId: string;
  view: OpenView;
  /** When `view` was received (device clock): the server's clock offset for the closing timer. */
  receivedAt: number;
  /** A later read says the board is closed (the window ended while the app was away). */
  closedByRead: boolean;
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
  bottom: { position: 'absolute', alignItems: 'center', gap: t.space.xs },
  zoom: { position: 'absolute' },
  toast: {
    maxWidth: '92%',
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
  const insets = useWindowInsets();
  const window = useWindowDimensions();
  const layout = boardLayout(window.width, theme.tablet);
  const active = useAppActive();

  const { engine, presence, viewStore, snapshot, members } = useBoardSync({
    lessonId,
    userId: user.id,
    view,
    receivedAt,
  });
  const role = view.role;
  const leader = role === 'leader';
  const { follow, following } = useBoardPresence({ presence, viewStore, role });
  const [prefs, setPrefs] = useBoardPenPrefs();

  const [page, setPage] = useState(() => (role === 'student' ? view.snapshot.state.teacherPage : 0));
  const [tool, setToolState] = useState<BoardTool>('pen');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [grid, setGrid] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [textDialog, setTextDialog] = useState<TextDialog | null>(null);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const state = snapshot.state;
  const closed = snapshot.closed;
  const canDraw = !closed && engine.canDraw();
  const sized = useSyncExternalStore(
    viewStore.subscribe,
    () => viewStore.sized,
    () => viewStore.sized,
  );
  const measureVersion = useSyncExternalStore(viewStore.subscribeMeasure, viewStore.getMeasureVersion, viewStore.getMeasureVersion);

  useKeepScreenAwake(active && !closed);

  // A later read of the board says it closed: the same as the closing timer.
  useEffect(() => {
    if (closedByRead) engine.setClosed();
  }, [closedByRead, engine]);

  /* ───── items of the page and the selection ───── */

  const version = snapshot.version;
  const pageItems = useMemo(() => pageItemsOf(engine.items.values(), page), [engine, page, version]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const singleText = editable.length === 1 && editable[0].kind === 'TEXT' ? editable[0] : null;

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
  };
  const latest = useRef({ page, pageCount: state.pageCount, active });
  useLayoutEffect(() => {
    latest.current = { page, pageCount: state.pageCount, active };
  });

  /** The own view changed: those who follow this viewer are told (only while the app is in front). */
  const viewChanged = useCallback(() => {
    if (!latest.current.active) return;
    presence.sendView(latest.current.page, viewStore.visibleWorld());
  }, [presence, viewStore]);

  const changePage = useCallback((next: number) => {
    setPage(next);
    setSelectedIds([]);
  }, []);

  const setTool = useCallback((next: BoardTool) => {
    setToolState(next);
    if (next !== 'select') setSelectedIds([]);
  }, []);

  const [pointer] = useState(() => new BoardPointer(engine, presence, viewStore, ui));
  useLayoutEffect(() => {
    pointer.setUi(ui);
  });
  useEffect(() => {
    pointer.setHost({
      setSelectedIds: (ids) => setSelectedIds(ids),
      openText: (at) => setTextDialog({ mode: 'create', x: at.x, y: at.y }),
      stopFollowing: () => follow.stop(),
      viewChanged,
      boundsOf,
    });
    return () => pointer.setHost(null);
  }, [boundsOf, follow, pointer, viewChanged]);
  const gesture = useBoardGestures(pointer);

  /* ───── view: fit, zoom ───── */

  const fitToContent = useCallback(
    (maxScale = 1.5) => {
      const { width, height } = viewStore.size;
      const boxes = [...engine.items.values()].filter((item) => item.page === latest.current.page).map(itemBounds);
      const box = unionBounds(boxes);
      viewStore.setView(box ? fitView(box, width, height, 32, maxScale) : { ...EMPTY_PAGE_VIEW });
      viewChanged();
    },
    [engine, viewChanged, viewStore],
  );

  // A new page (and the first layout of the sheet): show what is on it, never above 100 %.
  useLayoutEffect(() => {
    if (sized) fitToContent(1);
  }, [fitToContent, page, sized]);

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
    });
    return () => follow.setHost(null);
  }, [changePage, follow, viewChanged]);

  useEffect(() => {
    engine.onState((next, previous) => {
      // Students go after the leader through the pages.
      if (role === 'student' && next.teacherPage !== previous.teacherPage) changePage(Math.min(next.teacherPage, next.pageCount - 1));
    });
    return () => engine.onState(null);
  }, [changePage, engine, role]);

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
    changePage(next);
    if (leader && !closed) engine.sendState({ teacherPage: next });
  };

  const addPage = () => {
    if (state.pageCount >= WHITEBOARD_MAX_PAGES || closed) return;
    const next = state.pageCount;
    engine.sendState({ pageCount: next + 1, teacherPage: next });
    changePage(next);
  };

  const clearPage = () => {
    setSheet(null);
    const ids = [...engine.items.values()].filter((item) => item.page === page).map((item) => item.id);
    // Clearing is erasing every item of the page: «Отменить» brings them back in one step.
    engine.remove(ids);
  };

  const leaderActions: BoardLeaderActions | null = leader
    ? {
        canAdd: state.pageCount < WHITEBOARD_MAX_PAGES,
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

  /* ───── texts ───── */

  const editingItem = textDialog?.mode === 'edit' ? engine.items.get(textDialog.id) : undefined;
  const textState = textDialog
    ? {
        key: textDialog.mode === 'edit' ? textDialog.id : `create-${textDialog.x}-${textDialog.y}`,
        title: textDialog.mode === 'edit' ? t.textDialog.titleEdit : t.textDialog.titleText,
        initial:
          editingItem && editingItem.kind === 'TEXT'
            ? {
                text: (editingItem.data as TextData).text,
                color: (editingItem.data as TextData).color,
                size: (editingItem.data as TextData).size,
              }
            : {
                text: '',
                color: prefs.penColor,
                size: WHITEBOARD_TEXT_SIZES[1],
              },
      }
    : null;

  const addText = (data: TextData) => {
    const item = engine.create('TEXT', page, data);
    setTool('select');
    setSelectedIds([item.id]);
  };

  const submitText = (value: BoardTextValue) => {
    const dialog = textDialog;
    setTextDialog(null);
    if (!dialog || !value.text.trim()) return;
    if (dialog.mode === 'create') {
      addText({
        x: dialog.x,
        y: dialog.y,
        text: value.text,
        color: value.color,
        size: value.size,
      });
      return;
    }
    const item = engine.items.get(dialog.id);
    if (!item || item.kind !== 'TEXT') return;
    const before = item.data as TextData;
    engine.applyChanges([
      {
        id: item.id,
        before,
        after: {
          ...before,
          text: value.text,
          color: value.color,
          size: value.size,
        },
      },
    ]);
  };

  const viewCentre = () => {
    const { width, height } = viewStore.size;
    return screenToWorld(viewStore.view, width / 2, height / 2);
  };

  /* ───── pictures ───── */

  /** A prepared picture goes on the board at once, centred in the view, and uploads. */
  const placeImage = (file: PhotoUpload, width: number, height: number) => {
    if (!engine.canDraw()) return;
    const { width: vw, height: vh } = viewStore.size;
    const scale = viewStore.view.scale;
    const size = fitImageSize(width, height, (vw * 0.6) / scale, (vh * 0.7) / scale);
    const centre = viewCentre();
    const data: ImageData = {
      x: Math.round(centre.x - size.w / 2),
      y: Math.round(centre.y - size.h / 2),
      w: size.w,
      h: size.h,
    };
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
    const centre = viewCentre();
    addText({
      x: Math.round(centre.x - 280),
      y: Math.round(centre.y - 120),
      text: conditionCardText(format(dict.common.numberSign, { n: item.number }), item.conditionLatex),
      color: WHITEBOARD_PEN_COLORS[0],
      size: 16,
      card: true,
      w: 560,
    });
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

  const openConditionPdf = (item: WhiteboardConditionItem) => {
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
      {
        title: format(dict.common.numberSign, { n: item.number }),
      },
    );
  };

  /* ───── layout ───── */

  const people = onlinePeople(members, user.id);
  const followed = following && following !== 'leaders' ? (people.find((person) => person.userId === following) ?? null) : null;
  const banner = boardBanner({
    closed,
    role,
    state,
    connection: snapshot.connection,
  });
  const keptUntil = view.closesAt
    ? format(t.keptUntil, {
        time: formatInZone(view.closesAt, 'time', locale, zone) ?? '',
      })
    : null;

  const gap = theme.tablet ? theme.space.md : theme.space.xs;
  const edges = { left: insets.left + gap, right: insets.right + gap };
  const available = window.width - edges.left - edges.right;
  const tools = toolCount(leader);
  const toolWidth = layout.phone ? toolButtonWidth(available, tools, ISLAND_CHROME + ISLAND_GAP * (tools - 1)) : theme.sizes.control.md;
  const topIslandHeight = theme.sizes.control.md + theme.space.xs;
  const wrapWidth = layout.phone ? available : undefined;
  const showProps = canDraw && hasBoardProps(tool);
  const showSelection = tool === 'select' && selected.length > 0;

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
        accessibilityLabel={m.board.a11y.canvas}
      />

      <View pointerEvents="box-none" style={[styles.topRow, { top: insets.top + gap, ...edges }]}>
        <BoardTitleIsland
          layout={layout}
          title={view.title}
          connection={snapshot.connection}
          keptUntil={keptUntil}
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

      <View pointerEvents="box-none" style={[styles.topCentre, { top: insets.top + gap + topIslandHeight + gap, ...edges }]}>
        {banner ? <BoardBannerPill text={t.banners[banner]} /> : null}
        {followed ? <BoardFollowPill name={followed.name} userId={followed.userId} onStop={() => follow.follow(null)} /> : null}
        {showSelection ? (
          <BoardSelectionBar
            count={selected.length}
            recolor={editable.some((item) => item.kind !== 'IMAGE')}
            onRecolor={recolor}
            onEdit={singleText ? () => setTextDialog({ mode: 'edit', id: singleText.id }) : null}
            editable={editable.length > 0}
            canDuplicate={canDraw}
            onSmaller={() => resize(0.8)}
            onBigger={() => resize(1.25)}
            onDuplicate={duplicate}
            onDelete={deleteSelected}
            maxWidth={wrapWidth}
          />
        ) : null}
      </View>

      {!layout.compact ? (
        <View pointerEvents="box-none" style={[styles.zoom, { left: edges.left, bottom: insets.bottom + gap }]}>
          <BoardZoomIsland
            store={viewStore}
            onZoomOut={() => zoomBy(0.8)}
            onZoomIn={() => zoomBy(1.25)}
            onFit={fitByViewer}
            grid={grid}
            onGrid={() => setGrid((value) => !value)}
          />
        </View>
      ) : null}

      <View pointerEvents="box-none" style={[styles.bottom, { bottom: insets.bottom + gap, ...edges }]}>
        {toast ? (
          <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text variant="captionStrong" style={styles.toastText}>
              {toast}
            </Text>
          </View>
        ) : null}
        {showProps ? (
          <BoardProps tool={tool} shapeKind={shapeKind} onShapeKind={setShapeKind} prefs={prefs} onPrefs={setPrefs} maxWidth={wrapWidth} />
        ) : null}
        <BoardToolIsland
          tool={tool}
          shapeKind={shapeKind}
          onTool={setTool}
          canDraw={canDraw}
          leader={leader}
          onImage={() => setSheet('photo')}
          onCondition={() => setSheet('conditions')}
          dividers={!layout.phone}
          width={toolWidth}
        />
      </View>

      <BoardMenuSheet
        visible={sheet === 'menu'}
        onClose={() => setSheet(null)}
        layout={layout}
        title={view.title}
        connection={snapshot.connection}
        keptUntil={keptUntil}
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
      />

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

      <ActionSheet
        visible={sheet === 'photo'}
        title={t.tools.image}
        actions={[
          {
            key: 'camera',
            label: m.board.photo.camera,
            icon: 'camera',
            onPress: () => void pickPhoto('camera'),
          },
          {
            key: 'library',
            label: m.board.photo.library,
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
        cancelLabel={t.textDialog.cancel}
        tone="danger"
        onConfirm={clearPage}
        onCancel={() => setSheet(null)}
      />

      <BoardTextSheet state={textState} onCancel={() => setTextDialog(null)} onDone={submitText} />
    </View>
  );
}
