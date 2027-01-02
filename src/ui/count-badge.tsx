import { useEffect, useRef } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { bumpCounts } from '@/domain/count-bump';
import { makeStyles } from '@/theme';

import { Text } from './text';

export type CountBadgeProps = {
  count: number;
  /** Above this the badge shows `{max}+`. Default 9, as on the bell. */
  max?: number;
  /**
   * The count is known: the list behind it has been read. `false` — what it shows is a start, and the first real number is no growth. Keep the badge mounted
   * at 0 for the first piece of news to jump in. Default `true`.
   */
  armed?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Unread counter: red circle with a white number; hidden at 0, pops when the count grows — not at a start, and not with reduced motion. */
export function CountBadge({ count, max = 9, armed = true, style }: CountBadgeProps) {
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const previous = useRef(count);
  const wasArmed = useRef(armed);

  useEffect(() => {
    const grown = bumpCounts(previous.current, count, wasArmed.current);
    previous.current = count;
    wasArmed.current = armed;
    if (grown && !reducedMotion) scale.set(withSequence(withTiming(1.25, { duration: 120 }), withTiming(1, { duration: 120 })));
  }, [armed, count, reducedMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  if (count <= 0) return null;
  return (
    <Animated.View style={[styles.badge, animatedStyle, style]}>
      <Text variant="counter" color="tabActiveText" tabular numberOfLines={1}>
        {count > max ? `${max}+` : String(count)}
      </Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  badge: {
    minWidth: t.sizes.icon.md,
    height: t.sizes.icon.md,
    paddingHorizontal: 4,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.dangerSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
