import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { processColor } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { absoluteFill } from '../internal/layout';
import { GLASS_LIGHT_SKSL, PRESS_GLOW_RADIUS, bevelWidth } from './optics';

/** Compiled once for the whole app; `null` only if the device's Skia rejects it (the glass then has no light). */
const effect = Skia.RuntimeEffect.Make(GLASS_LIGHT_SKSL);

export type GlassLightProps = {
  width: number;
  height: number;
  radius: number;
  /** How bright the rim is (`rimShine`). */
  shine: number;
  /** The 0.5 pt edge line's colour (`theme.colors.glassEdge`). */
  edgeColor: string;
  /** How far the colours split at the bevel, 0 – 2 (Glisse's «Dispersion»). */
  dispersion: number;
  /** Where the finger is, in pt from the glass's corner, and how lit it is (0 – 1). */
  pressX: SharedValue<number>;
  pressY: SharedValue<number>;
  pressAmount: SharedValue<number>;
};

/** `processColor` gives 0xAARRGGBB on every native platform; the shader wants 0 – 1 channels. */
function toVec4(color: string): [number, number, number, number] {
  const value = processColor(color);
  if (typeof value !== 'number') return [0, 0, 0, 0];
  const n = value >>> 0;
  return [((n >> 16) & 0xff) / 255, ((n >> 8) & 0xff) / 255, (n & 0xff) / 255, ((n >>> 24) & 0xff) / 255];
}

/**
 * The glass's own light, drawn by a Skia shader over its frost (native, where the system has no Liquid
 * Glass): the lit rim, the edge line, the glow inside the lit sides, the split of colour at the bevel and
 * the light under a finger. React Native cannot hand the views behind the glass to a shader, so the
 * glass lights and frosts what is behind it but does not bend it.
 */
export function GlassLight({ width, height, radius, shine, edgeColor, dispersion, pressX, pressY, pressAmount }: GlassLightProps) {
  const edge = toVec4(edgeColor);
  const bevel = bevelWidth(width, height);
  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    radius,
    shine,
    edge,
    bevel,
    dispersion,
    press: [pressX.get(), pressY.get()],
    pressAmount: pressAmount.get(),
    pressRadius: PRESS_GLOW_RADIUS,
  }));
  if (!effect || width <= 0 || height <= 0) return null;
  return (
    <Canvas style={[absoluteFill, { pointerEvents: 'none' }]}>
      <Fill>
        <Shader source={effect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
