import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useId } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, G, Mask, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';

import { absoluteFill } from './internal/layout';
import MARK from './internal/launch-mark.json';
import { Logo } from './logo';
import { splitRgba } from './page-glow';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The graph under the mark: y = K·x², its vertex this far below the centre of the tile (pt). */
const CURVE_K = 0.0078;
const VERTEX_BELOW = MARK.tile / 2 + 32;
/** The notebook's squares. */
const GRID = 26;
/** The point on the graph: how far it rolls from the vertex, how long one roll there and back takes. */
const ROLL = 104;
const ROLL_MS = 2200;
const POINT = 12;
const TURN = Math.PI * 2;

export type LaunchArtProps = {
  /** The wordmark needs the app's font: false until it is loaded. */
  wordmark?: boolean;
  /** 0 → 1: the picture gives way to the app (`LaunchCurtain`). */
  leaving?: SharedValue<number>;
};

/** Half of the graph from its vertex up to `reach` pt aside, as a quadratic Bézier (exact for a parabola). */
function halfCurve(cx: number, vy: number, reach: number): { d: string; length: number } {
  const x = cx + reach;
  const y = vy - CURVE_K * reach * reach;
  // Arc length of y = K·x² from 0 to `reach`.
  const u = 2 * CURVE_K * reach;
  const length = (u * Math.sqrt(1 + u * u) + Math.asinh(u)) / (4 * CURVE_K);
  return { d: `M ${cx} ${vy} Q ${cx + reach / 2} ${vy} ${x} ${y}`, length: Math.ceil(length) };
}

/**
 * The picture of the launch screen (docs/design/glass-over-paper.md §7 «Экран загрузки»): a sheet of squared
 * paper with the page's light over it, a parabola that draws itself, and the mark — «Ш» on a tile of glass —
 * lying in its bowl. The point rolling along the graph is the progress indicator: under the mark it pushes the
 * three strokes of «Ш» up one after another. The tile sits at the very centre of the window, where the native
 * splash shows the same tile, so one turns into the other without a jump.
 */
