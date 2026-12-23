import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/theme';

import type { GlassLensProps } from './lens-types';
import { LENS_BLUR } from './optics';

/**
 * The web build (used to check screens) has no Skia: the lens blurs what lies under it with CSS — a little in the
 * middle, more in a ring along its rim — and does not bend it.
 */
export function GlassLens({ children, box, amount, radius, style }: GlassLensProps) {
  const theme = useTheme();
  const lensStyle = useAnimatedStyle(() => {
    const { x, y, width, height } = box.get();
    return { opacity: Math.min(1, Math.max(0, amount.get())), width, height, transform: [{ translateX: x }, { translateY: y }] };
  });
  const borderRadius = radius ?? theme.radii.full;
  const ring = 'radial-gradient(farthest-side, transparent 55%, #000 100%)';
  return (
    <View style={styles.box}>
      <View style={[styles.row, style]}>{children}</View>
      <Animated.View aria-hidden style={[styles.lens, { borderRadius, backgroundColor: theme.colors.glassClear }, lensStyle]}>
        <div style={{ position: 'absolute', inset: 0, backdropFilter: `blur(${LENS_BLUR.middle * 2}px)` }} />
        <div style={{ position: 'absolute', inset: 0, backdropFilter: `blur(${LENS_BLUR.rim}px)`, maskImage: ring, WebkitMaskImage: ring }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexGrow: 1 },
  row: { flexDirection: 'row' },
  lens: { position: 'absolute', top: 0, left: 0, overflow: 'hidden', pointerEvents: 'none' },
});
