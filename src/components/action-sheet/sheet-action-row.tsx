import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { accessibilityLabelOf, Divider, Icon, PressableScale, Text, type IconName } from '@/ui';

export type SheetActionRowProps = {
  label: string;
  icon?: IconName;
  /** `danger` — a destructive action, in the danger tint; it still asks in a dialog. */
  tone?: 'default' | 'danger';
  disabled?: boolean;
  /** With `disabled`: a cause that names the action («Удалить может только Анна Петрова»); it stands in place of the label. */
  disabledLabel?: string;
  /** With `disabled`: a cause that does not name the action, under its label. */
  reason?: string;
  /** Spoken instead of the label (a short row whose sheet does not say what it acts on). */
  accessibilityLabel?: string;
  onPress: () => void;
  testID?: string;
};

/**
 * One row of an `ActionSheet`. Also for a sheet of its own that shows more than actions (a teacher's login, the
 * file of a topic): its rare actions are the same rows, deletion last under a `SheetActionSeparator` — no sheet has
 * a red delete button (docs/design/glass-over-paper.md §7). The cause of an unavailable action is one line, cut with «…»
 * (owner 24.12.2026, 99 §6.5): a screen reader says it whole.
 */
export function SheetActionRow({
  label,
  icon,
  tone = 'default',
  disabled = false,
  disabledLabel,
  reason: why,
  accessibilityLabel,
  onPress,
  testID,
}: SheetActionRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const tint = tone === 'danger' ? theme.colors.dangerText : theme.colors.textStrong;
  const inPlace = disabled ? disabledLabel : undefined;
  const reason = disabled && !inPlace ? why : undefined;
  // Only the action itself is dimmed: its reason has to be read.
  const dimmed = disabled ? styles.disabled : null;
  return (
    <PressableScale
      accessibilityRole="menuitem"
      accessibilityLabel={accessibilityLabelOf([accessibilityLabel ?? label, inPlace ?? reason], '. ')}
      accessibilityState={{ disabled }}
      disabled={disabled}
      scaleTo={1}
      onPress={onPress}
      testID={testID}
      style={[styles.row, reason ? styles.rowWithReason : null]}
      pressedStyle={styles.pressed}
    >
      {icon ? (
        <View style={dimmed}>
          <Icon name={icon} size={20} tint={tint} />
        </View>
      ) : null}
      <View style={styles.texts}>
        {inPlace ? (
          <Text variant="bodyStrong" color="textMuted" numberOfLines={1}>
            {inPlace}
          </Text>
        ) : (
          <Text variant="bodyStrong" numberOfLines={2} style={[{ color: tint }, dimmed]}>
            {label}
          </Text>
        )}
        {reason ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {reason}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** The site's `ActionMenuSeparator`: «Удалить» never stands right next to «Скачать PDF». */
export function SheetActionSeparator() {
  const styles = useStyles();
  return <Divider style={styles.separator} />;
}

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    // The icon stands under the title of the sheet; only the fill of a pressed row goes past it.
    paddingHorizontal: t.space.md,
    marginHorizontal: -t.space.md,
    borderRadius: t.radii.md,
  },
  rowWithReason: { paddingVertical: t.space.sm },
  // The sheet is glass, not a white card: the stronger of the two line colours.
  separator: { marginVertical: t.space.xxs, backgroundColor: t.colors.line2 },
  pressed: { backgroundColor: t.colors.softBg },
  disabled: { opacity: 0.5 },
  texts: { flex: 1, minWidth: 0 },
}));
