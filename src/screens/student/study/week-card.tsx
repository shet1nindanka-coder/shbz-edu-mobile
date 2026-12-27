import { View } from 'react-native';

import type { StudentStreak } from '@/api/types';
import { keepDashes } from '@/domain/keep-together';
import { plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { AccentGradient, Card, Chip, Icon, Text } from '@/ui';

import { streakForDay, streakTexts, weekCells, weekFigures } from './streak-model';

export type WeekCardProps = {
  streak: StudentStreak;
  /** The current Moscow day (`mskToday(now)`): a cached streak from an earlier day is moved on to it. */
  today: string;
  /** Something is left to hand in: with every homework done «Сдай ДЗ на проверку» asked for what is not there (Мария). */
  hasHomework: boolean;
  /** Height of the tallest bar. Default 44; a tablet panel gives the chart the room it has. */
  barHeight?: number;
  /** Stretch the chart to fill the card (tablet panels are full height). */
  fill?: boolean;
  testID?: string;
};

/** The least an active bar takes of the chart, %: one number beside a day of ten is still a bar. */
const LEAST_BAR = 18;

/**
 * The week of the overview (docs/design/glass-over-paper.md §1a, §1b; 98 R9): bare figures and bars, so the card has a title
 * inside — «За 7 дней», with the streak chip at its right, or a grey flame where it will be: the line under the bars speaks of it — and
 * under it the figures «решено N» (green only) and, when there are any, a muted «с ошибками M»; a zero is not written, and the only
 * figure is the big one. Then one bar per day — the mint gradient for an active day, a grey stub for an empty one. Over an active bar
 * stands its count: a bar is as high as its part of the best day, and yesterday's shrank after a good today (nine of nine, round 7).
 * A week without marks has no figures: the title itself says so. Under the bars ONE line: while nothing is closed today, what
 * keeps the flame alive (the owner's always-on line); otherwise the next colour goal, as text — as a chip it was pressed. The site's week
 * sentence is the accessible name of the title and its figures; what the flame counts is the hint.
 */
export function WeekCard({ streak: cached, today, hasHomework, barHeight = 44, fill = false, testID }: WeekCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale } = useI18n();
  const copy = m.student.home;
  const weekly = {
    ...dict.student.weekly,
    weekEmpty: copy.weekEmpty,
    ...(hasHomework ? null : { keepAlive: copy.keepAliveAtLesson, igniteToday: copy.igniteAtLesson }),
  };
  const statuses = dict.studentHome.progress.statuses;
  const streak = streakForDay(cached, today);
  const texts = streakTexts(streak, weekly, locale);
  const figures = weekFigures(streak);
  const cells = weekCells(streak, dict.student.weekdaysShort, weekly);
  const max = Math.max(1, ...cells.map((cell) => cell.count));
  const shareOf = (count: number) => Math.max(LEAST_BAR, Math.round((count / max) * 100)) / 100;
  const marked = streak.solvedThisWeek > 0;
  // One big figure, then what goes with it.
  const shown = [
    { key: 'solved', n: figures.solved, word: statuses.GREEN },
    { key: 'mistakes', n: figures.mistakes, word: statuses.YELLOW },
  ].filter(({ n }) => n > 0);
  const summary = figures.solved === 0 && figures.mistakes > 0 ? `${copy.weekTitle}: ${figures.mistakes} ${statuses.YELLOW}` : texts.weekSummary;

  return (
    <Card style={[styles.card, fill ? styles.fill : null]} testID={testID}>
      <View style={styles.top}>
        <View style={styles.head}>
          <Text variant="sectionTitle" accessibilityRole="header" accessibilityLabel={summary} style={styles.title} testID="streak-week-title">
            {marked ? copy.weekTitle : weekly.weekEmpty}
          </Text>
          {streak.currentStreak > 0 ? (
            <Chip
              tone="streak"
              icon="flame"
              label={plural(locale, streak.currentStreak, weekly.dayForms)}
              accessibilityLabel={`${texts.headline}. ${weekly.teacherMarksCount}`}
              testID="streak-chip"
            />
          ) : (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="streak-flame-out">
              <Icon name="flame" size={theme.sizes.icon.md} color="textMuted" />
            </View>
          )}
        </View>
        {marked ? (
          // Spoken by the title above, as one sentence.
          <View style={styles.figures} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="streak-week-figures">
            {shown.map(({ key, n, word }, index) => (
              <View key={key} style={styles.figure}>
                <Text variant={index === 0 ? 'metric' : 'bodyBold'} color={index === 0 ? undefined : 'textMuted'} tabular testID={`streak-${key}-week`}>
                  {n}
                </Text>
                <Text variant="body" color="textMuted" numberOfLines={1} style={styles.word}>
                  {word}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={[styles.chart, fill ? styles.chartFill : null]}>
        {cells.map((cell) => (
          <View key={cell.date} accessible accessibilityRole="image" accessibilityLabel={cell.accessibilityLabel} style={[styles.column, fill ? styles.columnFill : null]}>
            {/* The figure stands on its bar: above it is the rest of the box, whose height is the chart's and one line. */}
            <View style={[styles.barBox, fill ? styles.fill : { height: barHeight + (theme.typography.chip.lineHeight ?? theme.space.lg) }]}>
              {cell.active ? (
                <>
                  <Text
                    variant="chip"
                    color={cell.isToday ? 'textStrong' : 'textMuted'}
                    tabular
                    numberOfLines={1}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                    testID={`streak-day-count-${cell.date}`}
                  >
                    {cell.count}
                  </Text>
                  <View style={[styles.barPart, { flexGrow: shareOf(cell.count) }]}>
                    <AccentGradient style={styles.bar} />
                  </View>
                </>
              ) : (
                <View style={[styles.barPart, styles.barEmpty]} />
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
        // «Сегодня сделано 3 номера» is what today's bar says.
        <Text variant="small" color="textMuted" accessibilityLabel={[texts.solvedToday, texts.goalTitle, texts.goalHint].filter(Boolean).join('. ')} testID="streak-goal">
          {texts.goalTitle}
        </Text>
      )}
      <Hint>
        <Text variant="hint">{keepDashes(copy.streakHint)}</Text>
      </Hint>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  top: { gap: t.space.xs },
  title: { flex: 1, minWidth: 0 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space.lg, rowGap: t.space.xxs },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.xs, flexShrink: 1 },
  word: { flexShrink: 1 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space.sm },
  // A tablet panel gives the chart all the height that is left: the columns stretch, the bars grow from the bottom.
  chartFill: { flex: 1, minHeight: 0, alignItems: 'stretch' },
  columnFill: { justifyContent: 'flex-end' },
  column: { flex: 1, alignItems: 'center', gap: t.space.xs },
  barBox: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
  // Its share of what the figure leaves; the shares of a column make less than one, and the rest of the box stays empty over it.
  barPart: { alignSelf: 'stretch', flexBasis: 0, flexShrink: 1 },
  bar: { flex: 1, borderRadius: t.radii.sm },
  barEmpty: { flexBasis: 'auto', height: t.sizes.progress.sm, borderRadius: t.radii.sm, backgroundColor: t.colors.soft2 },
}));
