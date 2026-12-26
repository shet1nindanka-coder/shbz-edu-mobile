import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text } from '@/ui';

export type DayElsewhereRowProps = {
  /** «Вт, 29 дек. — выше, под календарём» (`m.common.schedule.dayAbove` / `dayBeside`). */
  text: string;
  /** Leads to that day; without it the row only says where the day is (a tablet: it is in sight). */
  onPress?: () => void;
  divider: boolean;
  /** `useRowInset()` of the place the card stands in. */
  inset?: number;
  testID: string;
};

/**
 * The place of the lessons that are open in the day panel beside a list of many days (`withDayFolded`): muted, a line high, and it
 * leads there. The same for the student's «Расписание» and the staff's.
 */
export function DayElsewhereRow({ text, onPress, divider, inset, testID }: DayElsewhereRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const row = [styles.row, divider ? styles.divider : null, { paddingHorizontal: inset ?? theme.space.card }];
  const words = (
    <Text variant="small" color="textMuted" style={styles.text}>
      {text}
    </Text>
  );
  if (!onPress) {
    return (
      <View testID={testID} style={row}>
        {words}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} scaleTo={1} style={row} pressedStyle={styles.pressed} testID={testID}>
      {words}
      <Icon name="chevronUp" size={theme.sizes.icon.sm} color="textMuted" />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  row: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm },
  text: { flexShrink: 1 },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
}));