export function LaunchArt({ wordmark = true, leaving }: LaunchArtProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const id = useId();

  const cx = width / 2;
  const cy = height / 2;
  const vy = cy + VERTEX_BELOW;
  const reach = Math.max(width / 2 + 24, 220);
  const right = halfCurve(cx, vy, reach);

  /** 0 → 1: light, paper and graph come in around the tile of the native splash. */
  const entered = useSharedValue(reducedMotion ? 1 : 0);
  const drawn = useSharedValue(reducedMotion ? 1 : 0);
  const phase = useSharedValue(0);
  const drift = useSharedValue(0);
  const named = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    entered.set(withTiming(1, { duration: 420 }));
    drawn.set(withDelay(60, withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) })));
    phase.set(withDelay(380, withRepeat(withTiming(1, { duration: ROLL_MS, easing: Easing.linear }), -1)));
    drift.set(withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => {
      cancelAnimation(phase);
      cancelAnimation(drift);
    };
  }, [reducedMotion, entered, drawn, phase, drift]);
  useEffect(() => {
    if (wordmark) named.set(withTiming(1, { duration: reducedMotion ? 0 : 320 }));
  }, [wordmark, reducedMotion, named]);

  const paperStyle = useAnimatedStyle(() => ({ opacity: entered.get() }));
  const skyStyle = useAnimatedStyle(() => ({ opacity: entered.get(), transform: [{ translateX: -24 + drift.get() * 60 }, { translateY: -10 + drift.get() * 26 }] }));
  const mintStyle = useAnimatedStyle(() => ({ opacity: entered.get(), transform: [{ translateX: 24 - drift.get() * 60 }, { translateY: 14 - drift.get() * 34 }] }));
  const curveProps = useAnimatedProps(() => ({ strokeDashoffset: right.length * (1 - drawn.get()) }));
  /** The point appears once the graph has passed it; until then «Ш» stands still, as on the native splash. */
  const awake = useDerivedValue(() => (reducedMotion ? 0 : Math.min(1, Math.max(0, drawn.get() * 4 - 2.6))));
  const pointStyle = useAnimatedStyle(() => {
    const x = Math.sin(phase.get() * TURN) * ROLL;
    return {
      opacity: awake.get(),
      transform: [{ translateX: cx + x - POINT / 2 }, { translateY: vy - CURVE_K * x * x - POINT / 2 }],
    };
  });
  // The name goes first: two lines of large text fading through each other read as a smear.
  const nameStyle = useAnimatedStyle(() => ({
    opacity: named.get() * Math.max(0, 1 - 2.5 * (leaving?.get() ?? 0)),
    transform: [{ translateY: (1 - named.get()) * 8 }],
  }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (leaving?.get() ?? 0) * 0.16 }] }));

  const sky = splitRgba(theme.colors.glow1);
  const mint = splitRgba(theme.colors.glow2);
  const blob = Math.max(width, 480) * 1.25;
  const line = splitRgba(theme.colors.launchGrid);

  const light = (name: string, color: string, opacity: number) => (
    <Svg width={blob} height={blob}>
      <Defs>
        <RadialGradient id={`${id}${name}`} cx="50%" cy="50%" r="50%">
          <Stop offset={0} stopColor={color} stopOpacity={opacity} />
          <Stop offset={0.45} stopColor={color} stopOpacity={opacity * 0.45} />
          <Stop offset={1} stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={blob} height={blob} fill={`url(#${id}${name})`} />
    </Svg>
  );

  return (
    <View style={styles.root} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.free, { left: -blob * 0.45, top: -blob * 0.5 }, skyStyle]}>{light('s', sky.color, theme.dark ? 0.3 : 0.5)}</Animated.View>
      <Animated.View style={[styles.free, { left: width - blob * 0.6, top: height - blob * 0.62 }, mintStyle]}>{light('m', mint.color, theme.dark ? 0.2 : 0.42)}</Animated.View>

      <Animated.View style={[absoluteFill, paperStyle]}>
        <Svg width={width} height={height}>
          <Defs>
            {/* The squares meet at the vertex: the graph stands on the grid as on squared paper. */}
            <Pattern id={`${id}g`} width={GRID} height={GRID} patternUnits="userSpaceOnUse" x={cx % GRID} y={vy % GRID}>
              <Path d={`M ${GRID} 0 H 0 V ${GRID}`} stroke={line.color} strokeOpacity={line.opacity} strokeWidth={1} fill="none" />
            </Pattern>
            <RadialGradient id={`${id}f`} cx={cx} cy={cy} rx={Math.max(230, width * 0.62)} ry={Math.max(300, height * 0.46)} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor="#fff" stopOpacity={1} />
              <Stop offset={0.45} stopColor="#fff" stopOpacity={0.75} />
              <Stop offset={1} stopColor="#fff" stopOpacity={0} />
            </RadialGradient>
            <Mask id={`${id}k`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
              <Rect width={width} height={height} fill={`url(#${id}f)`} />
            </Mask>
          </Defs>
          <G mask={`url(#${id}k)`}>
            <Rect width={width} height={height} fill={`url(#${id}g)`} />
          </G>
          <AnimatedPath animatedProps={curveProps} d={right.d} stroke={theme.gradients.accent.colors[1]} strokeWidth={3} strokeLinecap="round" strokeDasharray={[right.length, right.length]} fill="none" />
          <G transform={`matrix(-1 0 0 1 ${2 * cx} 0)`}>
            <AnimatedPath animatedProps={curveProps} d={right.d} stroke={theme.gradients.accent.colors[0]} strokeWidth={3} strokeLinecap="round" strokeDasharray={[right.length, right.length]} fill="none" />
          </G>
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.point, pointStyle]}>
        <LinearGradient colors={theme.gradients.accent.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pointFill} />
      </Animated.View>

      <Animated.View style={[styles.tile, theme.shadows.lens, { left: cx - MARK.tile / 2, top: cy - MARK.tile / 2 }, markStyle]}>
        <LaunchMark phase={phase} awake={awake} />
      </Animated.View>

      <Animated.View style={[styles.name, { top: vy + 36 }, nameStyle]}>{wordmark ? <Logo size={30} /> : null}</Animated.View>
    </View>
  );
}

