import { View } from 'react-native';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { useI18n } from '@/i18n';
import type { CallEngine, CallSnapshot, CallTile } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Text, type IconName } from '@/ui';

import { CallBar, CallControl, useDeviceItems, type CallBarItem } from './call-bar';
import { CallMessageLine } from './call-message';
import { CallProblemCard } from './call-problem';
import { useWindowDragGesture, type WindowDrag } from './call-video';
import type { CallLayout, Rect } from './layout';
import { callProblem, type CallMessage } from './logic';
import type { CallDevice } from './use-call-said';
import { CAPSULE_NAME, besidePicture, type WindowSide } from './window-logic';

/** Mint while connected, yellow while the connection is being made (the dot of the whiteboard is the precedent). */
function ConnectionDot({ snapshot }: { snapshot: CallSnapshot }) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  const live = snapshot.status === 'connected';
  return (
    <View
      // Not in the call and not on the way into it: the card with the reason says so.
      accessible={snapshot.status !== 'preview'}
      accessibilityLabel={live ? t.inCall : snapshot.status === 'reconnecting' ? t.status.reconnecting : t.status.connecting}
      style={[styles.dot, { backgroundColor: live ? theme.colors.accentSolid : theme.status.YELLOW.solid }]}
    />
  );
}

/** A press of the wide part and a drag by it; the buttons next to it stay out of both. */
function DragHandle({ drag, onTap, children, style }: { drag: WindowDrag; onTap?: () => void; children: React.ReactNode; style: object }) {
  const move = useWindowDragGesture(drag, {});
  const press = () => onTap?.();
  const tap = useTapGesture({ enabled: onTap !== undefined, maxDistance: 8, onActivate: () => scheduleOnRN(press) });
  const gesture = useSimultaneousGestures(move, tap);
  return (
    <GestureDetector gesture={gesture}>
      <View style={style} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}

export type CallWindowChromeProps = {
  engine: CallEngine;
  snapshot: CallSnapshot;
  layout: CallLayout;
  /** Who is large; the lesson when it is the viewer himself. */
  name: string;
  main: CallTile | null;
  /** How far its picture is turned, in degrees. */
  rotation: number;
  /** He reads notebooks in the window: «Повернуть» is always there for him. */
  leader: boolean;
  side: WindowSide;
  drag: WindowDrag;
  message: CallMessage | null;
  onDevice: (device: CallDevice) => void;
  /** The window has just appeared under the finger: a drag may begin, the buttons take no press yet. */
  settling: boolean;
  onCollapse: () => void;
  onExpand: () => void;
  onLeave: () => void;
  /** The entry has failed: once more. */
  onRetry: () => void;
  /** The grip: how far it was dragged since `start`; null — let go. */
  onResize: (translationX: number | null) => void;
  /** One step of the grip for a screen reader. */
  onResizeBy: (delta: number) => void;
};

/** Everything of the floating window that is not a picture (95 §3.9.3). */
export function CallWindowChrome(props: CallWindowChromeProps) {
  const { engine, snapshot, layout, name, main, rotation, leader, side, drag, message, onDevice, settling, onCollapse, onExpand, onLeave, onRetry, onResize, onResizeBy } = props;
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  const problem = callProblem(snapshot);
  const items: CallBarItem[] = [
    ...useDeviceItems(engine, snapshot, { onDevice }),
    { key: 'leave', icon: 'phoneOff', label: t.controls.leaveAria, tone: 'leave', onPress: onLeave },
  ];
  const video = layout.main ?? layout.body;
  const pinned = main !== null && main.key === snapshot.pinnedKey;
  const rotateAt = rotatePlace({ video, aspect: main?.video?.aspect ?? 1, turned: rotation % 180 !== 0, leader });

  return (
    <>
      <View style={[styles.header, { height: layout.topRow.height }]}>
        <DragHandle drag={drag} style={styles.handle}>
          <ConnectionDot snapshot={snapshot} />
          <Text variant="smallBold" color="textStrong" numberOfLines={1} style={styles.name}>
            {name}
          </Text>
        </DragHandle>
        <View style={styles.headerButtons} pointerEvents={settling ? 'none' : 'auto'}>
          {/* On the picture it lay on what the teacher had written (Артём). */}
          {theme.tablet && pinned ? <HeaderButton icon="pin" label={t.tile.unpin} selected onPress={() => engine.setPinned(null)} testID="call-window-unpin" /> : null}
          <HeaderButton icon="chevronDown" label={t.floating.collapse} onPress={onCollapse} testID="call-window-collapse" />
        </View>
      </View>

      {/* The tap itself is a gesture of the picture, next to pinch and drag; this is the same press for a screen reader. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={t.expandCall}
        accessibilityActions={ACTIVATE}
        onAccessibilityAction={onExpand}
        onAccessibilityTap={onExpand}
        pointerEvents="none"
        style={[styles.over, { left: video.x, top: video.y, width: video.width, height: video.height }]}
        testID="call-window-expand"
      />

      <View style={[styles.over, styles.message, { left: video.x, top: video.y, width: video.width }]} pointerEvents="box-none">
        {problem ? <CallProblemCard problem={problem} engine={engine} compact onRetry={onRetry} onHide={problem.source === 'join' ? onLeave : () => engine.dismissDeviceProblems()} /> : <CallMessageLine message={message} student={!leader} room={video.width - 2 * theme.space.xs} compact />}
      </View>

      {theme.tablet && main?.video && rotateAt ? (
        <View style={[styles.over, side === 'right' ? { left: rotateAt.aside } : { right: rotateAt.aside }, { top: rotateAt.top }]} pointerEvents={settling ? 'none' : 'box-none'}>
          <Chip icon="rotateCw" label={t.tile.rotate} onPress={() => engine.rotate(main.key)} testID="call-window-rotate" />
        </View>
      ) : null}

      {/* The card about a problem takes the whole picture of a phone's window. */}
      {problem ? null : <Grip side={side} bottom={video.y + video.height} onResize={onResize} onResizeBy={onResizeBy} />}

      <View style={[styles.bar, { height: layout.bar.height }]} pointerEvents={settling ? 'none' : 'auto'}>
        <CallBar items={items} size={theme.sizes.control.md} surface="bare" />
      </View>
    </>
  );
}

const ACTIVATE = [{ name: 'activate' }];
const CHIP = 36;
const GRIP = 44;

/**
 * «Повернуть» stands beside the picture, over the grip, or under it, next to the grip: on it a pupil's window hid a line of what the teacher
 * showed. A picture that fills the window lies as it should, and a pupil has no button there — the page of the call has it; a leader, who
 * reads the notebooks of others, keeps his in any case.
 */
function rotatePlace({ video, aspect, turned, leader }: { video: Rect; aspect: number; turned: boolean; leader: boolean }): { aside: number; top: number } | null {
  const empty = besidePicture(video, aspect, turned);
  const bottom = video.y + video.height;
  if (empty.x >= CHIP) return { aside: Math.min((empty.x - CHIP) / 2, (GRIP - CHIP) / 2), top: bottom - GRIP - CHIP };
  if (empty.y >= CHIP) return { aside: GRIP, top: bottom - CHIP - (empty.y - CHIP) / 2 };
  return leader ? { aside: GRIP, top: bottom - (GRIP + CHIP) / 2 } : null;
}
const RESIZE_STEP = 40;
const GRIP_STROKE = 4;
/** Two parallel strokes across the corner of the picture, each from its side to its bottom edge, a little away from both. */
const GRIP_STROKES = [22, 10].map((width) => {
  const middle = 6 + width / (2 * Math.SQRT2);
  return { width, side: middle - width / 2, bottom: middle - GRIP_STROKE / 2 };
});

/** In the inner bottom corner of the picture: the window stands at one side of the screen and grows towards the other. */
function Grip({ side, bottom, onResize, onResizeBy }: { side: WindowSide; bottom: number; onResize: CallWindowChromeProps['onResize']; onResizeBy: (delta: number) => void }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const pan = usePanGesture({
    minDistance: 2,
    onUpdate: (event) => scheduleOnRN(onResize, event.translationX),
    onFinalize: () => scheduleOnRN(onResize, null),
  });
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={dict.call.floating.resize}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => onResizeBy(event.nativeEvent.actionName === 'increment' ? RESIZE_STEP : -RESIZE_STEP)}
        style={[styles.grip, { top: bottom - GRIP }, side === 'right' ? { left: 0 } : { right: 0 }]}
        testID="call-window-grip"
      >
        {GRIP_STROKES.map(({ width, side: aside, bottom: up }) => (
          <View key={width} style={[styles.gripStroke, { width, bottom: up }, side === 'right' ? [styles.gripLeft, { left: aside }] : [styles.gripRight, { right: aside }]]} />
        ))}
      </View>
    </GestureDetector>
  );
}

