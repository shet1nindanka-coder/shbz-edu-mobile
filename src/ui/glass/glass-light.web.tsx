import { useState } from 'react';
import { useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PRESS_GLOW_RADIUS, RIM_WIDTH } from './optics';

export type GlassLightProps = {
  width: number;
  height: number;
  radius: number;
  shine: number;
  edgeColor: string;
  dispersion: number;
  pressX: SharedValue<number>;
  pressY: SharedValue<number>;
  pressAmount: SharedValue<number>;
};

/**
 * The web build (used to check screens) has no Skia: the same light is drawn by CSS — the rim as inset
 * shadows lit from the upper left and its echo from the lower right, the edge line, and the glow under the
 * pointer as a radial gradient.
 */
export function GlassLight({ radius, shine, edgeColor, dispersion, pressX, pressY, pressAmount }: GlassLightProps) {
  const [press, setPress] = useState({ x: 0, y: 0, amount: 0 });
  useAnimatedReaction(
    () => ({ x: pressX.get(), y: pressY.get(), amount: pressAmount.get() }),
    (next) => scheduleOnRN(setPress, next),
  );
  const rim = `rgba(255, 255, 255, ${shine})`;
  const split = Math.min(0.1, dispersion * 0.04);
  const shadows = [
    `inset ${RIM_WIDTH}px ${RIM_WIDTH}px 0 -0.2px ${rim}`,
    `inset -${RIM_WIDTH}px -${RIM_WIDTH}px 0 -0.2px ${rim}`,
    `inset 0 0 0 0.5px ${edgeColor}`,
    `inset 0 0 12px 0 rgba(255, 120, 160, ${split})`,
  ].join(', ');
  const glow =
    press.amount > 0
      ? `radial-gradient(circle ${PRESS_GLOW_RADIUS}px at ${press.x}px ${press.y}px, rgba(255,255,255,${0.2 * press.amount}), rgba(255,255,255,${0.07 * press.amount}) 55%, transparent)`
      : 'none';
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: radius,
        boxShadow: shadows,
        backgroundImage: glow,
        pointerEvents: 'none',
      }}
    />
  );
}
