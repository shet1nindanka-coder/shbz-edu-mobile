import { makeStyles, useTheme } from '@/theme';
import { PressableScale, Text, hitSlopFor } from '@/ui';

export type FilterChipProps = { label: string; accessibilityLabel: string; selected: boolean; onPress: () => void; testID: string };

/** A chip that leaves a part of the list under it, in the title of its card: outlined, and filled with ink while it is on. */
export function FilterChip({ label, accessibilityLabel, selected, onPress, testID }: FilterChipProps) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      aria-pressed={selected}
      onPress={onPress}
      hitSlop={hitSlopFor(theme.sizes.minTouch, theme.sizes.control.xs)}
      testID={testID}
      style={[styles.chip, selected ? styles.selected : null]}
    >
      <Text variant="chip" color={selected ? 'cardBg' : 'label'} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  chip: { height: t.sizes.control.xs, justifyContent: 'center', paddingHorizontal: t.space.sm, borderRadius: t.radii.sm, borderWidth: t.borders.hairline, borderColor: t.colors.line2 },
  selected: { backgroundColor: t.colors.textStrong, borderColor: t.colors.textStrong },
}));
