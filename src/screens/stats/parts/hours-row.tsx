import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { PressableScale, ProgressBar, Text } from '@/ui';

import type { HoursRowView } from '../logic';

export type HoursRowProps = {
  view: HoursRowView;
  divider: boolean;
  /** Horizontal padding of the row: 0 inside a padded tablet panel, the card padding otherwise. */
  inset?: number;
  onPress: (id: string) => void;
};

/**
 * A leader of «Часы занятий»: the name, the total on the right and under both a bar against the longest row. Not a
 * `ListRow`: its caption ends before the figure, so the bars of two rows would have tracks of different length and could not
 * be compared. A lesson led by a developer is a row of his own, named so. The row opens the group and the individual hours.
 */
export function HoursRow({ view, divider, inset, onPress }: HoursRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={view.accessibilityLabel}
      accessibilityHint={m.stats.hours.sheetAria}
      onPress={() => onPress(view.id)}
      scaleTo={1}
      style={[styles.row, { paddingHorizontal: inset ?? theme.space.card }, divider ? styles.divider : null]}
      pressedStyle={styles.pressed}
      testID={`stats-hours-row-${view.id}`}
    >
      <View style={styles.line}>
        <View style={styles.names}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {view.name}
          </Text>
          {view.developer ? (
            <Text variant="small" color="textMuted" numberOfLines={1}>
              {view.developer}
            </Text>
          ) : null}
        </View>
        <Text variant="bodyStrong" tabular numberOfLines={1} style={styles.total}>
          {view.total}
        </Text>
      </View>
      {/* The bar repeats the figure of the row for the eye. */}
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ProgressBar value={view.bar} />
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.row, justifyContent: 'center', gap: t.space.xs, paddingVertical: t.space.md },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  names: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  total: { flexShrink: 0 },
}));
