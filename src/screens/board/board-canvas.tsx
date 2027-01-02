// The drawing surface of the lesson whiteboard (101-sync-contract §3.2, 93-sync-whiteboard §3.8.4): one A4 sheet on the desk — paper, grid, the name of
// whose it is, pictures and texts as views in the world layer, strokes as memoised SVG paths, the others' strokes being written and the own one, the
// shade of the dark theme, the laser — all of it cut by the edge of the paper, and over it, not cut: the frames (the selection rectangle with what it takes, «Сдать», what is
// selected) and the cursors. Each layer listens to the store that moves it — the view (pan / zoom, one render per
// frame), the engine's live version, the presence overlay — so a moving pen never re-renders the strokes.
// [DEVIATION] The view moves through React state coalesced to one frame (not a Reanimated delta transform):
// a delta committed back into the SVG jumps for a frame; the memoised paths keep a re-render cheap and the
// vectors are always crisp at the current zoom.
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { memo, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, Text as RNText, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { useApi } from '@/api';
import { BoardCardMath } from '@/components/math';
import { lineWidth } from '@/domain/keep-together';
import {
  WHITEBOARD_HIGHLIGHTER_OPACITY,
  strokePath,
  type Box,
  type ImageData,
  type StrokeData,
  type TextData,
  type WhiteboardItem,
  type WhiteboardView,
} from '@/domain/whiteboard';
import { boardCardLayout } from '@/domain/whiteboard-card';
import { laserTrailPath, presenceColor, presenceLabel, straightPath } from '@/domain/whiteboard-select';
import { SHEET } from '@/domain/whiteboard-sheet';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Icon, Text } from '@/ui';

import type { BoardEngine } from './board-engine';
import { TEXT_MAX_WIDTH, type PageItems } from './board-logic';
import {
  BOARD_CARD_EDGE,
  BOARD_CURSOR_IDLE_OPACITY,
  BOARD_CURSOR_PATH,
  BOARD_HIT_FILL,
  BOARD_LASER_OPACITY,
  BOARD_LASER_WIDTH,
  BOARD_ON_COLOR,
  BOARD_PICTURE_PLACE,
  BOARD_PICTURE_WORDS,
  BOARD_SELECT,
  BOARD_SELECT_FILL,
  BOARD_SHEET,
  BOARD_SHEET_NAME,
  BOARD_SUBMIT,
  BOARD_SUBMIT_FILL,
} from './board-palette';
import { SheetClip, SheetGrid, SheetPaper, SheetShade } from './board-paper';
import { CURSOR_IDLE_MS, type BoardPresence } from './board-presence';
import type { BoardViewStore, BoardViewState } from './board-view';
import type { useBoardGestures } from './use-board-gestures';

type GestureProp = ReturnType<typeof useBoardGestures>;

function useViewState(store: BoardViewStore): BoardViewState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

function worldTransform(view: WhiteboardView): string {
  return `translate(${view.x} ${view.y}) scale(${view.scale})`;
}

/* ───────────── the paper ───────────── */

const PaperLayer = memo(function PaperLayer({ store }: { store: BoardViewStore }) {
  const { view, width, height } = useViewState(store);
  return <SheetPaper view={view} width={width} height={height} />;
});

const GridLayer = memo(function GridLayer({ store }: { store: BoardViewStore }) {
  const { view, width, height } = useViewState(store);
  return <SheetGrid view={view} width={width} height={height} />;
});

/** What lies inside is the same element from frame to frame: only the edges of the sheet move here. */
function ClipLayer({ store, children }: { store: BoardViewStore; children: ReactNode }) {
  const { view, width, height } = useViewState(store);
  return (
    <SheetClip view={view} width={width} height={height}>
      {children}
    </SheetClip>
  );
}

/** Whose sheet it is, in its corner: board data as what is written there — no font scale, never pressed, and never in the picture that goes to the AI. */
const NAME = { right: 16, top: 6, size: 14, height: 20 } as const;

