import { useWindowDimensions, View } from 'react-native';

import { makeStyles } from '@/theme';
import { Card, Text, useTextScale, widthForText } from '@/ui';

import type { ProgressCardView } from '../logic';
import { TrendLine } from './trend-line';

export type ProgressCardsProps = { cards: readonly ProgressCardView[] };

/** From this window on the panel of a tablet is wide enough for three cards with their own padding; an upright iPad is not. */
const ROOMY_MIN_WINDOW = 1000;

/**
 * The three figures of «Прогресс учеников» in one row, each with its trend. The names take one or two lines, so the
 * figures stand on one line at the bottom of the cards. With a large OS font the first takes a row of its own on a phone and
 * on an upright tablet.
 */
export function ProgressCards({ cards }: ProgressCardsProps) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const { large } = useTextScale();
  const wrapped = large && width < ROOMY_MIN_WINDOW;
  const roomy = width >= widthForText(ROOMY_MIN_WINDOW, fontScale);
  return (
    <View style={[styles.cards, wrapped ? styles.wrap : null]} testID="stats-progress-cards">
      {cards.map((card, index) => (
        <Card
          key={card.key}
          padded={false}
          accessibilityLabel={card.accessibilityLabel}
          style={[styles.card, roomy ? styles.roomy : null, wrapped ? (index === 0 ? styles.whole : styles.half) : null]}
          testID={`stats-progress-${card.key}`}
        >
          <Text variant="small" color="textMuted" numberOfLines={3} style={styles.label}>
            {card.label}
          </Text>
          <Text variant="metric" tabular numberOfLines={1}>
            {card.value}
            {card.suffix ? (
              <Text variant="small" color="textMuted" tabular>
                {` ${card.suffix}`}
              </Text>
            ) : null}
          </Text>
          <TrendLine trend={card.trend} />
        </Card>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cards: { flexDirection: 'row', gap: t.space.xs },
  wrap: { flexWrap: 'wrap' },
  // Side padding below the card's own: «Занимались» must fit a third of a 360-pt screen, and of a half of an upright iPad.
  card: { flex: 1, minWidth: 0, gap: t.space.xxs, paddingVertical: t.tablet ? t.space.lg : t.space.md, paddingHorizontal: t.space.sm + t.space.xxxs },
  roomy: { paddingHorizontal: t.space.lg },
  whole: { flexBasis: '100%' },
  half: { flexBasis: '40%' },
  label: { flexGrow: 1 },
}));
