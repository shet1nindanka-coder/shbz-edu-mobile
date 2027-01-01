import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Spinner, Text } from '@/ui';

export type ShowMoreRowProps = {
  /** How many rows it unfolds. */
  count: number;
  /** They are on their way. */
  loading?: boolean;
  onPress: () => void;
  testID?: string;
};

/**
 * «Показать ещё 3»: unfolds the rest of ONE list in its place — a block that shows its first rows (the students of the overview, the topics of a
 * student). The other two ways of a long list are not it: what is over or of another kind stands behind a `DisclosureRow` with its number, and
 * a page that is a list comes in portions of 30 («Показать ещё»). Design doc §7.
 */
export function ShowMoreRow({ count, loading = false, onPress, testID }: ShowMoreRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const label = format(dict.teacherHome.pulse.showMore, { n: count });
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: loading, expanded: false }}
      aria-expanded={false}
      disabled={loading}
      scaleTo={1}
      onPress={onPress}
      testID={testID}
      style={styles.row}
      pressedStyle={styles.pressed}
    >
      <Text variant="link" color="accentSolid" tabular>
        {label}
      </Text>
      {loading ? <Spinner size={theme.sizes.icon.sm} color="accentSolid" /> : <Icon name="chevronDown" size={theme.sizes.icon.sm} color="accentSolid" />}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.xs, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
}));
