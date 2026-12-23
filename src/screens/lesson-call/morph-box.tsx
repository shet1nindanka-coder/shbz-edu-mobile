import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import type { Rect } from './layout';

/** The one spring of the call: the page ↔ the window, a snap to the side, the own tile from place to place (~350 ms). */
export const CALL_SPRING = { damping: 30, stiffness: 300, mass: 0.9, overshootClamping: true } as const;

export type Morph = {
  x: SharedValue<number>;
  y: SharedValue<number>;
  width: SharedValue<number>;
  height: SharedValue<number>;
  /** A finger holds the box: its place is the finger's, only its size follows the layout. */
  held: SharedValue<boolean>;
};

/**
 * A box that travels to `rect` on the spring. A change of `jump` (the phone was turned, a grip is being dragged) puts it
 * there at once; so does reduced motion.
 */
export function useMorph(rect: Rect, jump: string): Morph {
  const reducedMotion = useReducedMotion();
  const { x, y, width, height } = rect;
  const morphX = useSharedValue(x);
  const morphY = useSharedValue(y);
  const morphWidth = useSharedValue(width);
  const morphHeight = useSharedValue(height);
  const held = useSharedValue(false);
  const lastJump = useRef(jump);

  useLayoutEffect(() => {
    const still = reducedMotion || lastJump.current !== jump;
    lastJump.current = jump;
    const to = (value: number) => (still ? value : withSpring(value, CALL_SPRING));
    if (!held.get()) {
      morphX.set(to(x));
      morphY.set(to(y));
    }
    morphWidth.set(to(width));
    morphHeight.set(to(height));
  }, [held, height, jump, morphHeight, morphWidth, morphX, morphY, reducedMotion, width, x, y]);

  return { x: morphX, y: morphY, width: morphWidth, height: morphHeight, held };
}

export type MorphBoxProps = {
  morph: Morph;
  /** The width the content is laid out for: that of the place the box travels to. */
  width: number;
  /** Of the place it goes to; on the way it is scaled together with the content. */
  radius?: number;
  /** The outer box: a shadow, a fill. */
  style?: StyleProp<ViewStyle>;
  pointerEvents?: ViewStyle['pointerEvents'];
  children?: ReactNode;
  /** Over the content, at its own size whatever the width of the moment is; it places itself in the box. */
  over?: ReactNode;
};

/**
 * On the way the content keeps the layout of the place it goes to and is scaled to the width of the moment; its height is
 * the real one, so what stands at the bottom edge stays there while the box grows or shrinks.
 */
export function MorphBox({ morph, width: target, radius = 0, style, pointerEvents, children, over }: MorphBoxProps) {
  const { x, y, width, height } = morph;
  const outer = useAnimatedStyle(() => ({
    width: width.get(),
    height: height.get(),
    borderRadius: target > 0 ? (radius * width.get()) / target : radius,
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
  }), [radius, target]);
  const inner = useAnimatedStyle(() => {
    const scale = target > 0 ? width.get() / target : 1;
    return { height: scale > 0 ? height.get() / scale : 0, transform: [{ scale }] };
  }, [target]);
  return (
    <Animated.View style={[TOP_LEFT, style, outer]} pointerEvents={pointerEvents}>
      <Animated.View style={[TOP_LEFT, ORIGIN, { width: target }, inner]} pointerEvents="box-none">
        {children}
      </Animated.View>
      {over}
    </Animated.View>
  );
}

const TOP_LEFT = { position: 'absolute', left: 0, top: 0 } as const;
const ORIGIN = { transformOrigin: 'top left' } as const;
