import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

export type DayElsewhereRowProps = {
  /** «Вт, 29 дек. — под календарём» (`m.common.schedule.dayAbove` / `dayBeside`). */
  text: string;
  /**
   * How many lessons of this list stand there (`withDayFolded`), at the right edge like every figure of a row. Without it the line did
   * not say what it stands for, and two of them on one page could not be told apart. Absent — the row is a remark, not a place.
   */
  count?: number;
  /** Leads to that day; without it the row only says where the day is (a tablet: it is in sight). */
  onPress?: () => void;
  divider: boolean;
  /** `useRowInset()` of the place the card stands in. */
  inset?: number;
  testID: string;
};

/**
 * The place of the lessons that are open in the day panel beside a list of many days (`withDayFolded`): muted, a line high, and it
 * leads there: the chevron says «up». The same for the student's «Расписание» and the staff's.
 */
export function DayElsewhereRow({ text, count, onPress, divider, inset, testID }: DayElsewhereRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const row = [styles.row, divider ? styles.divider : null, { paddingHorizontal: inset ?? theme.space.card }];
  // The words that hold together are for the eye.
  const spoken = count === undefined ? undefined : `${text.replaceAll('\u00a0', ' ')}, ${format(dict.schedule.calendar.dayAriaLessons, { n: count })}`;
  const words = (
    <>
      <Text variant="small" color="textMuted" style={count === undefined ? styles.text : styles.textWide}>
        {text}
      </Text>
      {count === undefined ? null : (
        <Text variant="small" color="textMuted" tabular numberOfLines={1}>
          {count}
        </Text>
      )}
    </>
  );
  if (!onPress) {
    return (
      <View accessible={spoken !== undefined ? true : undefined} accessibilityLabel={spoken} testID={testID} style={row}>
        {words}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress} scaleTo={1} style={row} pressedStyle={styles.pressed} testID={testID}>
      {words}
      <Icon name="chevronUp" size={theme.sizes.icon.sm} color="textMuted" />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm },
  text: { flexShrink: 1 },
  textWide: { flex: 1, minWidth: 0 },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
}));
