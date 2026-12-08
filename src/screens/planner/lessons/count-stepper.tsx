import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { IconButton, Text, announceOnIOS } from '@/ui';

export type CountStepperProps = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Accessible name of the control, e.g. «Мест». */
  accessibilityLabel: string;
  decreaseLabel: string;
  increaseLabel: string;
  disabled?: boolean;
  testID?: string;
};

/**
 * A whole number as «−  N  +» (the site's small number inputs: places of an open lesson 1…30, numbers the AI
 * adds 1…10). A phone keyboard for one or two digits is slower than two taps.
 */
export function CountStepper({ value, min, max, onChange, accessibilityLabel, decreaseLabel, increaseLabel, disabled = false, testID }: CountStepperProps) {
  const styles = useStyles();
  const valueLabel = (n: number) => `${accessibilityLabel}: ${n}`;
  // The focus stays on the pressed button: Android reads the value's live region, VoiceOver is told.
  const step = (direction: 1 | -1) => {
    const next = Math.min(max, Math.max(min, value + direction));
    if (next === value) return;
    onChange(next);
    announceOnIOS(valueLabel(next));
  };
  return (
    <View testID={testID} style={styles.row}>
      <IconButton
        icon="minus"
        accessibilityLabel={decreaseLabel}
        disabled={disabled || value <= min}
        onPress={() => step(-1)}
        testID={testID ? `${testID}-minus` : undefined}
      />
      <Text
        variant="bodyStrong"
        tabular
        align="center"
        accessibilityLabel={valueLabel(value)}
        accessibilityLiveRegion="polite"
        style={styles.value}
        testID={testID ? `${testID}-value` : undefined}
      >
        {String(value)}
      </Text>
      <IconButton
        icon="plus"
        accessibilityLabel={increaseLabel}
        disabled={disabled || value >= max}
        onPress={() => step(1)}
        testID={testID ? `${testID}-plus` : undefined}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: t.space.xs, minHeight: t.sizes.control.md },
  value: { minWidth: t.sizes.control.md },
}));
