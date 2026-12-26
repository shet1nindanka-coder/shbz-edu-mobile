import { View, useWindowDimensions } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, Text, widthForText } from '@/ui';

/** Below it the people stand over the figure: beside it they took a line of the lesson's name on a small phone. */
const BESIDE_MIN_WINDOW = 375;

export type SeatsFigureProps = {
  /** How many have signed up. */
  taken: number;
  /** How many places the lesson has; a lesson without a limit has no figure. */
  capacity: number;
  testID?: string;
};

/**
 * The places of an open lesson on the right of its schedule row: people and «3/10». The bare fraction was taken for a mark or
 * a count of numbers; the figure of people says what it counts. One element, spoken in words: «Занято 3 из 10».
 */
export function SeatsFigure({ taken, capacity, testID }: SeatsFigureProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m } = useI18n();
  const window = useWindowDimensions();
  const stacked = window.width < widthForText(BESIDE_MIN_WINDOW, window.fontScale);
  return (
    <View accessible accessibilityLabel={format(dict.schedule.card.seats, { taken, capacity })} style={stacked ? styles.column : styles.row} testID={testID}>
      <Icon name="users" size={theme.sizes.icon.sm} color="textMuted" />
      <Text variant="small" color="textMuted" tabular numberOfLines={1}>
        {format(m.common.numbers.doneOf, { done: taken, total: capacity })}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  column: { alignItems: 'center' },
}));
