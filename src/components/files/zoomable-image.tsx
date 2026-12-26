// A fitted image with pinch-zoom, pan and double-tap (docs/spec/09-data-i18n-math.md §5.2: "full-screen
// modal with pinch-zoom / pan"). Gestures run on the UI thread (gesture-handler + reanimated); the parent
// pager is told when the picture is zoomed so it can stop paging.
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { FREE_HAND, dragMoved, holdEdges, pinchMoved, turnedView, type Hand, type ZoomLimits } from '@/domain/pinch-zoom';
import { makeStyles } from '@/theme';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** How far a pinch may overshoot the limits before it springs back. */
const RUBBER = 0.75;
const SETTLE_MS = 180;

function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

/** How far the picture may go while the fingers hold it. */
const UNDER_FINGERS: ZoomLimits = { min: RUBBER, max: MAX_SCALE / RUBBER };
const AT_REST: ZoomLimits = { min: 1, max: MAX_SCALE };
/** From here on the picture counts as zoomed. */
const ZOOMED_FROM = 1.01;

export type ZoomableImageProps = {
  source: { uri: string; headers?: Record<string, string> };
  accessibilityLabel: string;
  /** False for a page that is not on screen: its zoom resets, so it is fitted again when swiped back. */
  active?: boolean;
  /** Fired when the picture enters or leaves the zoomed state. */
  onZoomChange?: (zoomed: boolean) => void;
  onLoad?: () => void;
  onError?: () => void;
};

export function ZoomableImage({
  source,
  accessibilityLabel,
  active = true,
  onZoomChange,
  onLoad,
  onError,
}: ZoomableImageProps) {
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : SETTLE_MS;

  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const hand = useSharedValue<Hand>(FREE_HAND);
  const zoomed = useSharedValue(false);

  const reportZoom = (value: boolean) => onZoomChange?.(value);

  // The picture's own size: how it is fitted into a window is known only with it.
  const picture = useRef<{ width: number; height: number } | null>(null);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
    const before = { width: width.get(), height: height.get() };
    const after = { width: nextWidth, height: nextHeight };
    if (before.width === after.width && before.height === after.height) return;
    width.set(after.width);
    height.set(after.height);
    // Turned with a line of the notebook in the middle, the tablet shows that very line.
    if (scale.get() <= ZOOMED_FROM) return;
    const view = turnedView({ scale: scale.get(), x: translateX.get(), y: translateY.get() }, picture.current, before, after, AT_REST);
    hand.set(FREE_HAND);
    scale.set(view.scale);
    translateX.set(view.x);
    translateY.set(view.y);
    const isZoomed = view.scale > ZOOMED_FROM;
    if (zoomed.get() === isZoomed) return;
    zoomed.set(isZoomed);
    reportZoom(isZoomed);
  };

  useEffect(() => {
    if (active) return;
    scale.set(1);
    translateX.set(0);
    translateY.set(0);
    zoomed.set(false);
  }, [active, scale, translateX, translateY, zoomed]);

  const show = (moved: ReturnType<typeof dragMoved>) => {
    'worklet';
    hand.set(moved.hand);
    scale.set(moved.view.scale);
    translateX.set(moved.view.x);
    translateY.set(moved.view.y);
  };

  const pinched = (event: { scale: number; focalX: number; focalY: number; numberOfPointers: number }) => {
    'worklet';
    const box = { width: width.get(), height: height.get() };
    const middle = { x: event.focalX - box.width / 2, y: event.focalY - box.height / 2 };
    const view = { scale: scale.get(), x: translateX.get(), y: translateY.get() };
    show(pinchMoved(hand.get(), view, { factor: event.scale, middle, fingers: event.numberOfPointers }, box, UNDER_FINGERS));
  };

  const pinch = usePinchGesture({
    onActivate: pinched,
    onUpdate: pinched,
    onDeactivate: () => {
      hand.set(FREE_HAND);
      const target = clamp(scale.get(), 1, MAX_SCALE);
      const isZoomed = target > ZOOMED_FROM;
      // Back from past the limit, the middle of what is seen stays in the middle.
      const back = target / scale.get();
      const settled = holdEdges({ scale: target, x: translateX.get() * back, y: translateY.get() * back }, { width: width.get(), height: height.get() });
      scale.set(withTiming(target, { duration }));
      translateX.set(withTiming(settled.x, { duration }));
      translateY.set(withTiming(settled.y, { duration }));
      if (zoomed.get() !== isZoomed) {
        zoomed.set(isZoomed);
        scheduleOnRN(reportZoom, isZoomed);
      }
    },
  });

  // One-finger pan belongs to the pager while the picture is fitted, and to the picture once zoomed.
  const pan = usePanGesture({
    enabled: zoomed,
    maxPointers: 2,
    onActivate: () => {
      hand.set({ pinch: hand.get().pinch, drag: null });
    },
    onUpdate: (event) => {
      const view = { scale: scale.get(), x: translateX.get(), y: translateY.get() };
      const way = { x: event.translationX, y: event.translationY };
      show(dragMoved(hand.get(), view, { way, fingers: event.numberOfPointers }, { width: width.get(), height: height.get() }));
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (event) => {
      if (scale.get() > ZOOMED_FROM) {
        scale.set(withTiming(1, { duration }));
        translateX.set(withTiming(0, { duration }));
        translateY.set(withTiming(0, { duration }));
        zoomed.set(false);
        scheduleOnRN(reportZoom, false);
        return;
      }
      // Zoom towards the tapped point.
      const box = { width: width.get(), height: height.get() };
      const aside = DOUBLE_TAP_SCALE - 1;
      const next = holdEdges({ scale: DOUBLE_TAP_SCALE, x: (box.width / 2 - event.x) * aside, y: (box.height / 2 - event.y) * aside }, box);
      scale.set(withTiming(next.scale, { duration }));
      translateX.set(withTiming(next.x, { duration }));
      translateY.set(withTiming(next.y, { duration }));
      zoomed.set(true);
      scheduleOnRN(reportZoom, true);
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }, { translateY: translateY.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.viewport} onLayout={onLayout}>
        <Animated.View style={[styles.content, animatedStyle]}>
          <Image
            source={source}
            contentFit="contain"
            transition={150}
            accessibilityRole="image"
            accessibilityLabel={accessibilityLabel}
            onLoad={(event) => {
              picture.current = { width: event.source.width, height: event.source.height };
              onLoad?.();
            }}
            onError={onError}
            style={styles.image}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles(() => ({
  viewport: { flex: 1, overflow: 'hidden' },
  content: { flex: 1 },
  image: { flex: 1 },
}));