type StrokeMotion = { phase: SharedValue<number>; awake: SharedValue<number> };

const STROKES = [0, 1, 2] as const;
const GAP = (MARK.glyph.width - 3 * MARK.glyph.stem) / 2;
/** How far a stroke is pushed when the point passes under it, as a share of its height. */
const PUSH = 0.42;

/** «Ш» on a tile of glass. `scripts/build-icons.mjs` draws the same mark for the native splash. */
function LaunchMark({ phase, awake }: StrokeMotion) {
  const theme = useTheme();
  const styles = useStyles();
  const [from, to] = theme.gradients.accent.colors;
  return (
    <View style={styles.glass}>
      <LinearGradient colors={[theme.colors.lensTop, theme.colors.lensBottom]} style={absoluteFill} />
      <View style={styles.rim} />
      <View style={styles.glyph}>
        {STROKES.map((index) => (
          <Stroke key={index} index={index} phase={phase} awake={awake} />
        ))}
        <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.base} />
      </View>
    </View>
  );
}

function Stroke({ index, phase, awake }: StrokeMotion & { index: number }) {
  const theme = useTheme();
  const styles = useStyles();
  const [from, to] = theme.gradients.accent.colors;
  const left = index * (MARK.glyph.stem + GAP);
  const at = left + MARK.glyph.stem / 2 - MARK.glyph.width / 2;
  const room = MARK.glyph.height - MARK.glyph.base;
  const style = useAnimatedStyle(() => {
    // The strokes stand full while the point is far, dip as it comes near and spring up behind it.
    const x = Math.sin(phase.get() * TURN) * ROLL;
    const near = Math.exp(-(((x - at * 1.5) / 26) ** 2));
    return { transform: [{ translateY: near * room * PUSH * awake.get() }] };
  });
  return (
    <View style={[styles.strokeRoom, { left }]}>
      <Animated.View style={[styles.stroke, style]}>
        {/* Each stroke shows its own part of one gradient that runs across the whole letter. */}
        <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.strokeFill, { left: -left }]} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { ...absoluteFill, backgroundColor: t.colors.pageBg, overflow: 'hidden' },
  free: { position: 'absolute' },
  point: { position: 'absolute', top: 0, left: 0, width: POINT, height: POINT, borderRadius: POINT / 2, ...t.shadows.accentGlow },
  pointFill: { flex: 1, borderRadius: POINT / 2 },
  // An opaque base: iOS casts a shadow only from what a view itself fills.
  tile: { position: 'absolute', width: MARK.tile, height: MARK.tile, borderRadius: MARK.tileRadius, backgroundColor: t.colors.pageBg },
  glass: { flex: 1, borderRadius: MARK.tileRadius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rim: { ...absoluteFill, borderRadius: MARK.tileRadius, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: t.colors.glassLine },
  glyph: { width: MARK.glyph.width, height: MARK.glyph.height },
  strokeRoom: { position: 'absolute', top: 0, width: MARK.glyph.stem, height: MARK.glyph.height - MARK.glyph.base / 2, overflow: 'hidden' },
  stroke: { flex: 1, overflow: 'hidden', borderTopLeftRadius: MARK.glyph.radius, borderTopRightRadius: MARK.glyph.radius },
  strokeFill: { position: 'absolute', top: 0, bottom: 0, width: MARK.glyph.width },
  base: { position: 'absolute', left: 0, right: 0, bottom: 0, height: MARK.glyph.base, borderBottomLeftRadius: MARK.glyph.radius, borderBottomRightRadius: MARK.glyph.radius },
  name: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
}));
