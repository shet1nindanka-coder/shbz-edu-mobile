import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';

import { useOnSheet } from './card';
import { CheckMark } from './check-mark';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';

export type CheckRowProps = {
  label: string;
  checked: boolean;
  onChange?: (checked: boolean) => void;
  /** Second line under the label (12, muted). */
  description?: string;
  /** Lines the second line may take; default 1. */
  descriptionLines?: number;
  /** Node before the label (avatar, icon). */
  left?: ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Selectable row (`.shbz-check-row`): soft fill (the card's colour on a sheet, as every panel there), the label truncates, the check mark is pinned right.
 * «Selected» looks as on a number card: an ink outline and the black mark, no green — green says «решено» (design doc §2).
 * Unselected rows are slightly dimmed.
 */
export function CheckRow({
  label,
  checked,
  onChange,
  description,
  descriptionLines = 1,
  left,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
}: CheckRowProps) {
  const styles = useStyles();
  const onSheet = useOnSheet();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange?.(!checked)}
      testID={testID}
      style={[styles.row, onSheet ? styles.onSheet : null, checked ? styles.selected : styles.unselected, disabled ? styles.disabled : null, style]}
    >
      {left}
      <View style={styles.texts}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" numberOfLines={descriptionLines}>
            {description}
          </Text>
        ) : null}
      </View>
      <CheckMark checked={checked} />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: t.sizes.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 16,
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderColor: 'transparent',
    backgroundColor: t.colors.softBg,
  },
  onSheet: { backgroundColor: t.colors.cardBg, borderColor: t.colors.cardBorder },
  selected: { borderColor: t.colors.textStrong, backgroundColor: t.colors.cardBg },
  unselected: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  texts: { flex: 1, minWidth: 0 },
}));
