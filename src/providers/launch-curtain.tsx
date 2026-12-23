import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { LaunchArt } from '@/ui';

import { useLaunchReady } from './launch-ready';

/** The picture stays at least this long, or a fast phone would only blink it. */
const SHOW_MS = 1100;
const LEAVE_MS = 360;

export type LaunchCurtainProps = {
  /** Fonts are registered (or have failed): the wordmark may be drawn. */
  fontsReady: boolean;
};

/**
 * The launch picture over a cold start: it takes over from the native splash (same tile, same place), covers the
 * app while fonts load, the session is restored and the first screen mounts, then fades away from it. It hangs
 * over the app instead of replacing it, so what it opens on is already there.
 */
export function LaunchCurtain({ fontsReady }: LaunchCurtainProps) {
  const reducedMotion = useReducedMotion();
  const appReady = useLaunchReady() && fontsReady;
  const [shownLongEnough, setShownLongEnough] = useState(false);
  const [gone, setGone] = useState(false);
  const leaving = useSharedValue(0);
  const splashHidden = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setShownLongEnough(true), reducedMotion ? LEAVE_MS : SHOW_MS);
    return () => clearTimeout(timer);
  }, [reducedMotion]);

  const leave = appReady && shownLongEnough;
  useEffect(() => {
    if (!leave) return;
    leaving.set(withTiming(1, { duration: reducedMotion ? LEAVE_MS / 2 : LEAVE_MS, easing: Easing.out(Easing.quad) }, () => scheduleOnRN(setGone, true)));
  }, [leave, leaving, reducedMotion]);

  const style = useAnimatedStyle(() => ({ opacity: 1 - leaving.get() }));
  const onLayout = () => {
    // The first frame of the picture is laid out: the native splash under the same tile can go.
    if (splashHidden.current) return;
    splashHidden.current = true;
    requestAnimationFrame(() => SplashScreen.hide());
  };

  if (gone) return null;
  return (
    <Animated.View onLayout={onLayout} style={[styles.curtain, { pointerEvents: leave ? 'none' : 'auto' }, style]} testID="launch-curtain">
      <LaunchArt wordmark={fontsReady} leaving={leaving} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  curtain: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000 },
});