/* ───────────── pictures and texts (views in the world) ───────────── */

/** Board units, as everything on the sheet: the words of a picture that has not loaded, the glyph over them, the least box for both. */
const PICTURE_WORDS = 16;
const PICTURE_GLYPH = 24;
const PICTURE_AIR = 12;
const PICTURE_MIN_HEIGHT = PICTURE_GLYPH + PICTURE_WORDS * 1.4 + 2 * PICTURE_AIR;

/**
 * A picture of the board. Until it has come its place is grey, and one that has not loaded says so there: Софья saw a hole in the lesson and
 * a tap on it said «Автор — Игорь С.». It is asked for again when the connection is back and when the page is opened anew.
 */
function BoardImage({ lessonId, item, localUri }: { lessonId: string; item: WhiteboardItem; localUri: string | undefined }) {
  const api = useApi();
  const image = item.data as ImageData;
  const query = useQuery({
    queryKey: ['board', 'readImage', lessonId, item.id],
    queryFn: ({ signal }) => api.board.readImage(lessonId, item.id, { signal }),
    staleTime: Infinity,
    enabled: !localUri,
  });
  const { m } = useI18n();
  const theme = useTheme();
  // The file is there, but the device cannot draw it.
  const [unreadable, setUnreadable] = useState<string | null>(null);
  const uri = localUri ?? query.data?.uri;
  const failed = uri === undefined ? query.isError || query.fetchStatus === 'paused' : uri === unreadable;
  const words = m.board.photo.failed;
  const room = image.w >= lineWidth(words, PICTURE_WORDS) + 2 * PICTURE_AIR && image.h >= PICTURE_MIN_HEIGHT;
  return (
    <View style={[styles.abs, { left: image.x, top: image.y, width: image.w, height: image.h }, uri && !failed ? null : styles.place, failed ? styles.placeFailed : null]}>
      {uri && !failed ? <Image source={{ uri }} style={styles.fill} contentFit="fill" accessibilityIgnoresInvertColors onError={() => setUnreadable(uri)} /> : null}
      {failed && room ? (
        <>
          <Icon name="image" size={PICTURE_GLYPH} tint={BOARD_PICTURE_WORDS} />
          <RNText
            allowFontScaling={false}
            // Drawn on the sheet: board units, not a role of the app's type.
            style={{ color: BOARD_PICTURE_WORDS, fontSize: PICTURE_WORDS, lineHeight: PICTURE_WORDS * 1.4, fontFamily: theme.fonts.medium }}
          >
            {words}
          </RNText>
        </>
      ) : null}
    </View>
  );
}

/** The site's `.wb-text { line-height: 1.4 }`. */
const FREE_TEXT_LINE_HEIGHT = 1.4;

const BoardText = memo(function BoardText({ item, onMeasure }: { item: WhiteboardItem; onMeasure: (id: string, w: number, h: number) => void }) {
  const text = item.data as TextData;
  const theme = useTheme();
  const onLayout = (event: LayoutChangeEvent) => onMeasure(item.id, event.nativeEvent.layout.width, event.nativeEvent.layout.height);
  if (text.card) {
    const { width, radius, padding } = boardCardLayout(text);
    return (
      <View
        onLayout={onLayout}
        style={[
          styles.abs,
          styles.card,
          { left: text.x, top: text.y, width, borderRadius: radius, padding },
        ]}
      >
        <BoardCardMath text={text.text} size={text.size} w={text.w} />
      </View>
    );
  }
  // A free text of a board made before 18.12.2026: shown as typed, without formulas; it can only be selected and deleted.
  return (
    <View onLayout={onLayout} style={[styles.abs, { left: text.x, top: text.y, width: text.w, maxWidth: text.w ?? TEXT_MAX_WIDTH }]}>
      <RNText
        allowFontScaling={false}
        // Board data: the size and colour are the item's, not a typography role of the app.
        style={{ color: text.color, fontSize: text.size, lineHeight: text.size * FREE_TEXT_LINE_HEIGHT, fontFamily: theme.fonts.medium }}
      >
        {text.text}
      </RNText>
    </View>
  );
});

