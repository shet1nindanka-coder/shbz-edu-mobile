import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, View, type GestureResponderEvent, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { makeStyles, useTheme, type Theme } from '@/theme';

import { absoluteFill } from '../internal/layout';
import { useGlassBackdrop } from './backdrop';
import { GlassLight } from './glass-light';
import { PRESS_SPRING, RELEASE_SPRING, dragStretch, pressScale, rimShine } from './optics';
import { systemLiquidGlass, useReduceTransparency } from './system';

/**
 * Which glass it is (Glisse / SwiftUI): left out — the glass controls are made of (the dock, header
 * buttons); `regular` frosts what is behind it so anything on it reads; `clear` lets it through, for bold
 * content over a busy backdrop; `surface` is the heavier glass of sheets, dialogs and menus.
 */
export type GlassVariant = 'regular' | 'clear' | 'surface';

export type GlassProps = {
  variant?: GlassVariant;
  /** Answers a press as a control's glass does: lit under the finger, grown, and it flexes after a drag. */
  interactive?: boolean;
  /** A colour that tints the glass and still shows what is behind it. */
  tint?: string;
  /** Corner radius; default: a capsule / circle. */
  radius?: number;
  /** Drop the glass's own shadow (the caller draws one, or the glass lies on other glass). */
  flat?: boolean;
  /**
   * Lights the glass from outside, 0 – 1, as a held finger does (the dock's lens while it is carried).
   * Interactive glass lights itself.
   */
  lit?: SharedValue<number>;
  /** Layout of the outer box (size, position). The outer box carries the shadow and the press scale. */
  style?: StyleProp<ViewStyle>;
  /** Layout of the content box (padding, flex direction). */
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
  children?: ReactNode;
};

/** How much a variant frosts (expo-blur intensity) and what it is filled with. */
function material(theme: Theme, variant: GlassVariant | undefined) {
  const c = theme.colors;
  switch (variant) {
    case 'clear':
      return { blur: 14, fill: c.glassClear, solid: c.glassClear, pressed: c.glassClear };
    case 'surface':
      return { blur: 72, fill: c.glassSurface, solid: c.cardBg, pressed: c.glassSurface };
    case 'regular':
      return { blur: 60, fill: c.glass, solid: c.glassSolid, pressed: c.glassPressed };
    default:
      return { blur: 48, fill: c.glass, solid: c.glassSolid, pressed: c.glassPressed };
  }
}

/**
 * Liquid glass (docs/design/glass-over-paper.md §2), after Glisse — Apple's Liquid Glass for the web.
 *
 * - **iOS 26+**: the system's own Liquid Glass (`expo-glass-effect`): it bends, frosts and lights what is
 *   behind it, and answers a press natively.
 * - **Elsewhere**: a frost (`expo-blur`; on Android only over the screens' blur target, i.e. for the dock)
 *   under the glass's own light drawn by a Skia shader — Glisse's lit rim, edge line, bevel glow and the
 *   light under a finger — and Glisse's touch feel: grown by 15 pt, stretched along a drag, sprung back.
 *   It cannot bend the views behind it: RN gives a shader no access to them.
 * - «Reduce transparency» — a near-opaque fill.
 *
 * Glass is for navigation and controls only: the dock, header buttons, sheets and menus, the thumbs of
 * the switch and the segmented control. Never for cards or list rows — the «paper» stays paper.
 */
