import { useEffect, useId } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

/**
 * How high the haze over the lower edge of a panel is: almost a row. Of half that height it lay on the air under the last row when the edge
 * fell between two of them, and the list seemed to end there (Полина, twice); now that row itself dissolves. Of what is cut by the edge
 * something is seen all the same: the haze is thick at the very end only.
 */
export const BOTTOM_FADE = 56;

export type BottomFadeProps = {
  /** Something is hidden under the edge now. */
  shown: boolean;
  /** What the content lies on there: the card, or the soft fill of the picked day. */
  floor: 'card' | 'soft';
  testID?: string;
};

/**
 * The lower edge of a scroller that goes on: its content dissolves into the floor. The edge of a panel may fall exactly between two
 * rows, and then a list of six looked like a list of five. No words and no arrow; no touch is taken. It leaves when the end is reached.
 */
export function BottomFade({ shown, floor, testID }: BottomFadeProps) {
  const theme = useTheme();
  const id = useId();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(shown ? 1 : 0);
  const { base } = theme.motion.duration;
  useEffect(() => {
    opacity.set(withTiming(shown ? 1 : 0, { duration: reducedMotion ? 0 : base }));
  }, [shown, opacity, reducedMotion, base]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const color = floor === 'soft' ? theme.colors.softBg : theme.colors.cardBg;
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
      style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BOTTOM_FADE, pointerEvents: 'none' }, style]}
    >
      <Svg width="100%" height={BOTTOM_FADE}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={color} stopOpacity={0} />
            <Stop offset={0.5} stopColor={color} stopOpacity={0.55} />
            <Stop offset={0.85} stopColor={color} stopOpacity={0.85} />
            <Stop offset={1} stopColor={color} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={BOTTOM_FADE} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}
