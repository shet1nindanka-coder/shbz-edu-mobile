import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, type ColorToken } from '@/theme';
import { Card, Icon, Text } from '@/ui';

import { trendView, type PulseCardView, type TrendTone } from '../logic';

/** D7: a trend «up» is green text, «down» red text, «same» muted — the site's `TrendLine`, no chip. */
export const TREND_COLOR: Record<TrendTone, ColorToken> = { up: 'greenText', down: 'redText', same: 'textMuted' };

export type PulseCardProps = {
  card: PulseCardView;
  onPress: () => void;
  testID?: string;
};

/**
 * One card of «Пульс» (93-sync-developer §3.5.1): the figure, two words of the site's label and the trend
 * row (arrow + signed difference). Pressed as a whole: the sheet says what is counted. The full label and
 * the trend sentence are the spoken name.
 */
export function PulseCard({ card, onPress, testID }: PulseCardProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const trend = trendView(card.trend);
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${card.label}: ${card.trend.current}. ${card.trendText}`}
      accessibilityHint={format(m.stats.pulse.openAria, { label: card.label })}
      style={styles.card}
      testID={testID}
    >
      <Text variant="metric" tabular numberOfLines={1}>
        {card.trend.current}
      </Text>
      <Text variant="small" color="textMuted" numberOfLines={2} style={styles.label}>
        {card.short}
      </Text>
      <View style={styles.trend}>
        <Icon name={trend.icon} size={16} color={TREND_COLOR[trend.tone]} />
        <Text variant="smallBold" color={TREND_COLOR[trend.tone]} tabular numberOfLines={1}>
          {trend.text}
        </Text>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { flexGrow: 1, flexBasis: '40%', minWidth: 0, gap: t.space.xxs },
  label: { minHeight: 36 },
  trend: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, marginTop: t.space.xxs },
}));