export function Glass({ variant, interactive = false, tint, radius, flat = false, lit, style, contentStyle, testID, children }: GlassProps) {
  const theme = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const backdrop = useGlassBackdrop();
  const borderRadius = radius ?? theme.radii.full;
  const shadow = flat ? null : variant === 'surface' ? theme.shadows.popover : theme.shadows.glass;

  const ref = useRef<ComponentRef<typeof Animated.View>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const origin = useRef({ x: 0, y: 0 });
  const start = useRef({ x: 0, y: 0 });
  const pressX = useSharedValue(0);
  const pressY = useSharedValue(0);
  const ownPress = useSharedValue(0);
  const pressAmount = lit ?? ownPress;
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);

  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: scaleX.get() }, { scaleY: scaleY.get() }] }));
  const pressedFill = useAnimatedStyle(() => ({ opacity: pressAmount.get() }));

  if (systemLiquidGlass() && !reduceTransparency) {
    return (
      <GlassView
        testID={testID}
        glassEffectStyle={variant === 'clear' ? 'clear' : 'regular'}
        isInteractive={interactive}
        tintColor={tint}
        colorScheme={theme.dark ? 'dark' : 'light'}
        style={[{ borderRadius, overflow: 'hidden' }, style]}
      >
        <View style={contentStyle}>{children}</View>
      </GlassView>
    );
  }

  const m = material(theme, variant);
  // iOS and web blur anywhere; Android only what lies in the screens' blur target, from outside it.
  const androidBlur = Platform.OS === 'android' && backdrop !== null && !backdrop.inside && variant !== 'surface';
  const blurs = !reduceTransparency && (Platform.OS !== 'android' || androidBlur);
  const lightOn = !reduceTransparency;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };

  const touchAt = (event: GestureResponderEvent) => {
    pressX.set(event.nativeEvent.pageX - origin.current.x);
    pressY.set(event.nativeEvent.pageY - origin.current.y);
  };
  const onTouchStart = (event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    start.current = { x: pageX, y: pageY };
    ref.current?.measure((_x, _y, _w, _h, left, top) => {
      origin.current = { x: left, y: top };
      pressX.set(pageX - left);
      pressY.set(pageY - top);
    });
    ownPress.set(withTiming(1, { duration: 90 }));
    if (!reducedMotion) {
      const grown = pressScale(size.width, size.height);
      scaleX.set(withSpring(grown, PRESS_SPRING));
      scaleY.set(withSpring(grown, PRESS_SPRING));
    }
  };
  const onTouchMove = (event: GestureResponderEvent) => {
    touchAt(event);
    if (reducedMotion) return;
    const grown = pressScale(size.width, size.height);
    const [sx, sy] = dragStretch(event.nativeEvent.pageX - start.current.x, event.nativeEvent.pageY - start.current.y, size.height);
    scaleX.set(withSpring(grown * sx, PRESS_SPRING));
    scaleY.set(withSpring(grown * sy, PRESS_SPRING));
  };
  const onTouchEnd = () => {
    ownPress.set(withTiming(0, { duration: 220 }));
    scaleX.set(reducedMotion ? 1 : withSpring(1, RELEASE_SPRING));
    scaleY.set(reducedMotion ? 1 : withSpring(1, RELEASE_SPRING));
  };
  const touch = interactive
    ? { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd }
    : null;

  return (
    <Animated.View ref={ref} testID={testID} onLayout={onLayout} style={[shadow, { borderRadius }, style, interactive ? pressStyle : null]} {...touch}>
      <View style={[styles.clip, { borderRadius, backgroundColor: blurs ? 'transparent' : m.solid }]}>
        {blurs ? (
          <BlurView
            intensity={m.blur}
            tint={theme.dark ? 'dark' : 'light'}
            blurMethod={androidBlur ? 'dimezisBlurViewSdk31Plus' : undefined}
            blurTarget={androidBlur ? backdrop?.target : undefined}
            style={absoluteFill}
          />
        ) : null}
        {blurs ? <View style={[absoluteFill, { backgroundColor: m.fill }]} /> : null}
        {interactive || lit ? <Animated.View style={[absoluteFill, { backgroundColor: m.pressed }, pressedFill]} /> : null}
        {tint ? <View style={[absoluteFill, { backgroundColor: tint, opacity: variant === 'clear' ? 0.25 : 0.35 }]} /> : null}
        {lightOn ? (
          <GlassLight
            width={size.width}
            height={size.height}
            radius={borderRadius}
            shine={rimShine(theme.dark)}
            edgeColor={theme.colors.glassEdge}
            dispersion={variant === 'clear' ? 1.4 : 0.6}
            pressX={pressX}
            pressY={pressY}
            pressAmount={pressAmount}
          />
        ) : (
          <View style={[absoluteFill, styles.rim, { borderRadius }]} />
        )}
      </View>
      <View style={contentStyle}>{children}</View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  // The frost and the light are clipped to the shape; the shadow stays on the outer box (a clipping view
  // would cut its own shadow on iOS).
  clip: { ...absoluteFill, overflow: 'hidden' },
  rim: { borderWidth: t.borders.hairline, borderColor: t.colors.glassLine, pointerEvents: 'none' },
}));
