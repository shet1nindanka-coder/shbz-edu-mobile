import { useWindowDimensions, View } from 'react-native';

import { WIDE_TABLET_MIN_WIDTH, makeStyles } from '@/theme';
import { Card, Text, useTextScale, widthForText } from '@/ui';

import type { ProgressCardView } from '../logic';
import { TrendLine } from './trend-line';

export type ProgressCardsProps = { cards: readonly ProgressCardView[] };

/** The least window whose card holds three figures in a row: a narrower one would tear «Занимались». */
const THREE_MIN_WINDOW = 375;

/**
 * The three figures of «Прогресс учеников» in one row, each with its trend. The names take one or two lines, so the
 * figures stand on one line at the bottom of the cards. In a narrow phone, and with a large OS font on a phone and on an
 * upright tablet, the first takes a row of its own, as «Всего» of the hours above.
 */
export function ProgressCards({ cards }: ProgressCardsProps) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const { large } = useTextScale();
  const wrapped = width < THREE_MIN_WINDOW || (large && width < WIDE_TABLET_MIN_WIDTH);
  // The panel of a wide tablet has the room for three cards with their own padding; an upright iPad has not.
  const roomy = width >= widthForText(WIDE_TABLET_MIN_WIDTH, fontScale);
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
          {card.trend ? <TrendLine trend={card.trend} /> : null}
        </Card>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cards: { flexDirection: 'row', gap: t.space.xs },
  wrap: { flexWrap: 'wrap' },
  // Side padding below the card's own: «Занимались» must fit a third of the card of a phone, and of a half of an upright iPad.
  card: { flex: 1, minWidth: 0, gap: t.space.xxs, paddingVertical: t.tablet ? t.space.lg : t.space.md, paddingHorizontal: t.tablet ? t.space.sm + t.space.xxxs : t.space.sm },
  roomy: { paddingHorizontal: t.space.lg },
  whole: { flexBasis: '100%' },
  half: { flexBasis: '40%' },
  label: { flexGrow: 1 },
}));
