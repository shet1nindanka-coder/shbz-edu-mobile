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
import type { CallLayout } from './layout';
import { callProblem, type CallMessage } from './logic';
import type { WindowSide } from './window-logic';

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
  side: WindowSide;
  drag: WindowDrag;
  message: CallMessage | null;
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
  const { engine, snapshot, layout, name, main, side, drag, message, onCollapse, onExpand, onLeave, onRetry, onResize, onResizeBy } = props;
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  const problem = callProblem(snapshot);
  const items: CallBarItem[] = [
    ...useDeviceItems(engine, snapshot),
    { key: 'leave', icon: 'phoneOff', label: t.controls.leaveAria, tone: 'leave', onPress: onLeave },
  ];
  const video = layout.main ?? layout.body;
  const pinned = main !== null && main.key === snapshot.pinnedKey;

  return (
    <>
      <View style={[styles.header, { height: layout.topRow.height }]}>
        <DragHandle drag={drag} style={styles.handle}>
          <ConnectionDot snapshot={snapshot} />
          <Text variant="smallBold" color="textStrong" numberOfLines={1} style={styles.name}>
            {name}
          </Text>
        </DragHandle>
        <HeaderButton icon="chevronDown" label={t.floating.collapse} onPress={onCollapse} testID="call-window-collapse" />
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
        {problem ? <CallProblemCard problem={problem} engine={engine} compact onRetry={onRetry} onHide={problem.source === 'join' ? onLeave : () => engine.dismissDeviceProblems()} /> : <CallMessageLine message={message} room={video.width - 2 * theme.space.xs} compact />}
      </View>

      {theme.tablet && main?.video ? (
        <View style={[styles.over, styles.chips, side === 'right' ? { left: GRIP } : { right: GRIP }, { top: video.y + video.height - (GRIP + CHIP) / 2 }]} pointerEvents="box-none">
          <Chip icon="rotateCw" label={t.tile.rotate} onPress={() => engine.rotate(main.key)} testID="call-window-rotate" />
          {pinned ? <Chip icon="pin" label={t.tile.unpin} selected onPress={() => engine.setPinned(null)} testID="call-window-unpin" /> : null}
        </View>
      ) : null}

      {/* The card about a problem takes the whole picture of a phone's window. */}
      {problem ? null : <Grip side={side} bottom={video.y + video.height} onResize={onResize} onResizeBy={onResizeBy} />}

      <View style={[styles.bar, { height: layout.bar.height }]}>
        <CallBar items={items} size={theme.sizes.control.md} surface="bare" />
      </View>
    </>
  );
}

const ACTIVATE = [{ name: 'activate' }];
const CHIP = 36;
const GRIP = 44;
const RESIZE_STEP = 40;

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
        <View style={styles.gripPlate}>
          <View style={[styles.gripMark, side === 'right' ? styles.gripLeft : styles.gripRight]} />
        </View>
      </View>
    </GestureDetector>
  );
}

function Chip({ icon, label, selected = false, onPress, testID }: { icon: IconName; label: string; selected?: boolean; onPress: () => void; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <Glass variant="regular" flat>
      <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} hitSlop={(theme.sizes.minTouch - CHIP) / 2} onPress={onPress} style={[styles.chip, selected ? styles.chipOn : null]} testID={testID}>
        <Icon name={icon} size={theme.sizes.icon.sm} color={selected ? 'tabActiveText' : 'textStrong'} />
      </PressableScale>
    </Glass>
  );
}

function HeaderButton({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.headerButton} pressedStyle={styles.pressed} testID={testID}>
      <Icon name={icon} size={theme.sizes.icon.md} color="label" />
    </PressableScale>
  );
}

/** Collapsed: one glass capsule. It asks for no video; to leave the call it is opened first (95 §3.9.3, on purpose). */
export function CallCapsule({
  engine,
  snapshot,
  name,
  side,
  drag,
  onOpen,
  onWidth,
}: {
  engine: CallEngine;
  snapshot: CallSnapshot;
  name: string;
  /** The edge of the screen it holds on to: another name makes it longer or shorter at the other end. */
  side: WindowSide;
  drag: WindowDrag;
  onOpen: () => void;
  onWidth: (width: number) => void;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const [mic] = useDeviceItems(engine, snapshot);
  return (
    <Glass variant="regular" style={[styles.capsule, side === 'right' ? { right: 0 } : { left: 0 }]}>
      <View style={styles.capsuleRow} onLayout={(event) => onWidth(Math.ceil(event.nativeEvent.layout.width))}>
        <DragHandle drag={drag} onTap={onOpen} style={styles.capsuleHandle}>
          <ConnectionDot snapshot={snapshot} />
          <Text variant="smallBold" color="textStrong" numberOfLines={1} style={styles.capsuleName}>
            {name}
          </Text>
        </DragHandle>
        <CallControl item={mic} size={theme.sizes.control.md} plain />
        <HeaderButton icon="chevronUp" label={dict.call.floating.expand} onPress={onOpen} testID="call-window-open" />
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
  chips: { flexDirection: 'row', gap: t.space.xs },
  chip: { width: CHIP, height: CHIP, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: t.colors.tabActiveBg },
  // On one line with the round button beside it.
  grip: { position: 'absolute', width: GRIP, height: GRIP, alignItems: 'center', justifyContent: 'center' },
  // A plate of its own: a light mark would be lost on a white notebook.
  gripPlate: {
    width: t.sizes.control.xs,
    height: t.sizes.control.xs,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gripMark: { width: t.space.md, height: t.space.md, borderColor: t.colors.textStrong, borderBottomWidth: t.borders.strong },
  gripLeft: { borderLeftWidth: t.borders.strong, borderBottomLeftRadius: t.space.xxs },
  gripRight: { borderRightWidth: t.borders.strong, borderBottomRightRadius: t.space.xxs },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  capsule: { position: 'absolute', top: 0 },
  capsuleRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  // The microphone that is off is a white disc as wide as its button: without the gap it stood on the last letter of the name.
  capsuleHandle: { height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingLeft: t.space.lg, paddingRight: t.space.sm },
  capsuleName: { maxWidth: 96 },
}));
