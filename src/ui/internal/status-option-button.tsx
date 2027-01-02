import { useEffect, useRef } from 'react';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { makeStyles, useTheme, type HomeworkNumberStatus } from '@/theme';

import { Text } from '../text';
import { easing } from './motion';
import { PressableScale } from './pressable-scale';

export type StatusOptionButtonProps = {
  label: string;
  /** Accessible name; default: `label`. */
  accessibilityLabel?: string;
  /** Style while active: a traffic-light status, or `neutral` (ink outline). */
  tone: HomeworkNumberStatus | 'neutral';
  active: boolean;
  size: 'lg' | 'md';
  basis: `${number}%`;
  disabled: boolean;
  busy: boolean;
  testID?: string;
  onPress: () => void;
};

/**
 * For so long after its own press a button takes no other one: the second tap of a double tap was «pressed again — take it off», and the mark was gone. Another
 * mark of the group is taken at once: that is a correction. So is the same mark of ANOTHER number: a group belongs to what is marked, and where one place serves
 * many — the bar of a lesson — it has a `key` of the number, as a row of a list has.
 */
const DOUBLE_TAP_MS = 400;

/** One button of `StatusOptionGroup`; plays the "stamp" when his own press has made it active. */
export function StatusOptionButton({
  label,
  accessibilityLabel,
  tone,
  active,
  size,
  basis,
  disabled,
  busy,
  testID,
  onPress,
}: StatusOptionButtonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const stamp = useSharedValue(1);
  const palette = theme.status[active ? tone : 'idle'];

  // The "stamp": once, on the mark that was just set by this press. It played on every mark that stood there when the buttons came — at each number
  // opened in a sheet, at each «Дальше» —, and when the AI or somebody else had marked (101 §10.3).
  const pressed = useRef(false);
  useEffect(() => {
    const own = pressed.current;
    pressed.current = false;
    if (!active || !own || reducedMotion) return;
    const duration = theme.motion.duration.statusStamp;
    stamp.set(
      withSequence(
        withTiming(0.94, { duration: 0 }),
        withTiming(1.03, { duration: duration * 0.6, easing: easing('spring') }),
        withTiming(1, { duration: duration * 0.4, easing: easing('spring') }),
      ),
    );
  }, [active, reducedMotion, stamp, theme]);

  // A timer, not the clock of the device, opens it again (as the backdrop of every sheet).
  const deaf = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (deaf.current !== null) clearTimeout(deaf.current);
      deaf.current = null;
    },
    [],
  );

  const stampStyle = useAnimatedStyle(() => ({ transform: [{ scale: stamp.get() }] }));

  return (
    <Animated.View style={[{ flexBasis: basis, flexGrow: 1 }, stampStyle]}>
      <PressableScale
        accessibilityRole="radio"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ checked: active, disabled, busy }}
        disabled={disabled}
        onPress={() => {
          if (deaf.current !== null) return;
          deaf.current = setTimeout(() => {
            deaf.current = null;
          }, DOUBLE_TAP_MS);
          pressed.current = !active;
          onPress();
        }}
        testID={testID}
        style={[styles.option, { backgroundColor: palette.bg, borderColor: palette.border }]}
      >
        <Text
          variant={size === 'lg' ? 'segment' : 'captionStrong'}
          align="center"
          numberOfLines={2}
          style={{ color: palette.text }}
        >
          {label}
        </Text>
      </PressableScale>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  option: {
    flex: 1,
    minHeight: t.sizes.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    // Three marks in a row of a 375-wide phone: with more, «с ошибками» breaks after its «с».
    paddingHorizontal: 8,
    borderRadius: t.radii.md,
    borderWidth: t.borders.hairline,
  },
}));