const WorldViews = memo(function WorldViews({
  store,
  lessonId,
  name,
  items,
  localUris,
  onMeasure,
}: {
  store: BoardViewStore;
  lessonId: string;
  name: string | null;
  items: PageItems;
  localUris: ReadonlyMap<string, string>;
  onMeasure: (id: string, w: number, h: number) => void;
}) {
  const theme = useTheme();
  const { view, width, height } = useViewState(store);
  // Scaled about the layer's centre (RN's transform origin): the shift moves the world's origin to the view's.
  const s = view.scale;
  const transform = [{ translateX: view.x - (width / 2) * (1 - s) }, { translateY: view.y - (height / 2) * (1 - s) }, { scale: s }];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform }]}>
      {name ? (
        // Spoken as the name of the whole sheet.
        <View style={[styles.abs, styles.name]} aria-hidden testID="board-sheet-name">
          <RNText allowFontScaling={false} numberOfLines={1} style={[styles.nameText, { fontFamily: theme.fonts.semibold }]}>
            {name}
          </RNText>
        </View>
      ) : null}
      {items.images.map((item) => (
        <BoardImage key={item.id} lessonId={lessonId} item={item} localUri={localUris.get(item.id)} />
      ))}
      {items.texts.map((item) => (
        <BoardText key={item.id} item={item} onMeasure={onMeasure} />
      ))}
    </View>
  );
});

/* ───────────── strokes ───────────── */

const StrokePath = memo(function StrokePath({ item }: { item: WhiteboardItem }) {
  const stroke = item.data as StrokeData;
  const d = useMemo(() => (stroke.straight ? straightPath(stroke.points, stroke.arrow, stroke.width) : strokePath(stroke.points)), [stroke]);
  return (
    <Path
      d={d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeOpacity={stroke.tool === 'highlighter' ? WHITEBOARD_HIGHLIGHTER_OPACITY : 1}
    />
  );
});

const StrokeList = memo(function StrokeList({ strokes }: { strokes: readonly WhiteboardItem[] }) {
  return (
    <>
      {strokes.map((item) => (
        <StrokePath key={item.id} item={item} />
      ))}
    </>
  );
});

function StrokesLayer({ store, strokes }: { store: BoardViewStore; strokes: readonly WhiteboardItem[] }) {
  const { view } = useViewState(store);
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <G transform={worldTransform(view)}>
        <StrokeList strokes={strokes} />
      </G>
    </Svg>
  );
}

/* ───────────── live: the others' drafts, the own stroke ───────────── */

