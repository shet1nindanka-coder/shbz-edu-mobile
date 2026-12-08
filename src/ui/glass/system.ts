import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

let cached: boolean | undefined;

/** True where the system draws Liquid Glass itself (iOS 26 and later, `expo-glass-effect`). */
export function systemLiquidGlass(): boolean {
  if (cached !== undefined) return cached;
  if (Platform.OS !== 'ios') return (cached = false);
  try {
    cached = isLiquidGlassAvailable();
  } catch {
    // Expo Go built without the module, or an older client: the app's own glass is drawn instead.
    cached = false;
  }
  return cached;
}

/** «Reduce transparency» (iOS): glass becomes a near-opaque fill without blur or light. */
export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let alive = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((value) => {
      if (alive) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduced);
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}
