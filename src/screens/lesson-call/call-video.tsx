// The pictures of a call (docs/spec/95-sync-lesson-call.md §3.9): always whole, never cropped — the tile is the field,
// the picture keeps its own proportions inside it. `ZoomableVideo` is the large one: pinch, drag, double tap, turned by 90°.
import { View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { rotatedBox, zoomView, type CallQuality, type VideoView } from '@/domain/lesson-call-view';
import { FREE_HAND, VIDEO_ZOOM, dragMoved, pinchMoved, type Hand } from '@/domain/pinch-zoom';
import type { CallVideo } from '@/services/call';
import { makeStyles } from '@/theme';

import { fitInside, type Size } from './layout';
import { CALL_SPRING, type Morph } from './morph-box';
import type { ZoomView } from './use-zoom-view';
import { clampLeft, clampTop, snapSide, type FreeArea, type WindowSide } from './window-logic';

type VideoProps = {
  video: CallVideo;
  box: Size;
  quality: CallQuality;
  rotation?: number;
  onSize?: (shortSidePx: number) => void;
  onFrozen?: (frozen: boolean) => void;
};

/** The picture in the middle of its box, whole; a turned one is fitted lying on its side. */
export function FittedVideo({ video, box, quality, rotation = 0, onSize, onFrozen }: VideoProps) {
  const styles = useStyles();
  const { width, height } = fitInside(rotatedBox(box, rotation), video.aspect);
  const { View: Picture } = video;
  return (
    <View
      style={[
        styles.picture,
        { width, height, left: (box.width - width) / 2, top: (box.height - height) / 2, transform: rotation ? [{ rotate: `${rotation}deg` }] : undefined },
      ]}
    >
      <Picture quality={quality} onSize={onSize} onFrozen={onFrozen} />
    </View>
  );
}

/** Where a finger on the window takes it, and where it may go. */
export type WindowDrag = {
  morph: Morph;
  size: Size;
  area: FreeArea;
  /** Let go: which side it went to and how far its bottom edge is from the top of the screen. */
  onDrop: (side: WindowSide, bottomEdge: number) => void;
};

/** A finger on the header or on the picture carries the window; on release it goes to the nearer side. */
export function useWindowDragGesture(drag: WindowDrag | null, options: { blockedBy?: ZoomView | null }) {
  const reducedMotion = useReducedMotion();
  const zoomedShared = options.blockedBy?.zoomedShared;
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const speed = useSharedValue(0);
  const moving = useSharedValue(false);
  const drop = (side: WindowSide, bottomEdge: number) => drag?.onDrop(side, bottomEdge);
  const morph = drag?.morph;
  const area = drag?.area;
  const width = drag?.size.width ?? 0;
  const height = drag?.size.height ?? 0;

  return usePanGesture({
    enabled: drag !== null,
    maxPointers: 1,
    minDistance: 6,
    onActivate: () => {
      if (!morph || zoomedShared?.get()) return;
      moving.set(true);
      morph.held.set(true);
      startX.set(morph.x.get());
      startY.set(morph.y.get());
      speed.set(0);
    },
    onUpdate: (event) => {
      if (!moving.get() || !morph || !area) return;
      speed.set(event.velocityX);
      morph.x.set(clampLeft(startX.get() + event.translationX, width, area));
      morph.y.set(clampTop(startY.get() + event.translationY, height, area));
    },
    // Also a drag that was taken away (a call, Control Centre): the window never hangs in the middle.
    onFinalize: () => {
      if (!moving.get() || !morph || !area) return;
      moving.set(false);
      morph.held.set(false);
      const side = snapSide(morph.x.get(), width, speed.get(), area);
      const target = side === 'left' ? area.left : Math.max(area.left, area.right - width);
      morph.x.set(reducedMotion ? target : withSpring(target, CALL_SPRING));
      scheduleOnRN(drop, side, morph.y.get() + height);
    },
  });
}

export type ZoomableVideoProps = Omit<VideoProps, 'video'> & {
  /** Null while the camera is off: the gestures of the window stay. */
  video: CallVideo | null;
  /** Null: a small tile — the same view, without zoom and turn, so that the camera of the own one is never opened anew. */
  zoom: ZoomView | null;
  /** The window: a drag of the whole picture carries it. */
  drag?: WindowDrag | null;
  /** The window: a tap opens the page of the call. Without it two taps zoom. */
  onTap?: () => void;
};

const DOUBLE_TAP_SCALE = 2.5;

export function ZoomableVideo({ video, box, zoom, drag = null, onTap, rotation = 0, ...rest }: ZoomableVideoProps) {
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 180;
  const { width, height } = box;
  const still = useSharedValue(1);
  const none = useSharedValue(0);
  const scale = zoom?.scale ?? still;
  const x = zoom?.x ?? none;
  const y = zoom?.y ?? none;
  const hand = useSharedValue<Hand>(FREE_HAND);
  const canZoom = zoom !== null && video !== null;
  const zoomedShared = zoom?.zoomedShared;
  const settle = (nextScale: number, nextX: number, nextY: number) => zoom?.settled({ scale: nextScale, x: nextX, y: nextY });
  const tap = () => onTap?.();

  const viewNow = (): VideoView => {
    'worklet';
    return { scale: scale.get(), x: x.get(), y: y.get() };
  };
  const show = (moved: { hand: Hand; view: VideoView }) => {
    'worklet';
    hand.set(moved.hand);
    scale.set(moved.view.scale);
    x.set(moved.view.x);
    y.set(moved.view.y);
  };

  const pinched = (event: { scale: number; focalX: number; focalY: number; numberOfPointers: number }) => {
    'worklet';
    const middle = { x: event.focalX - width / 2, y: event.focalY - height / 2 };
    const moved = pinchMoved(hand.get(), viewNow(), { factor: event.scale, middle, fingers: event.numberOfPointers }, { width, height }, VIDEO_ZOOM);
    show(moved);
    zoomedShared?.set(moved.view.scale > 1.01);
  };

  const pinch = usePinchGesture({
    enabled: canZoom,
    onActivate: pinched,
    onUpdate: pinched,
    // Not `onFinalize`: that one is told of every tap, too, and would remember a picture that is still on its way.
    onDeactivate: () => {
      hand.set(FREE_HAND);
      scheduleOnRN(settle, scale.get(), x.get(), y.get());
    },
  });
  const pan = usePanGesture({
    enabled: canZoom,
    maxPointers: 2,
    onActivate: () => {
      hand.set({ pinch: hand.get().pinch, drag: null });
    },
    onUpdate: (event) => {
      if (!zoomedShared?.get()) return;
      show(dragMoved(hand.get(), viewNow(), { way: { x: event.translationX, y: event.translationY }, fingers: event.numberOfPointers }, { width, height }));
    },
    onDeactivate: () => {
      if (zoomedShared?.get()) scheduleOnRN(settle, scale.get(), x.get(), y.get());
    },
  });
  const doubleTap = useTapGesture({
    enabled: canZoom && !onTap,
    numberOfTaps: 2,
    maxDistance: 12,
    onActivate: (event) => {
      const next =
        scale.get() > 1.01
          ? { scale: 1, x: 0, y: 0 }
          : zoomView({ scale: 1, x: 0, y: 0 }, DOUBLE_TAP_SCALE, { x: event.x - width / 2, y: event.y - height / 2 }, { width, height });
      scale.set(withTiming(next.scale, { duration }));
      x.set(withTiming(next.x, { duration }));
      y.set(withTiming(next.y, { duration }));
      scheduleOnRN(settle, next.scale, next.x, next.y);
    },
  });
  const singleTap = useTapGesture({ enabled: onTap !== undefined, maxDistance: 8, onActivate: () => scheduleOnRN(tap) });
  const move = useWindowDragGesture(drag, { blockedBy: canZoom ? zoom : null });
  const gesture = useSimultaneousGestures(pinch, pan, move, singleTap, doubleTap);

  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.box, box]} collapsable={false}>
        <Animated.View style={[styles.fill, moved]}>
          {video ? <FittedVideo video={video} box={box} rotation={zoom ? rotation : 0} {...rest} /> : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles(() => ({
  box: { overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  picture: { position: 'absolute' },
}));
