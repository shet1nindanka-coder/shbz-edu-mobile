import type { Ref } from 'react';
import { type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { CheckMark } from './check-mark';
import { hitSlopFor, PressableScale } from './internal/pressable-scale';
import { Text } from './text';

export type CheckboxProps = {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** Text to the right of the box; the whole row toggles. */
  label?: string;
  /** Required when there is no `label`. */
  accessibilityLabel?: string;
  /** A press waits for this tick: the accent ring around the box. Its owner says so in words as well. */
  wanted?: boolean;
  /** To lead a screen reader and the keyboard to it. */
  ref?: Ref<ViewInstance>;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Checkbox (`.shbz-checkbox`). Pressed scale is 0.92; the hit area is at least 44pt. */
export function Checkbox({ checked, onChange, disabled = false, label, accessibilityLabel, wanted = false, ref, testID, style }: CheckboxProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      ref={ref}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange?.(!checked)}
      scaleTo={label ? 1 : theme.motion.checkboxPressScale}
      hitSlop={label ? { top: 11, bottom: 11 } : hitSlopFor(theme.sizes.checkbox, theme.sizes.checkbox)}
      testID={testID}
      style={[styles.row, label ? null : styles.bare, wanted ? styles.wanted : null, style]}
    >
      <CheckMark checked={checked} disabled={disabled} />
      {label ? (
        <Text variant="body" color="textStrong" style={[styles.label, disabled ? styles.disabled : null]}>
          {label}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: t.radii.checkbox },
  bare: { alignSelf: 'flex-start' },
  // As the ring of a keyboard's focus (`PressableScale`): it takes no room.
  wanted: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: t.colors.accentSolid, outlineOffset: 2 },
  // `minWidth: 0`: on web a flex item is at least as wide as its longest word, so a long unbroken name
  // would run past the row instead of wrapping.
  label: { flex: 1, minWidth: 0, paddingTop: 1 },
  disabled: { opacity: 0.5 },
}));
