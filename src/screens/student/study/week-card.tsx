import { View } from 'react-native';

import type { StudentStreak } from '@/api/types';
import { keepDashes } from '@/domain/keep-together';
import { plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { AccentGradient, Card, Chip, Text } from '@/ui';

import { streakForDay, streakTexts, weekCells, weekFigures } from './streak-model';

export type WeekCardProps = {
  streak: StudentStreak;
  /** The current Moscow day (`mskToday(now)`): a cached streak from an earlier day is moved on to it. */
  today: string;
  /** Height of the tallest bar. Default 44; a tablet panel gives the chart the room it has. */
  barHeight?: number;
  /** Stretch the chart to fill the card (tablet panels are full height). */
  fill?: boolean;
  testID?: string;
};

/**
 * The week of the overview (docs/design/glass-over-paper.md §1a; 93-sync-student §2.7): the figures «решено N»
 * (green only) and, when there are any, a muted «с ошибками M»; the streak chip; one bar per day — the mint
 * gradient for an active day, a grey stub for an empty one. Under the bars ONE line: while nothing is closed
 * today, what keeps the flame alive (the owner's always-on line); otherwise the next colour goal as a chip.
 * The site's week sentence is the accessible name of the figures; «Засчитываются и отметки учителя» is the hint.
 */
export function WeekCard({ streak: cached, today, barHeight = 44, fill = false, testID }: WeekCardProps) {
  const styles = useStyles();
  const { dict, locale } = useI18n();
  const weekly = dict.student.weekly;
  const statuses = dict.studentHome.progress.statuses;
  const streak = streakForDay(cached, today);
  const texts = streakTexts(streak, weekly, locale);
  const figures = weekFigures(streak);
  const cells = weekCells(streak, dict.student.weekdaysShort, weekly);
  const max = Math.max(1, ...cells.map((cell) => cell.count));

  return (
    <Card style={[styles.card, fill ? styles.fill : null]} testID={testID}>
      <View style={styles.head}>
        <View accessible accessibilityRole="header" accessibilityLabel={texts.weekSummary} style={styles.figures} testID="streak-week-figures">
          <View style={styles.figure}>
            <Text variant="metric" tabular testID="streak-solved-week">
              {figures.solved}
            </Text>
            <Text variant="body" color="textMuted" numberOfLines={1} style={styles.word}>
              {statuses.GREEN}
            </Text>
          </View>
          {figures.mistakes > 0 ? (
            <View style={styles.figure}>
              <Text variant="bodyBold" color="textMuted" tabular testID="streak-mistakes-week">
                {figures.mistakes}
              </Text>
              <Text variant="body" color="textMuted" numberOfLines={1} style={styles.word}>
                {statuses.YELLOW}
              </Text>
            </View>
          ) : null}
        </View>
        {streak.currentStreak > 0 ? (
          <Chip
            tone="streak"
            icon="flame"
            label={plural(locale, streak.currentStreak, weekly.dayForms)}
            accessibilityLabel={`${texts.headline}. ${weekly.teacherMarksCount}`}
            testID="streak-chip"
          />
        ) : null}
      </View>

      <View style={[styles.chart, fill ? styles.chartFill : null]}>
        {cells.map((cell) => (
          <View key={cell.date} accessible accessibilityRole="image" accessibilityLabel={cell.accessibilityLabel} style={[styles.column, fill ? styles.columnFill : null]}>
            <View style={[styles.barBox, fill ? styles.fill : { height: barHeight }]}>
              {cell.active ? (
                <AccentGradient
                  style={[styles.bar, { height: `${Math.max(18, Math.round((cell.count / max) * 100))}%` }]}
                />
              ) : (
                <View style={[styles.bar, styles.barEmpty]} />
              )}
            </View>
            <Text
              variant="chip"
              color={cell.isToday ? 'textStrong' : 'textMuted'}
              numberOfLines={1}
              accessibilityElementsHidden
              importantForAccessibility="no"
              testID={cell.isToday ? 'streak-week-today' : undefined}
            >
              {cell.label.toLocaleLowerCase()}
            </Text>
          </View>
        ))}
      </View>

      {texts.todayAction ? (
        <Text variant="small" color="textMuted" testID="streak-today-action">
          {keepDashes(texts.todayAction)}
        </Text>
      ) : (
        <View style={styles.goal}>
          <Chip
            tone="muted"
            label={texts.goalTitle}
            accessibilityLabel={texts.goalHint ? `${texts.goalTitle}. ${texts.goalHint}` : texts.goalTitle}
            testID="streak-goal"
          />
        </View>
      )}
      <Hint>
        <Text variant="hint">{weekly.teacherMarksCount}</Text>
      </Hint>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  figures: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space.lg, rowGap: t.space.xxs },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.xs, flexShrink: 1 },
  word: { flexShrink: 1 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.sm },
  // A tablet panel gives the chart all the height that is left: the columns stretch, the bars grow from the bottom.
  chartFill: { flex: 1, minHeight: 0, alignItems: 'stretch' },
  columnFill: { justifyContent: 'flex-end' },
  column: { flex: 1, alignItems: 'center', gap: t.space.xs },
  barBox: { alignSelf: 'stretch', justifyContent: 'flex-end' },
  bar: { alignSelf: 'stretch', borderRadius: t.radii.sm },
  barEmpty: { height: t.sizes.progress.sm, backgroundColor: t.colors.soft2 },
  goal: { flexDirection: 'row' },
}));
