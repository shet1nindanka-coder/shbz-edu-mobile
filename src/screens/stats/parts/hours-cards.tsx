import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Card, Text, useTextScale } from '@/ui';

import type { HoursCardView } from '../logic';
import { TrendLine } from './trend-line';

export type HoursCardsProps = { cards: readonly HoursCardView[] };

/**
 * «Часы занятий» of the period: the total on the full width, group and individual hours in two halves under it — three
 * equal columns would cut «10 ч 15 мин» on a phone, and with a large OS font even the halves do, so they stack. Figures
 * only: there is nothing behind them, so nothing is pressed.
 */
export function HoursCards({ cards }: HoursCardsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { large } = useTextScale();
  const [total, ...halves] = cards;
  const stacked = large && !theme.tablet;
  if (!total) return null;
  return (
    <View style={styles.cards} testID="stats-hours-cards">
      <Card accessibilityLabel={total.accessibilityLabel} style={styles.card} testID={`stats-hours-card-${total.key}`}>
        <View style={styles.line}>
          <Text variant="small" color="textMuted" style={styles.start}>
            {total.label}
          </Text>
          <Text variant="small" color="textMuted" tabular>
            {total.lessons}
          </Text>
        </View>
        <View style={styles.line}>
          <Text variant="metric" tabular numberOfLines={1} style={styles.start}>
            {total.hours}
          </Text>
          {total.trend ? <TrendLine trend={total.trend} /> : null}
        </View>
      </Card>
      <View style={stacked ? styles.cards : styles.halves}>
        {halves.map((card) => (
          <Card
            key={card.key}
            accessibilityLabel={card.accessibilityLabel}
            style={[styles.card, stacked ? null : styles.half]}
            testID={`stats-hours-card-${card.key}`}
          >
            <Text variant="small" color="textMuted" numberOfLines={1}>
              {card.label}
            </Text>
            <Text variant="cardTitle" tabular numberOfLines={1}>
              {card.hours}
            </Text>
            <Text variant="small" color="textMuted" tabular numberOfLines={1}>
              {card.lessons}
            </Text>
            {card.trend ? <TrendLine trend={card.trend} /> : null}
          </Card>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cards: { gap: t.space.xs },
  card: { gap: t.space.xxs },
  // The trend goes under a long figure instead of cutting it.
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.md },
  start: { flexGrow: 1, flexShrink: 1 },
  halves: { flexDirection: 'row', gap: t.space.xs },
  half: { flex: 1, minWidth: 0 },
}));
