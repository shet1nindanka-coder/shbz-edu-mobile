import { useId } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Mask, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

import { absoluteFill } from './internal/layout';

export type PageGlowProps = {
  /** Kept for the callers of the previous design; every screen has the same glow now. */
  variant?: 'dashboard' | 'login';
};

/** Half of the soft lower edge of the strip under the clock: nothing of a header at rest stands so close to it. */
const STRIP_FADE = 8;

/** `rgba(r, g, b, a)` → the opaque colour and its alpha (react-native-svg stops take them separately). */
export function splitRgba(value: string): { color: string; opacity: number } {
  const match = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(value);
  if (!match) return { color: value, opacity: 1 };
  return { color: `rgb(${match[1]}, ${match[2]}, ${match[3]})`, opacity: Number(match[4]) };
}

/** The gradient of the page glow and its place at the top of a window. */
function useGlow() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const id = useId();
  const { glow } = theme.gradients;
  const spec = theme.tablet ? glow.tablet : glow.phone;
  const from = splitRgba(theme.colors.glow1);
  const mid = splitRgba(theme.colors.glow2);
  return {
    width,
    bottom: spec.cy + spec.ry,
    gradient: (
      <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%" fx="50%" fy="50%">
        <Stop offset={0} stopColor={from.color} stopOpacity={from.opacity} />
        <Stop offset={glow.midAt} stopColor={mid.color} stopOpacity={mid.opacity} />
        <Stop offset={glow.fadeAt} stopColor={mid.color} stopOpacity={0} />
      </RadialGradient>
    ),
    shape: <Rect x={width / 2 - spec.rx} y={spec.cy - spec.ry} width={spec.rx * 2} height={spec.ry * 2} fill={`url(#${id})`} />,
  };
}

/**
 * The page glow of the design: a soft sky → mint radial gradient behind the top of every screen
 * (`radial-gradient(420px 240px at 50% -70px, glow1, glow2 48%, transparent 72%)`; wider on a tablet).
 * Purely decorative; put it first inside a screen so the content paints over it.
 */
export function PageGlow(_: PageGlowProps) {
  const { width, bottom, gradient, shape } = useGlow();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[absoluteFill, { pointerEvents: 'none' }]}>
      <Svg width={width} height={bottom}>
        <Defs>{gradient}</Defs>
        {shape}
      </Svg>
    </View>
  );
}

/**
 * The strip under the clock: the page itself once more (its colour and its glow at the same place), drawn over the
 * scrolled content. At rest it cannot be seen; what is scrolled up dissolves at its lower edge, like under a bar of
 * iOS 26, instead of being cut by a ruler.
 */
export function StatusStrip({ height, testID }: { height: number; testID?: string }) {
  const theme = useTheme();
  const { width, gradient, shape } = useGlow();
  const maskId = useId();
  const fadeId = useId();
  const box = height + STRIP_FADE;
  const from = Math.max(0, height - STRIP_FADE) / box;
  const at = (part: number) => from + (1 - from) * part;
  return (
    <View testID={testID} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: box, pointerEvents: 'none' }}>
      <Svg width={width} height={box}>
        <Defs>
          {gradient}
          <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset={from} stopColor="#fff" stopOpacity={1} />
            <Stop offset={at(0.35)} stopColor="#fff" stopOpacity={0.8} />
            <Stop offset={at(0.65)} stopColor="#fff" stopOpacity={0.2} />
            <Stop offset={1} stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
          <Mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={box}>
            <Rect width={width} height={box} fill={`url(#${fadeId})`} />
          </Mask>
        </Defs>
        <G mask={`url(#${maskId})`}>
          <Rect width={width} height={box} fill={theme.colors.pageBg} />
          {shape}
        </G>
      </Svg>
    </View>
  );
}
