import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ScrollView, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { useAppNavigation } from '@/navigation';
import { useLessonCall } from '@/providers';
import { setCallWindow, type ActiveCall, type CallTile } from '@/services/call';
import { useKeepScreenAwake } from '@/services/keep-awake';
import { useIsOnline } from '@/services/network';
import { makeStyles, useTheme } from '@/theme';
import { IconButton, setFloatingInset, setFloatingWindow } from '@/ui';

import { CallEndCard } from './call-end';
import { CallMoreSheet, CallTileMenu } from './call-menus';
import { callPage } from './call-page';
import { CallSetup, setupFooterHeight, useRemovedBeforeCall } from './call-setup';
import { CallStageChrome } from './call-stage';
import { SmallTile, SpeakingRing, TileAvatar, TileLabel, TileOverlay, useTileNames } from './call-tile';
import { ZoomableVideo, type WindowDrag } from './call-video';
import { CallCapsule, CallWindowChrome } from './call-window';
import { callLayout, windowHasStrip, type Rect, type Size } from './layout';
import { callMessage, callProblem, callShape, canModerate, fitsLine, isUnheard, mainTileOf, shortNames, windowTileOf, type CallShape } from './logic';
import { MorphBox, useMorph } from './morph-box';
import { useCallActions } from './use-call-actions';
import { useAppInFront, useCallSurroundings, useWindowPrefs } from './use-call-area';
import { useCallSaid, useSharedBehindPin } from './use-call-said';
import { useCallQuality } from './use-call-stage';
import { useSmallTiles } from './use-small-tiles';
import { useZoomView } from './use-zoom-view';
import { capsuleSize, clampWindowWidth, defaultWindowWidth, firstPlace, freeArea, opensCollapsed, placeOf, resizedWidth, sideArea, windowFits, windowRect, windowSize } from './window-logic';

import { useI18n } from '@/i18n';

/** An ended call in the window: room for «Вернуться в звонок» and the advice. */
const END_WIDTH = 280;
/** The finger that has folded or opened the window, or left the page, is still over it: its second tap must press nothing. */
const SETTLE_MS = 400;
const EMPTY: Size = { width: 0, height: 0 };

export type CallSurfaceProps = {
  call: ActiveCall;
  /** The page of this call is in front: the whole window is the call's. */
  full: boolean;
  field: Size;
  insets: EdgeInsets;
};

/**
 * One call in its three shapes — the check, the stage, the floating window (docs/spec/95-sync-lesson-call.md §3.8.2,
 * §3.9). Always the same surface: only its rectangle changes. The own tile is one persistent layer inside it, because
 * `expo-camera` owns the camera inside its view — a new view would be a black picture and a blinking light on every
 * minimise.
 */
