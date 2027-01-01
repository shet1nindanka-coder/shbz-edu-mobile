import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { PressableScale, Text } from '@/ui';

export type ReasonGroupProps<T extends string> = {
  /** «Почему?»: over the options, and the name of the group. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  /** «Выберите причину», once the button was pressed without one. */
  missing: string | null;
  disabled?: boolean;
  testID: string;
};

/** One reason of several, as rows with a circle: two pale buttons without a question over them were not taken for a choice (Светлана, round 9). */
export function ReasonGroup<T extends string>({ label, options, value, onChange, missing, disabled = false, testID }: ReasonGroupProps<T>) {
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            scaleTo={1}
            pressedStyle={styles.pressed}
            testID={`${testID}-${option.value}`}
            style={styles.row}
          >
            <View style={[styles.circle, checked ? styles.circleChecked : null]}>{checked ? <View style={styles.dot} /> : null}</View>
            <Text style={styles.text}>{option.label}</Text>
          </PressableScale>
        );
      })}
      {missing ? (
        <Text variant="small" color="textMuted" testID={`${testID}-missing`}>
          {missing}
        </Text>
      ) : null}
    </View>
  );
}

const CIRCLE = 22;
const DOT = 10;

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0 },
  // What is chosen is ink, as a ticked box: green says «решено».
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, borderWidth: t.borders.interactive, borderColor: t.colors.line2, alignItems: 'center', justifyContent: 'center' },
  circleChecked: { borderColor: t.colors.textStrong },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: t.colors.textStrong },
}));
