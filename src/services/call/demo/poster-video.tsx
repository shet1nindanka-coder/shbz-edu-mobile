import { Image } from 'expo-image';
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { CallVideoProps } from '../types';
import { POSTER_ASSETS } from './poster-assets';
import { POSTER_HIGH_SIDE, POSTER_LOW_SIDE, posterAspect, type PosterSource } from './poster-source';

/** No new picture for this long is worth telling (the site's 4 s). */
const FROZEN_AFTER_MS = 4_000;

/** A hand that holds a phone: it comes closer and moves to the side, but the edge of the picture is never seen. */
const MIN_SCALE = 1.02;
const MAX_SCALE = 1.06;
const DRIFT = (MIN_SCALE - 1) / 2;

/**
 * The video of a scripted participant: a bundled picture under slow camera-like motion, still when his link is frozen
 * and with reduced motion. It fills its parent, whose box has the proportions of the picture (`CallVideo.aspect`).
 */
export function createPosterView(source: PosterSource) {
  return function PosterVideo({ quality, onSize, onFrozen }: CallVideoProps) {
    const { video, weak, frozen } = useSyncExternalStore(source.subscribe, source.getState, source.getState);
    const [loaded, setLoaded] = useState<number | null>(null);
    const large = quality === 'high' && !weak;
    const side = quality === 'off' ? null : large ? POSTER_HIGH_SIDE : POSTER_LOW_SIDE;

    const reportSize = useEffectEvent((shortSide: number) => onSize?.(shortSide));
    useEffect(() => {
      if (loaded !== null && loaded === side) reportSize(loaded);
    }, [loaded, side]);

    const reportFrozen = useEffectEvent((stopped: boolean) => onFrozen?.(stopped));
    const stopped = frozen && side !== null;
    useEffect(() => {
      if (!stopped) return;
      const timer = setTimeout(() => reportFrozen(true), FROZEN_AFTER_MS);
      return () => {
        clearTimeout(timer);
        reportFrozen(false);
      };
    }, [stopped]);

    if (side === null) return null;
    const asset = POSTER_ASSETS[video.key];
    // A picture lying on its side: the upright one turned a quarter back; the viewer's «Повернуть» sets it right.
    const aspect = posterAspect(video);
    const upright = video.sideways
      ? {
          width: `${100 / aspect}%` as const,
          height: `${100 * aspect}%` as const,
          left: `${50 - 50 / aspect}%` as const,
          top: `${50 - 50 * aspect}%` as const,
          transform: [{ rotate: '-90deg' }],
        }
      : styles.whole;

    return (
      <View style={[StyleSheet.absoluteFill, styles.box]} pointerEvents="none">
        <Handheld seed={source.seed} still={frozen}>
          <Image
            source={large ? asset.high : asset.low}
            // The small picture stays until the large one is there: the size changes without a flash.
            placeholder={asset.low}
            placeholderContentFit="fill"
            contentFit="fill"
            cachePolicy="memory"
            onLoad={() => setLoaded(side)}
            style={[styles.picture, upright]}
            accessible={false}
          />
        </Handheld>
      </View>
    );
  };
}

/** The slow sway of a phone in a hand; every person sways in his own time. */
function Handheld({ seed, still, children }: { seed: string; still: boolean; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const phase = useSharedValue(0);
  const [{ duration, x, y }] = useState(() => sway(seed));

  useEffect(() => {
    if (still || reducedMotion) return;
    const half = { duration: duration / 2, easing: Easing.inOut(Easing.sin) };
    // First on to the far end from wherever it stood still, then there and back.
    phase.set(withSequence(withTiming(1, half), withRepeat(withTiming(0, half), -1, true)));
    return () => cancelAnimation(phase);
  }, [duration, phase, reducedMotion, still]);

  const motion = useAnimatedStyle(() => {
    const t = phase.get();
    return {
      transform: [
        { translateX: `${(t * 2 - 1) * x * 100}%` },
        { translateY: `${(t * 2 - 1) * y * 100}%` },
        { scale: MIN_SCALE + (MAX_SCALE - MIN_SCALE) * t },
      ],
    };
  });

  return <Animated.View style={[StyleSheet.absoluteFill, motion]}>{children}</Animated.View>;
}

/** 9 … 14 s for a loop and its own direction, by the id of the person. */
function sway(seed: string): { duration: number; x: number; y: number } {
  let hash = 7;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  const angle = ((hash >>> 8) % 360) * (Math.PI / 180);
  return { duration: 9_000 + (hash % 5_001), x: DRIFT * Math.cos(angle), y: DRIFT * Math.sin(angle) };
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  picture: { position: 'absolute' },
  whole: { left: 0, top: 0, right: 0, bottom: 0 },
});