/** A plain disc and no glass: on the picture of a call the glass of a browser had dark corners round it. */
function Chip({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} hitSlop={(theme.sizes.minTouch - CHIP) / 2} onPress={onPress} style={styles.chip} testID={testID}>
      <Icon name={icon} size={theme.sizes.icon.sm} color="textStrong" />
    </PressableScale>
  );
}

function HeaderButton({ icon, label, selected, onPress, testID }: { icon: IconName; label: string; selected?: boolean; onPress: () => void; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={styles.headerButton}
      pressedStyle={styles.pressed}
      testID={testID}
    >
      {selected ? (
        <View style={styles.headerOn}>
          <Icon name={icon} size={theme.sizes.icon.sm} color="tabActiveText" />
        </View>
      ) : (
        <Icon name={icon} size={theme.sizes.icon.md} color="label" />
      )}
    </PressableScale>
  );
}

/**
 * Collapsed: one glass capsule. It asks for no video; to leave the call it is opened first (95 §3.9.3, on purpose). The name has a room of
 * its own, so with another speaker nothing in it moves; its size is `capsuleSize`.
 */
export function CallCapsule({
  engine,
  snapshot,
  name,
  camera,
  settling,
  side,
  drag,
  onOpen,
}: {
  engine: CallEngine;
  snapshot: CallSnapshot;
  name: string;
  /** The own camera was on when the window was folded: it is seen here, and switched off here. */
  camera: boolean;
  settling: boolean;
  /** The edge of the screen it holds on to: with the button of the camera it is longer at the other end. */
  side: WindowSide;
  drag: WindowDrag;
  onOpen: () => void;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const items = useDeviceItems(engine, snapshot).filter(({ key }) => key === 'mic' || (key === 'camera' && camera));
  return (
    <Glass variant="regular" style={[styles.capsule, side === 'right' ? { right: 0 } : { left: 0 }]}>
      <View style={styles.capsuleRow}>
        <DragHandle drag={drag} onTap={settling ? undefined : onOpen} style={styles.capsuleHandle}>
          <ConnectionDot snapshot={snapshot} />
          <Text variant="smallBold" color="textStrong" numberOfLines={1} style={styles.capsuleName}>
            {name}
          </Text>
        </DragHandle>
        <View style={styles.capsuleRow} pointerEvents={settling ? 'none' : 'auto'}>
          {items.map((item) => (
            <CallControl key={item.key} item={item} size={theme.sizes.control.md} plain />
          ))}
          <HeaderButton icon="chevronUp" label={dict.call.floating.expand} onPress={onOpen} testID="call-window-open" />
        </View>
      </View>
    </Glass>
  );
}

const useStyles = makeStyles((t) => ({
  dot: { width: t.space.sm, height: t.space.sm, borderRadius: t.radii.full },
  header: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center' },
  handle: { flex: 1, minWidth: 0, height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingLeft: t.space.lg },
  name: { flex: 1, minWidth: 0 },
  headerButton: { width: t.sizes.control.md, height: t.sizes.control.md, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: t.colors.glassPressed },
  over: { position: 'absolute' },
  message: { padding: t.space.xs },
  headerButtons: { flexDirection: 'row' },
  headerOn: { width: t.sizes.control.xs, height: t.sizes.control.xs, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.tabActiveBg },
  chip: {
    width: CHIP,
    height: CHIP,
    borderRadius: t.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.glassSolid,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.line2,
  },
  grip: { position: 'absolute', width: GRIP, height: GRIP },
  // Two slanting strokes across the corner, the mark of a corner that is pulled: light, with a dark edge that is seen on a notebook.
  gripStroke: {
    position: 'absolute',
    height: GRIP_STROKE,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.textStrong,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.overlay,
  },
  gripLeft: { transform: [{ rotate: '45deg' }] },
  gripRight: { transform: [{ rotate: '-45deg' }] },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  capsule: { position: 'absolute', top: 0 },
  capsuleRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  // The microphone that is off is a white disc as wide as its button: without the gap it stood on the last letter of the name.
  capsuleHandle: { height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingLeft: t.space.lg, paddingRight: t.space.sm },
  capsuleName: { width: CAPSULE_NAME },
}));
