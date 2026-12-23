import { View } from 'react-native';

import { makeStyles, useTheme, type ColorToken } from '@/theme';
import { Icon, Text } from '@/ui';

import type { TrendTone, TrendView } from '../logic';

/** 94 R25: a trend «up» is green text, «down» red text, «same» muted — the site's `TrendLine`, no chip. */
const TREND_COLOR: Record<TrendTone, ColorToken> = { up: 'greenText', down: 'redText', same: 'textMuted' };

export type TrendLineProps = { trend: TrendView; testID?: string };

/**
 * The trend row under a figure: an arrow and the signed difference; «без изменений» is the arrow alone. The sentence
 * («+3 · было 9») is spoken by the card that holds it.
 */
export function TrendLine({ trend, testID }: TrendLineProps) {
  const theme = useTheme();
  const styles = useStyles();
  const color = TREND_COLOR[trend.tone];
  return (
    <View style={styles.row} testID={testID}>
      <Icon name={trend.icon} size={theme.sizes.icon.sm} color={color} />
      {trend.text ? (
        <Text variant="smallBold" color={color} tabular numberOfLines={1} style={styles.text}>
          {trend.text}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The arrow alone keeps the height of a line, so the cards of one row stay equal.
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, minHeight: t.typography.smallBold.lineHeight },
  text: { flexShrink: 1 },
}));