export function CallSurface({ call, full, field, insets }: CallSurfaceProps) {
  const { engine, role, title, lessonId } = call;
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  const { close, hangUp, live } = useLessonCall();
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);
  const { tiles } = snapshot;
  const inFront = useAppInFront();
  const online = useIsOnline();
  const { boardOf, onCallPage, ...surroundings } = useCallSurroundings();
  const { onBoard } = surroundings;
  // What the page of the call lies on: the screen that was in front before it.
  const [overBoard, setOverBoard] = useState(false);
  if (!onCallPage && overBoard !== (boardOf === lessonId)) setOverBoard(boardOf === lessonId);
  const room = onBoard ? 'board' : 'page';
  const [prefs, setPrefs] = useWindowPrefs();
  const actions = useCallActions(lessonId);
  const { nameOf, spoken } = useTileNames(tiles, role === 'student');

  const [previousShape, setPreviousShape] = useState<CallShape | null>(null);
  const failedAway = !full && snapshot.problem !== null;
  const shape = callShape(previousShape, snapshot.status, call.straight, failedAway);
  // The very first picture of a call that joins at once is still «preview»: it is not remembered.
  if (shape !== previousShape && (previousShape !== null || snapshot.status !== 'preview' || shape === 'setup')) setPreviousShape(shape);
  // The check has no window: its page has been left, and the provider closes it in a moment.
  const hidden = !full && shape === 'setup';
  const window = !full && !hidden;
  const free = freeArea({ screen: field, insets, ...surroundings });
  const leader = role === 'leader';
  const first = firstPlace(free, { leader, tablet: theme.tablet, onBoard, screen: field });
  // Under a finger it goes anywhere (`free`).
  const area = prefs[room] === null ? first.area : free;
  const side = prefs[room]?.side ?? first.side;
  const chosenCollapsed = opensCollapsed({ chosen: prefs.collapsed[room], onBoard, tablet: theme.tablet, leader, screen: field });
  // A capsule has no room for the reason why the call was not entered; between the top and a pinned button of a low phone a window
  // has none itself.
  const collapsed = window && shape === 'stage' && !failedAway && (chosenCollapsed || (!theme.tablet && !windowFits(sideArea(area, side, field.width / 2))));
  const setCollapsed = (value: boolean) => setPrefs({ collapsed: { ...prefs.collapsed, [room]: value } });

  // Its form has just changed under a finger: the microphone of the window stands where the name of the capsule was.
  const form = full ? 'page' : collapsed ? 'capsule' : 'window';
  const [settledForm, setSettledForm] = useState(form);
  const settling = window && settledForm !== form;
  useEffect(() => {
    if (settledForm === form) return;
    const timer = setTimeout(() => setSettledForm(form), form === 'page' ? 0 : SETTLE_MS);
    return () => clearTimeout(timer);
  }, [form, settledForm]);

  useKeepScreenAwake(live && inFront);

  // ── who is large

  const grid = full && shape === 'stage' && snapshot.grid && tiles.length > 2;
  const [previousKey, setPreviousKey] = useState<string | null>(null);
  // Folded, it shows nobody: the name says who speaks.
  // Under a finger the picture is not changed for another speaker's: the finger holds the window by it.
  const [held, setHeld] = useState(false);
  const heldTile = window && held ? tiles.find((tile) => tile.key === previousKey) : undefined;
  const main = grid || shape !== 'stage' ? null : (heldTile ?? (window && !collapsed ? windowTileOf(snapshot, previousKey) : mainTileOf(snapshot, previousKey)));
  if (main && main.key !== previousKey) setPreviousKey(main.key);
  const own = tiles.find((tile) => tile.self) ?? null;
  const rotation = main ? (snapshot.rotation[main.key] ?? 0) : 0;

  // ── where the window stands

  const [resizing, setResizing] = useState<{ start: number; width: number } | null>(null);
  // The camera that was on when the window was folded can be switched off without opening it, and its button stays there.
  const [capsuleCamera, setCapsuleCamera] = useState(false);
  const cameraInCapsule = collapsed && (capsuleCamera || snapshot.cameraOn || snapshot.cameraBusy);
  if (capsuleCamera !== cameraInCapsule) setCapsuleCamera(cameraInCapsule);
  const [endHeight, setEndHeight] = useState(148);
  const chosen = resizing?.width ?? prefs.width ?? defaultWindowWidth({ screen: field, tablet: theme.tablet, onBoard, leader });
  const width = clampWindowWidth(shape === 'end' ? Math.max(chosen, END_WIDTH) : chosen, field);
  // The row of the others keeps its room until the window is folded: somebody leaves, and the edges stay where they are.
  const [stripShown, setStripShown] = useState(false);
  const strip = window && !collapsed && (stripShown || windowHasStrip(width, tiles.length, theme.tablet)) && windowHasStrip(width, Infinity, theme.tablet);
  if (stripShown !== strip) setStripShown(strip);
  const size: Size =
    shape === 'end' ? { width, height: endHeight } : collapsed ? capsuleSize(cameraInCapsule) : windowSize({ width, strip, screen: field, tablet: theme.tablet, leader, area: sideArea(area, side, width) });
  const place = windowRect({ place: prefs[room], first: first.side, size, area, screen: field });
  const rect: Rect = full ? { x: 0, y: 0, ...field } : hidden ? { x: field.width * 2, y: 0, ...field } : place;
  const morph = useMorph(rect, `${field.width}x${field.height} ${hidden} ${resizing ? size.width : ''}`);
  const drag: WindowDrag | null = window
    ? { morph, size, area: free, onHold: setHeld, onDrop: (dropped, top) => setPrefs({ [room]: placeOf({ side: dropped, top, height: size.height, area: sideArea(free, dropped, size.width), screen: field }) }) }
    : null;

  // What is under the window, or under its capsule, can always be scrolled clear of it.
  const covered = window && !onBoard ? size.height + theme.space.sm : 0;
  const { x: left, y: top } = place;
  const right = left + size.width;
  useEffect(() => {
    // The place first: a page that is told of the room asks at once where the window is.
    setFloatingWindow(covered === 0 ? null : { top, bottom: top + covered, left, right });
    setFloatingInset(covered);
  }, [covered, top, left, right]);
  // The whiteboard puts a statement or a picture beside it, not under it.
  const lies = window;
  const bottom = top + size.height;
  useEffect(() => setCallWindow(lies ? { minX: left, minY: top, maxX: right, maxY: bottom } : null), [bottom, left, lies, right, top]);
  useEffect(
    () => () => {
      setCallWindow(null);
      setFloatingWindow(null);
      setFloatingInset(0);
    },
    [],
  );

  // ── the pictures

  const removed = useRemovedBeforeCall(lessonId, role === 'leader', full && shape === 'setup');
  const layout = callLayout({
    mode: !full ? 'window' : shape === 'setup' ? 'setup' : 'stage',
    ...(full || hidden ? field : size),
    insets,
    tablet: theme.tablet,
    grid,
    tiles: tiles.length,
    mainIsSelf: main?.self ?? tiles.length < 2,
    ownAspect: own?.video?.aspect ?? 3 / 4,
    ownCameraOn: own?.video != null,
    footer: setupFooterHeight({ demo: snapshot.demo, removed: removed.length }),
    side,
    strip,
  });
  const mainBox = layout.main ? { width: layout.main.width, height: layout.main.height } : EMPTY;
  const zoom = useZoomView(engine.views, main?.video ? `${main.key}:${rotation}` : null, mainBox);
  const { others, pinAt } = useSmallTiles({ engine, tiles, mainKey: main?.key ?? null, viewer: role });
  const quality = useCallQuality({
    engine,
    snapshot,
    main,
    visible: inFront && !collapsed && !hidden,
    showOthers: grid || layout.strip !== null,
    zoomed: zoom.zoomed,
    mainWidth: mainBox.width,
    tileWidth: grid ? (layout.cells?.[0]?.width ?? 0) : (layout.strip?.tile.width ?? 0),
  });
  const { said, heard, say, onDevice } = useCallSaid(snapshot);
  // In the window the row of tiles shows it, and the picture there has no room for a button.
  const sharedKey = useSharedBehindPin(snapshot);
  const sharer = full ? tiles.find((tile) => tile.key === sharedKey) : undefined;
  const message = callMessage({
    snapshot,
    online,
    failed: actions.failed,
    link: actions.link,
    frozen: quality.frozen,
    weak: quality.weak,
    sharing: sharer ? { key: sharer.key, name: shortNames(tiles).get(sharer.userId) ?? sharer.name } : null,
    said,
    unheard: full && isUnheard(snapshot, role, heard),
  });

  // «✕» of the advice about the own link holds until the link is good again.
  const [adviceHidden, setAdviceHidden] = useState(false);
  const weakOwn = quality.weak === 'own';
  if (adviceHidden && !weakOwn) setAdviceHidden(false);
  const problem = callProblem(snapshot, full && weakOwn && !adviceHidden);

  const ownIsLarge = layout.ownAt === 'main';
  const ownBox = { width: layout.own.width, height: layout.own.height };
  const ownMorph = useMorph(layout.own, `${full} ${hidden} ${collapsed} ${shape} ${field.width}x${field.height} ${resizing ? size.width : ''}`);

  // ── what a press does

  const [moreOpen, setMoreOpen] = useState(false);
  const [menuTile, setMenuTile] = useState<CallTile | null>(null);
  // The page has gone (a notification was tapped): its menus go with it.
  if (!full && moreOpen) setMoreOpen(false);
  if (!full && menuTile) setMenuTile(null);

  const leave = () => {
    if (full) callPage()?.leave();
    hangUp(!full);
  };
  // In the place of the page of the call, so «back» of the whiteboard leads to the lesson; opened from that whiteboard, the page just goes.
  const toBoard = () => {
    if (overBoard) callPage()?.minimize();
    else navigation.replace({ screen: 'board.main', lessonId });
  };
  const expand = () => navigation.open({ screen: 'lessonCall.main', lessonId });
  const tapped = () => {
    if (!settling) expand();
  };
  // Pressed in the window and still not in the call: the page has room for the advice and for the way in.
  const pressedInWindow = useRef(false);
  useEffect(() => {
    if (full) pressedInWindow.current = false;
    else if (failedAway && pressedInWindow.current) navigation.open({ screen: 'lessonCall.main', lessonId });
  }, [failedAway, full, lessonId, navigation]);
  const comeBack = () => {
    pressedInWindow.current = !full;
    void engine.restart({ takeover: snapshot.ended === 'moved' });
  };
  const retry = () => {
    pressedInWindow.current = true;
    void engine.join();
  };
  const pin = (tile: CallTile) => {
    engine.setPinned(tile.key);
    // His own picture, large: people took fright that it is so for everybody (Даша, round 8).
    if (tile.self && full) say('enlarged');
  };
  /** The pin goes, and the shared screen is the large one by the rule; not the grid, if he had that before. */
  const openShared = () => {
    engine.setGrid(false);
    engine.setPinned(null);
  };
  const menuOf = (tile: CallTile) => (full && canModerate(role, tile) ? { label: dict.call.tile.menu.replace('{name}', tile.name), onPress: () => setMenuTile(tile) } : null);

  const radius = window ? theme.radii.xl : 0;
  const tileRadius = window ? theme.radii.sm : theme.radii.md;
  const mainRadius = window ? 0 : theme.radii.lg;
  const mainName = main ? nameOf(main) : '';
  // The window is narrow: a first name instead of a cut one, «Видеозвонок» instead of a cut title of the lesson.
  const isPinned = main !== null && main.key === snapshot.pinnedKey;
  const fits = (text: string) => fitsLine(text, size.width - (theme.tablet && isPinned ? 2 : 1) * theme.sizes.control.md - theme.space.xxl);
  const windowName = main && !main.self ? (fits(mainName) ? mainName : nameOf(main, 0)) : fits(title) ? title : dict.call.title;
  const small = (tile: CallTile, box: Size, index?: number) => (
    <SmallTile key={tile.key} tile={tile} box={box} quality={quality.qualityOf(tile)} label={nameOf(tile, box.width)} spoken={spoken(tile)} radius={tileRadius} onPress={() => (index === undefined ? pin(tile) : pinAt(index))} menu={menuOf(tile)} />
  );

  return (
    <>
      <MorphBox
        morph={morph}
        width={rect.width}
        radius={radius}
        style={window && !collapsed ? theme.shadows.popover : null}
        // Not a part of the scaled content: the name in it changes with every speaker, and the capsule is as wide as the name.
        over={collapsed && drag ? <CallCapsule engine={engine} snapshot={snapshot} name={main && !main.self ? nameOf(main, 0) : dict.call.title} camera={cameraInCapsule} settling={settling} side={side} drag={drag} onOpen={() => setCollapsed(false)} /> : null}
      >
        <View
          // In every shape: react-native-web draws a region as another element, and a new element is a new camera.
          role="region"
          aria-label={window ? dict.call.floating.region : dict.call.region}
          accessibilityViewIsModal={full}
          style={[styles.clip, window ? styles.window : styles.page, { borderRadius: radius }, collapsed ? styles.away : null]}
          testID={window ? 'call-window' : 'call-full'}
        >
          {main && !main.self && layout.main ? (
            <View key={main.key} style={[styles.main, frame(layout.main), { borderRadius: mainRadius }]} testID="call-main">
              <ZoomableVideo
                video={main.video}
                box={mainBox}
                quality={quality.qualityOf(main)}
                rotation={rotation}
                zoom={zoom}
                drag={drag}
                onTap={window ? tapped : undefined}
                onSize={quality.onSize}
                onFrozen={quality.onFrozen}
              />
              {main.video ? null : <TileAvatar name={main.name} box={mainBox} />}
              {window || problem ? null : <TileLabel tile={main} name={mainName} box={mainBox} inset={theme.space.sm} />}
              {main.speaking && !window ? <SpeakingRing radius={mainRadius} /> : null}
            </View>
          ) : null}

          {layout.cells ? others.map((tile, index) => (layout.cells?.[index] ? <View key={tile.key} style={[styles.place, frame(layout.cells[index])]}>{small(tile, sizeOf(layout.cells[index]))}</View> : null)) : null}

          {layout.strip && shape === 'stage' ? (
            <ScrollView
              horizontal={!layout.strip.vertical}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              style={[styles.place, frame(layout.strip.rect)]}
              contentContainerStyle={[styles.strip, layout.strip.vertical ? null : styles.stripRow]}
            >
              {others.map((tile, index) => small(tile, layout.strip?.tile ?? EMPTY, index))}
            </ScrollView>
          ) : null}

          {own && shape !== 'end' ? (
            <MorphBox
              morph={ownMorph}
              width={layout.own.width}
              radius={ownIsLarge ? mainRadius : layout.ownAt === 'preview' ? theme.radii.lg : tileRadius}
              style={styles.own}
            >
              <ZoomableVideo video={own.video} box={ownBox} quality="high" rotation={rotation} zoom={ownIsLarge ? zoom : null} drag={ownIsLarge ? drag : null} onTap={ownIsLarge && window ? tapped : undefined} />
              {own.video || layout.ownAt === 'preview' ? null : <TileAvatar name={own.name} box={ownBox} />}
              {layout.ownAt === 'preview' ? null : ownIsLarge ? (
                window || problem ? null : <TileLabel tile={own} name={nameOf(own)} box={ownBox} inset={theme.space.sm} />
              ) : (
                <TileOverlay tile={own} box={ownBox} label={nameOf(own)} spoken={spoken(own)} radius={tileRadius} onPress={() => pin(own)} />
              )}
              {layout.ownAt === 'corner' ? <View style={[styles.edge, { borderRadius: tileRadius }]} pointerEvents="none" /> : null}
            </MorphBox>
          ) : null}

          {full && shape === 'setup' ? (
            <CallSetup lessonId={lessonId} title={title} role={role} engine={engine} snapshot={snapshot} layout={layout} removed={removed} actions={actions} onCancel={leave} />
          ) : null}
          {full && shape === 'stage' ? (
            <CallStageChrome
              engine={engine}
              role={role}
              snapshot={snapshot}
              layout={layout}
              field={field}
              main={main}
              mainName={mainName}
              zoom={zoom}
              message={message}
              onOpenShared={openShared}
              onDevice={onDevice}
              onRotated={() => say('rotated')}
              problem={problem}
              onHideProblem={() => (problem?.source === 'weak' ? setAdviceHidden(true) : engine.dismissDeviceProblems())}
              onMinimize={() => callPage()?.minimize()}
              onBoard={toBoard}
              onMore={() => setMoreOpen(true)}
              onTileMenu={setMenuTile}
              onLeave={leave}
            />
          ) : null}
          {full && shape === 'end' ? (
            <>
              <View style={[styles.place, { left: layout.topRow.x, top: layout.topRow.y }]}>
                <IconButton icon="close" variant="glass" accessibilityLabel={dict.call.hide} onPress={leave} testID="call-back" />
              </View>
              <View style={styles.endPage} pointerEvents="box-none">
                <CallEndCard ended={snapshot.ended} onReturn={comeBack} />
              </View>
            </>
          ) : null}

          {window && shape === 'stage' && !collapsed && drag ? (
            <CallWindowChrome
              engine={engine}
              snapshot={snapshot}
              layout={layout}
              name={windowName}
              main={main}
              rotation={rotation}
              leader={leader}
              side={side}
              drag={drag}
              message={message}
              onDevice={onDevice}
              settling={settling}
              onCollapse={() => setCollapsed(true)}
              onExpand={expand}
              onLeave={leave}
              onRetry={retry}
              onResize={(translationX) => {
                if (translationX !== null) setResizing((now) => ({ start: now?.start ?? width, width: resizedWidth(now?.start ?? width, translationX, side, field) }));
                else {
                  setPrefs({ width });
                  setResizing(null);
                }
              }}
              onResizeBy={(delta) => setPrefs({ width: clampWindowWidth(width + delta, field) })}
            />
          ) : null}
          {window && shape === 'end' ? (
            <View style={styles.endWindow} onLayout={(event) => setEndHeight(Math.ceil(event.nativeEvent.layout.height))} testID="call-window-end">
              <CallEndCard ended={snapshot.ended} onReturn={comeBack} onClose={close} />
            </View>
          ) : null}
          {window ? <View style={[styles.edge, { borderRadius: radius }]} pointerEvents="none" /> : null}
        </View>
      </MorphBox>

      {full && shape === 'stage' ? (
        <>
          {role === 'leader' ? <CallMoreSheet visible={moreOpen} lessonId={lessonId} engine={engine} snapshot={snapshot} grid={grid} actions={actions} onClose={() => setMoreOpen(false)} /> : null}
          <CallTileMenu tile={menuTile} pinned={menuTile !== null && menuTile.key === snapshot.pinnedKey} role={role} engine={engine} actions={actions} onClose={() => setMenuTile(null)} />
        </>
      ) : null}
    </>
  );
}

const frame = ({ x, y, width, height }: Rect) => ({ left: x, top: y, width, height });
const sizeOf = ({ width, height }: Rect): Size => ({ width, height });

const useStyles = makeStyles((t) => ({
  clip: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' },
  page: { backgroundColor: t.colors.pageBg },
  window: { backgroundColor: t.colors.cardBg },
  /** Collapsed: the camera goes on (the others see it), nothing of it is seen here. */
  away: { opacity: 0, pointerEvents: 'none' },
  place: { position: 'absolute' },
  main: { position: 'absolute', overflow: 'hidden', backgroundColor: t.colors.softBg },
  own: { overflow: 'hidden', backgroundColor: t.colors.softBg },
  strip: { gap: t.space.sm },
  stripRow: { paddingRight: t.space.sm },
  /** The dark window on a dark page, the own tile on the large one: neither has an edge of its own. */
  edge: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderWidth: t.borders.hairline, borderColor: t.colors.line2 },
  endPage: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: t.space.xl, pointerEvents: 'box-none' },
  endWindow: { position: 'absolute', left: 0, right: 0, top: 0 },
}));