function LiveLayer({ store, engine, page }: { store: BoardViewStore; engine: BoardEngine; page: number }) {
  const { view } = useViewState(store);
  const live = useSyncExternalStore(engine.subscribeLive, engine.getLive, engine.getLive);
  const drafts = live.drafts.filter((draft) => draft.page === page && draft.points.length >= 2);
  const own = live.ownStroke?.page === page ? live.ownStroke : null;
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <G transform={worldTransform(view)}>
        {drafts.map((draft) => (
          <Path
            key={draft.id}
            d={strokePath(draft.points)}
            fill="none"
            stroke={draft.color}
            strokeWidth={draft.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={draft.tool === 'highlighter' ? WHITEBOARD_HIGHLIGHTER_OPACITY : 1}
          />
        ))}
        {own && own.points.length >= 2 ? (
          <Path
            d={own.straight ? straightPath(own.points, own.arrow, own.width) : strokePath(own.points)}
            fill="none"
            stroke={own.color}
            strokeWidth={own.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={own.tool === 'highlighter' ? WHITEBOARD_HIGHLIGHTER_OPACITY : 1}
          />
        ) : null}
      </G>
    </Svg>
  );
}

/* ───────────── laser ───────────── */

function LaserLayer({ store, presence, page }: { store: BoardViewStore; presence: BoardPresence; page: number }) {
  const { view } = useViewState(store);
  const overlay = useSyncExternalStore(presence.subscribeOverlay, presence.getOverlay, presence.getOverlay);
  const trails = overlay.trails.filter((trail) => trail.page === page && trail.points.length > 0);
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      {trails.map((trail) => (
        <Path
          key={trail.key}
          d={laserTrailPath(trail.points.map((point) => ({ x: view.x + point.x * view.scale, y: view.y + point.y * view.scale, brk: point.brk })))}
          fill="none"
          stroke={trail.color}
          strokeWidth={BOARD_LASER_WIDTH}
          strokeOpacity={BOARD_LASER_OPACITY}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

/* ───────────── frames: the selection rectangle with what it takes, «Сдать», what is selected ───────────── */

type BoundsOf = (item: WhiteboardItem) => Box;

function FrameLayer({
  store,
  engine,
  page,
  selection,
  boundsOf,
}: {
  store: BoardViewStore;
  engine: BoardEngine;
  page: number;
  selection: { box: Box; handle: boolean } | null;
  boundsOf: BoundsOf;
}) {
  const { view } = useViewState(store);
  const live = useSyncExternalStore(engine.subscribeLive, engine.getLive, engine.getLive);
  const { marquee } = live;
  const submit = live.submitFrame?.page === page ? live.submitFrame.box : null;
  const inv = 1 / view.scale;
  const hits = live.hits.map((item) => ({ id: item.id, box: boundsOf(item) }));
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <G transform={worldTransform(view)}>
        {hits.map(({ id, box }) => (
          <Rect
            key={id}
            x={box.minX}
            y={box.minY}
            width={box.maxX - box.minX}
            height={box.maxY - box.minY}
            rx={4 * inv}
            fill={BOARD_HIT_FILL}
            stroke={BOARD_SELECT}
            strokeWidth={2 * inv}
          />
        ))}
        {marquee ? (
          <Rect
            x={marquee.minX}
            y={marquee.minY}
            width={marquee.maxX - marquee.minX}
            height={marquee.maxY - marquee.minY}
            fill={BOARD_SELECT_FILL}
            stroke={BOARD_SELECT}
            strokeWidth={1.5 * inv}
            strokeDasharray={[4 * inv, 3 * inv]}
          />
        ) : null}
        {submit ? (
          <Rect
            x={submit.minX}
            y={submit.minY}
            width={submit.maxX - submit.minX}
            height={submit.maxY - submit.minY}
            rx={6 * inv}
            fill={BOARD_SUBMIT_FILL}
            stroke={BOARD_SUBMIT}
            strokeWidth={2 * inv}
            strokeDasharray={[6 * inv, 4 * inv]}
          />
        ) : null}
      </G>
      {selection ? <SelectionFrame view={view} box={selection.box} handle={selection.handle} /> : null}
    </Svg>
  );
}

function SelectionFrame({ view, box, handle }: { view: WhiteboardView; box: Box; handle: boolean }) {
  const left = view.x + box.minX * view.scale;
  const top = view.y + box.minY * view.scale;
  const right = view.x + box.maxX * view.scale;
  const bottom = view.y + box.maxY * view.scale;
  return (
    <>
      <Rect x={left - 6} y={top - 6} width={right - left + 12} height={bottom - top + 12} fill="none" stroke={BOARD_SELECT} strokeWidth={1.5} />
      {handle ? <Rect x={right - 1} y={bottom - 1} width={14} height={14} rx={3} fill={BOARD_ON_COLOR} stroke={BOARD_SELECT} strokeWidth={2} /> : null}
    </>
  );
}

/* ───────────── cursors ───────────── */

function CursorLayer({ store, presence, page }: { store: BoardViewStore; presence: BoardPresence; page: number }) {
  const { view } = useViewState(store);
  const overlay = useSyncExternalStore(presence.subscribeOverlay, presence.getOverlay, presence.getOverlay);
  const cursors = overlay.cursors.filter((cursor) => cursor.page === page);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {cursors.map((cursor) => {
        const color = presenceColor(cursor.userId);
        const idle = overlay.at - cursor.lastAt > CURSOR_IDLE_MS;
        return (
          <View
            key={cursor.clientId}
            style={[styles.abs, { left: view.x + cursor.x * view.scale, top: view.y + cursor.y * view.scale, opacity: idle ? BOARD_CURSOR_IDLE_OPACITY : 1 }]}
          >
            <Svg width={18} height={18} viewBox="0 0 18 18">
              <Path d={BOARD_CURSOR_PATH} fill={color} stroke={BOARD_ON_COLOR} strokeWidth={1.4} strokeLinejoin="round" />
            </Svg>
            {cursor.name ? (
              <View style={[styles.cursorLabel, { backgroundColor: color }]}>
                <Text variant="counter" style={styles.cursorText} numberOfLines={1}>
                  {presenceLabel(cursor.name)}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/* ───────────── the surface ───────────── */

export type BoardCanvasProps = {
  engine: BoardEngine;
  presence: BoardPresence;
  viewStore: BoardViewStore;
  lessonId: string;
  page: number;
  /** Whose sheet it is; null — one to one. */
  name: string | null;
  items: PageItems;
  grid: boolean;
  selection: { box: Box; handle: boolean } | null;
  gesture: GestureProp;
  onMeasureText: (id: string, w: number, h: number) => void;
  /** An item's real box: texts are measured on screen. */
  boundsOf: BoundsOf;
  accessibilityLabel: string;
};

export function BoardCanvas({ engine, presence, viewStore, lessonId, page, name, items, grid, selection, gesture, onMeasureText, boundsOf, accessibilityLabel }: BoardCanvasProps) {
  const onLayout = (event: LayoutChangeEvent) => viewStore.setSize(event.nativeEvent.layout.width, event.nativeEvent.layout.height);
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={styles.sheet} onLayout={onLayout} accessible accessibilityLabel={accessibilityLabel} testID="board-sheet">
        <PaperLayer store={viewStore} />
        <ClipLayer store={viewStore}>
          {grid ? <GridLayer store={viewStore} /> : null}
          <WorldViews store={viewStore} lessonId={lessonId} name={name} items={items} localUris={engine.localImageUris} onMeasure={onMeasureText} />
          <StrokesLayer store={viewStore} strokes={items.strokes} />
          <LiveLayer store={viewStore} engine={engine} page={page} />
          {/* The laser is light, not ink: it stays as bright as the cursors. */}
          <SheetShade />
          <LaserLayer store={viewStore} presence={presence} page={page} />
        </ClipLayer>
        <FrameLayer store={viewStore} engine={engine} page={page} selection={selection} boundsOf={boundsOf} />
        <CursorLayer store={viewStore} presence={presence} page={page} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // The whole window: a finger beside the sheet moves it.
  sheet: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' },
  abs: { position: 'absolute' },
  name: { left: 0, width: SHEET.width - NAME.right, top: NAME.top },
  nameText: { textAlign: 'right', fontSize: NAME.size, lineHeight: NAME.height, color: BOARD_SHEET_NAME },
  fill: { width: '100%', height: '100%' },
  place: { backgroundColor: BOARD_PICTURE_PLACE },
  placeFailed: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: BOARD_CARD_EDGE },
  card: { backgroundColor: BOARD_SHEET, borderWidth: 1, borderColor: BOARD_CARD_EDGE },
  cursorLabel: { position: 'absolute', left: 14, top: 14, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  cursorText: { color: BOARD_ON_COLOR },
});
