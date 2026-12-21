import { View } from 'react-native';

import type { StatsLiveLesson } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Icon, ListCard, ListRow, Text, TextButton } from '@/ui';

import { trendView, type PulseCardView } from '../logic';
import { TREND_COLOR } from './pulse-card';

export type PulseSheetProps = {
  card: PulseCardView | null;
  onClose: () => void;
  /** «Ещё не начинали: N» → the newcomers block of the page. */
  onNewcomers: () => void;
  onLesson: (lesson: StatsLiveLesson) => void;
  onClosed?: () => void;
};

/**
 * What a pulse figure counts (the site's «Что считается» toggle, 93-sync-developer §3.5.1): the figure with
 * its trend sentence, the site's note lines, the newcomers link and, for the lessons, the lessons running
 * now — each opens its board.
 */
export function PulseSheet({ card, onClose, onNewcomers, onLesson, onClosed }: PulseSheetProps) {
  const styles = useStyles();
  const { locale, zone, m } = useI18n();
  const trend = card ? trendView(card.trend) : null;
  return (
    <BottomSheet
      visible={card !== null}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={card?.label}
      testID="stats-pulse-sheet"
    >
      {card && trend ? (
        <View style={styles.body}>
          <View style={styles.figure}>
            <Text variant="metric" tabular>
              {card.trend.current}
            </Text>
            <View style={styles.trend}>
              <Icon name={trend.icon} size={16} color={TREND_COLOR[trend.tone]} />
              <Text variant="smallBold" color={TREND_COLOR[trend.tone]} tabular style={styles.trendText}>
                {card.trendText}
              </Text>
            </View>
          </View>
          {card.notes.map((note) => (
            <Text key={note} variant="small" color="textMuted">
              {note}
            </Text>
          ))}
          {card.newcomers ? (
            <TextButton label={card.newcomers} onPress={onNewcomers} style={styles.link} testID="stats-pulse-newcomers" />
          ) : null}
          {card.live ? (
            <View style={styles.live}>
              {/* A neutral count over the list, not a coloured label (94 R25: no green outside the «up» trend). */}
              <Text variant="smallBold" color="label" testID="stats-pulse-live">
                {card.live}
              </Text>
              <ListCard>
                {card.liveLessons.map((lesson, index) => (
                  <ListRow
                    key={lesson.id}
                    title={lesson.title}
                    titleLines={2}
                    meta={formatInZone(lesson.startsAt, 'time', locale, zone) ?? undefined}
                    onPress={() => onLesson(lesson)}
                    divider={index < card.liveLessons.length - 1}
                    inset={0}
                    testID={`stats-live-lesson-${lesson.id}`}
                  />
                ))}
              </ListCard>
            </View>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  figure: { gap: t.space.xxs },
  trend: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.xxs },
  trendText: { flex: 1 },
  link: { alignSelf: 'flex-start' },
  live: { gap: t.space.xs },
}));
