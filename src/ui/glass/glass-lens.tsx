import {
  Canvas,
  Fill,
  ImageShader,
  Shader,
  Skia,
  TileMode,
  makeImageFromView,
  type SkImage,
} from '@shopify/react-native-skia';
import { useCallback, useEffect, useRef, useState, type Component, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { toVec4 } from './color-vec';
import type { GlassLensProps } from './lens-types';
import { GLASS_LENS_SKSL, LENS_BLUR_LEVELS, LENS_MARGIN, rimShine } from './optics';
import { useReduceTransparency } from './system';

/** Compiled once for the whole app; `null` only if the device's Skia rejects it (the content then stays plain). */
const effect = Skia.RuntimeEffect.Make(GLASS_LENS_SKSL);

/** The content has settled this long after a change: entrance and press animations are over. */
const SETTLE_MS = 450;
/** Below this the lens lies still: the views themselves are shown. */
const AT_REST = 0.01;
/** Not 0: iOS gives no touches to a view whose opacity is under 0.01, and a second tap must still land. */
const HIDDEN = 0.012;

type Picture = { key: string; sharp: SkImage; soft: readonly SkImage[] };

function blurred(image: SkImage, sigma: number): SkImage | null {
  const surface = Skia.Surface.Make(image.width(), image.height());
  if (!surface) return null;
  const paint = Skia.Paint();
  paint.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Decal, null));
  surface.getCanvas().drawImage(image, 0, 0, paint);
  surface.flush();
  return surface.makeImageSnapshot();
}

/**
 * Liquid glass carried OVER icons and labels (docs/design/glass-over-paper.md §2): under the lens they are bent,
 * magnified and blurred — more towards its rim, more the faster it moves — as under the lens of iOS 26's tab bar.
 *
 * The system's own glass cannot do it here: `expo-glass-effect` nests a glass inside the dock's glass, and glass
 * does not refract glass. So while the lens is carried a Skia shader redraws the content from a picture of it,
 * on iOS 26, older iOS and Android alike; at rest the views themselves are on screen. Until the picture exists
 * (or if it cannot be taken) the views simply stay.
 */
export function GlassLens({
  children,
  box,
  amount,
  speed,
  radius,
  ink,
  idleInk,
  contentKey,
  capture = 'idle',
  style,
}: GlassLensProps) {
  const theme = useTheme();
  const reduceTransparency = useReduceTransparency();
  const { fontScale } = useWindowDimensions();
  const content = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [picture, setPicture] = useState<Picture | null>(null);
  /** The shader's canvas is up and has the current picture. */
  const drawn = useSharedValue(false);
  const enabled = effect !== null && !reduceTransparency && size.width > 0;
  const key = `${contentKey}|${size.width}x${size.height}|${fontScale}|${theme.dark}`;
  const latestKey = useRef(key);
  useEffect(() => {
    latestKey.current = key;
  }, [key]);

  const take = useCallback(async () => {
    try {
      // Skia's types still name the class components of the old architecture; at run time it takes any host view.
      const sharp = await makeImageFromView(content as unknown as RefObject<Component | null>);
      if (!sharp || latestKey.current !== key) return;
      const scale = sharp.width() / size.width;
      const soft = LENS_BLUR_LEVELS.map((level) => blurred(sharp, level * scale));
      if (soft.some((copy) => copy === null)) return;
      setPicture({ key, sharp, soft: soft as SkImage[] });
    } catch {
      // No picture (the view has just left the screen): the content stays plain under the lens.
    }
  }, [key, size.width]);

  useEffect(() => {
    if (!enabled || capture !== 'idle') return;
    let timer: ReturnType<typeof setTimeout>;
    const settle = () => {
      timer = setTimeout(() => {
        // Not while the lens is carried: an item under a finger is pressed in.
        if (amount.get() > AT_REST) settle();
        else void take();
      }, SETTLE_MS);
    };
    settle();
    return () => clearTimeout(timer);
  }, [enabled, capture, take, amount]);

  const current = enabled && picture?.key === key ? picture : null;
  useEffect(() => {
    if (!current) {
      drawn.set(false);
      return;
    }
    // Two frames for the canvas to draw the new picture before the views give way to it.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => drawn.set(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [current, drawn]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  };

  const inkVec = toVec4(ink);
  const idleVec = toVec4(idleInk);
  const fill = toVec4(theme.colors.lensFill);
  const edge = toVec4(theme.colors.glassEdge);
  const shine = rimShine(theme.dark);
  const corner = radius ?? theme.radii.full;
  const uniforms = useDerivedValue(() => {
    const { x, y, width, height } = box.get();
    return {
      center: [LENS_MARGIN + x + width / 2, LENS_MARGIN + y + height / 2],
      halfSize: [Math.max(0, width / 2), Math.max(0, height / 2)],
      radius: corner,
      amount: Math.min(1, Math.max(0, amount.get())),
      speed: speed ? Math.min(1, Math.max(0, speed.get())) : 0,
      shine,
      edge,
      fill,
      ink: inkVec,
      idle: idleVec,
    };
  });

  const viewsStyle = useAnimatedStyle(() => ({ opacity: drawn.get() && amount.get() > AT_REST ? HIDDEN : 1 }));
  const canvasStyle = useAnimatedStyle(() => ({ opacity: drawn.get() && amount.get() > AT_REST ? 1 : 0 }));

  const rect = { x: LENS_MARGIN, y: LENS_MARGIN, width: size.width, height: size.height };
  const layer = (image: SkImage) => <ImageShader image={image} rect={rect} fit="fill" tx="decal" ty="decal" />;

  return (
    <View style={styles.box} onTouchStart={capture === 'touch' && enabled ? () => void take() : undefined}>
      <Animated.View style={viewsStyle}>
        <View ref={content} collapsable={false} onLayout={onLayout} style={[styles.row, style]}>
          {children}
        </View>
      </Animated.View>
      {current && effect ? (
        <Animated.View style={[styles.canvas, canvasStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Canvas style={styles.fill}>
            <Fill>
              <Shader source={effect} uniforms={uniforms}>
                {layer(current.sharp)}
                {layer(current.soft[0])}
                {layer(current.soft[1])}
              </Shader>
            </Fill>
          </Canvas>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexGrow: 1 },
  row: { flexDirection: 'row' },
  canvas: { position: 'absolute', top: -LENS_MARGIN, left: -LENS_MARGIN, right: -LENS_MARGIN, bottom: -LENS_MARGIN, pointerEvents: 'none' },
  fill: { flex: 1 },
});
