// The grid of every «Расписание». The pages own the rules, this file the look. What a page gives since the owner's list of 02.01.2027 (102):
//   weeks             `calendarWeeks(month)` mapped to cells, `outside` of a neighbour month (4.9), `own` and `figure` of how many lessons (9.7)
//   ownLessonsLabel   `m.common.schedule.ownManyStudent` / `ownManyTeacher`, spoken from two own lessons on
//   legend            `m.common.schedule.legend…`, each word only where the whole loaded schedule has such a thing (1.13); none for the developer
//   prevLabel         `m.student.schedule.monthStart` while the weeks before today's are folded (4.10)
// The panel of the picked day is the page's: it gives one while `isDrawn(weeks, selectedKey)`.
import type { ReactNode, Ref } from 'react';
import { View, type LayoutChangeEvent, type ViewInstance } from 'react-native';

import type { CalendarMonth } from '@/domain/calendar-weeks';
import { formatDayKey } from '@/domain/dates';
import { dayKeyOf } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme, type ColorToken } from '@/theme';
import { Card, Enter, IconButton, PressableScale, Text, TextButton } from '@/ui';

export type { CalendarMonth };

/**
 * One day of the grid. What counts as a lesson, an own lesson or a deadline is the caller's rule. A builder maps `calendarWeeks(month)`
 * (`@/domain/calendar-weeks`): `key`, `day: Number(key.slice(-2))`, `outside: isOutsideMonth(key, month)`, and what it knows of the day.
 */
export type CalendarDayCell = {
  key: string;
  day: number;
  isToday: boolean;
  /**
   * A day of a neighbour month (102 · 4.9): no fill and no weight, its marks as they are — of a day that is over they are muted too, so «another month»
   * and «over» never look alike. Today keeps its ring, the picked day is dark. A tap picks it and turns no month.
   */
  outside?: boolean;
  /** All lessons of the day, the viewer's own among them: spoken, and a ring when none is his. */
  lessons: number;
  /** How many of them are the viewer's own: from one on the dot is solid, from two on they are spoken with their number. */
  own?: number;
  /** So many lessons stand for the mark (102 · 9.7): written beside it from two on — one lesson is the bare dot. */
  figure?: number;
  /** Homework deadlines that day (student): a diamond. Left out where the calendar has none. */
  deadlines?: number;
  /** A homework due that day is not done: the diamond is red. */
  incomplete?: boolean;
  /** What is open of it was sent and waits for the teacher: the diamond is green, spoken «Сдано, ждёт проверки» (100 §3). */
  withTeacher?: boolean;
  /** What is open of it has a mistake in its statement, and nobody waits for anything: the calm diamond, which is not spoken as «выполнено». */
  broken?: boolean;
  /**
   * The day is over and nothing of it can be done any more (the student's month): it steps back, but for the red of a homework
   * that is still to be done. The staff go back to past days, so their month does not say it.
   */
  past?: boolean;
};

/** The words at the marks of the legend (102 · 1.13), each only where the loaded schedule has such a thing at all — not the shown month alone. */
export type CalendarLegend = {
  /** ● «твоё занятие», «вы ведёте». */
  own?: string;
  /** ○ «открытое», «другие». */
  other?: string;
  /** ◆ «срок ДЗ», red as the one that asks for something. */
  deadline?: string;
};

export type MonthCalendarProps = {
  /** The drawn weeks, Monday first, every one whole (`calendarWeeks`). */
  weeks: readonly (readonly CalendarDayCell[])[];
  month: CalendarMonth;
  /** The picked day; null = nothing picked. */
  selectedKey: string | null;
  /** What a solid dot means for this viewer, read with the day («ваше занятие», «вы ведёте»). */
  ownLessonLabel: string;
  /** The same of several, with {n}: «твоих: {n}», «вы ведёте: {n}»; without it every number is read as one. */
  ownLessonsLabel?: string;
  /** One line under the last week, a `<Hint>`; without a word in it, or without it, there is none. */
  legend?: CalendarLegend;
  /** What ‹ of the month does when it does not turn the month: «Показать начало месяца» while the weeks before today's are folded (102 · 4.10). */
  prevLabel?: string;
  onChangeMonth: (delta: -1 | 1) => void;
  onSelectDay: (dayKey: string) => void;
  /** «Сегодня» next to the arrows, shown while the month or the day is not today's. */
  onToday?: () => void;
  /** The picked day's content, under the month in the same card (site: one card of two parts). */
  dayPanel?: ReactNode;
  /**
   * The panel's place and its changes, for the screen that scrolls it into view after a tap on a day: both
   * come from `useDayPanelReveal()` (`@/components/day-panel-reveal`).
   */
  dayPanelRef?: Ref<ViewInstance>;
  onDayPanelLayout?: (event: LayoutChangeEvent) => void;
  /** Draw without a card of its own: inside a tablet panel. */
  bare?: boolean;
  testID: string;
};

/**
 * The month of a schedule — the student's and the staff's (site `components/deadlines-calendar.tsx`, after
 * Calendly / Cal.com): Monday first, every week whole, the days of the neighbour months pale with their marks (102 · 4.9). A day with something on it
 * is filled, the picked day is dark, today has a ring. Under the number: a dot for a lesson (solid — an own one, a ring —
 * any other), beside it how many they are from two on, and a diamond for a homework deadline (red while something due that day is his to do,
 * green while all that is open waits for the teacher, grey when all is done). What the marks mean stands in one line under the grid while the hints are
 * on (102 · 1.13: a newcomer took the rings for lessons of her own); a screen reader hears it with the day. A day of the student's month that is over is
 * pale: as bright as the days ahead, a lesson he had not signed up for looked like one he had missed. The picked day's panel follows in
 * the same card — there is no day popup.
 */
export function MonthCalendar({
  weeks,
  month,
  selectedKey,
  ownLessonLabel,
  ownLessonsLabel,
  legend,
  prevLabel,
  onChangeMonth,
  onSelectDay,
  onToday,
  dayPanel,
  dayPanelRef,
  onDayPanelLayout,
  bare = false,
  testID,
}: MonthCalendarProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = dict.schedule.calendar;
  const monthLabel = formatDayKey(dayKeyOf(month.year, month.monthIndex, 1), 'monthYear', locale) ?? '';
  const monthTitle = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  const ownLabel = (own: number): string | null => (own === 0 ? null : own === 1 || !ownLessonsLabel ? ownLessonLabel : format(ownLessonsLabel, { n: own }));
  const cellLabel = (cell: CalendarDayCell): string =>
    [
      formatDayKey(cell.key, 'dayMonth', locale) ?? String(cell.day),
      cell.isToday ? t.today : null,
      cell.lessons > 0 ? format(t.dayAriaLessons, { n: cell.lessons }) : null,
      ownLabel(cell.own ?? 0),
      cell.deadlines ? format(m.common.schedule.homeworks, { n: cell.deadlines }) : null,
      cell.deadlines ? (cell.incomplete ? t.legendIncomplete : cell.withTeacher ? t.legendHandedIn : cell.broken ? m.studentWork.list.broken : m.common.deadline.done) : null,
    ]
      .filter(Boolean)
      .join(', ');

  const content = (
    <>
      <View style={[styles.grid, styles.gridInset]}>
        <View style={styles.header}>
          <Text variant="calendarMonth" numberOfLines={1} accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.month} testID="calendar-month">
            {monthTitle}
          </Text>
          {onToday ? <TextButton label={t.today} onPress={onToday} testID="calendar-today" /> : null}
          <IconButton icon="chevronLeft" variant="ghost" accessibilityLabel={prevLabel ?? t.prevMonth} onPress={() => onChangeMonth(-1)} testID="calendar-prev" />
          <IconButton icon="chevronRight" variant="ghost" accessibilityLabel={t.nextMonth} onPress={() => onChangeMonth(1)} testID="calendar-next" />
        </View>

        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {dict.student.weekdaysShort.map((label) => (
            <Text key={label} variant="chip" color="textMuted" align="center" numberOfLines={1} style={styles.weekday}>
              {label.toLocaleLowerCase()}
            </Text>
          ))}
        </View>

        {/* The key replays the entrance when the month changes. */}
        <Enter key={`${month.year}-${month.monthIndex}`} duration={180} offset={6} style={styles.weeks}>
          <View accessibilityLabel={format(t.gridAria, { month: monthLabel })} style={styles.weeks}>
            {weeks.map((week, index) => (
              // By its first day: weeks that are unfolded above the others leave those where they are.
              <View key={week[0]?.key ?? index} style={styles.row}>
                {week.map((cell) => (
                  <DayCell key={cell.key} cell={cell} selected={cell.key === selectedKey} label={cellLabel(cell)} onPress={onSelectDay} />
                ))}
              </View>
            ))}
          </View>
        </Enter>
        {legend ? <Legend {...legend} /> : null}
      </View>
      {dayPanel ? (
        <View ref={dayPanelRef} onLayout={onDayPanelLayout} style={[styles.dayPanel, bare ? styles.fill : null]}>
          {dayPanel}
        </View>
      ) : null}
    </>
  );

  return bare ? (
    <View testID={testID} style={styles.fill}>
      {content}
    </View>
  ) : (
    <Card padded={false} testID={testID} style={styles.card}>
      {content}
    </Card>
  );
}

/** Three digits have no room in a day of a small phone, and say no more than «a lot». */
const FIGURE_MAX = 99;

function DayCell({ cell, selected, label, onPress }: { cell: CalendarDayCell; selected: boolean; label: string; onPress: (key: string) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const deadlines = cell.deadlines ?? 0;
  const hasEvents = cell.lessons > 0 || deadlines > 0;
  // Over, and not picked: the figure and the marks alone, no fill.
  const pale = Boolean(cell.past) && !selected;
  // Of another month: the same without a fill, but its marks keep their ink.
  const stepsBack = pale || (Boolean(cell.outside) && !selected);
  const strong = selected || (!stepsBack && (hasEvents || cell.isToday));
  const ink: ColorToken = selected ? 'tabActiveText' : pale ? 'textMuted' : 'textStrong';
  const calm = selected ? theme.colors.tabActiveText : theme.colors.textMuted;
  const isOwn = (cell.own ?? 0) > 0;
  const figure = Math.min(cell.figure ?? 0, FIGURE_MAX);
  return (
    <View style={styles.cellSlot}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={() => onPress(cell.key)}
        scaleTo={1}
        pressedStyle={styles.pressed}
        testID={`calendar-day-${cell.key}`}
        style={[styles.cell, hasEvents && !stepsBack ? styles.filled : null, cell.isToday && !selected ? styles.today : null, selected ? styles.selected : null]}
      >
        <Text variant={strong ? 'bodyBold' : 'bodyMedium'} tabular color={selected ? 'tabActiveText' : strong ? 'textStrong' : 'textMuted'}>
          {cell.day}
        </Text>
        {/* The marks' row keeps its height on an empty day, and holds a figure: every number stands on one line. */}
        <View style={styles.marks}>
          {cell.lessons > 0 ? (
            <View testID={isOwn ? 'calendar-mark-own' : 'calendar-mark-lesson'} style={[styles.dot, isOwn ? { backgroundColor: theme.colors[ink] } : [styles.ring, { borderColor: theme.colors[ink] }]]} />
          ) : null}
          {cell.lessons > 0 && figure > 1 ? (
            <Text variant="calendarCount" color={ink} testID="calendar-mark-count">
              {figure}
            </Text>
          ) : null}
          {deadlines > 0 ? (
            <View
              testID={cell.incomplete ? 'calendar-mark-late' : cell.withTeacher ? 'calendar-mark-sent' : 'calendar-mark-ok'}
              style={[styles.diamond, { backgroundColor: cell.incomplete ? theme.colors.calLateMark : cell.withTeacher ? theme.colors.calSentMark : calm }]}
            />
          ) : null}
        </View>
      </PressableScale>
    </View>
  );
}

/** What the marks mean. An explanation, so a `<Hint>`; every day says it aloud, so it is not read again. */
function Legend({ own, other, deadline }: CalendarLegend) {
  const styles = useStyles();
  const theme = useTheme();
  const items = [
    { key: 'own', word: own, mark: <View style={[styles.dot, { backgroundColor: theme.colors.textStrong }]} /> },
    { key: 'other', word: other, mark: <View style={[styles.dot, styles.ring, { borderColor: theme.colors.textStrong }]} /> },
    { key: 'deadline', word: deadline, mark: <View style={[styles.diamond, { backgroundColor: theme.colors.calLateMark }]} /> },
  ].filter((item) => item.word);
  if (items.length === 0) return null;
  return (
    <Hint>
      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="calendar-legend">
        {items.map((item) => (
          <View key={item.key} style={styles.legendItem} testID={`calendar-legend-${item.key}`}>
            {item.mark}
            <Text variant="small" color="textMuted">
              {item.word}
            </Text>
          </View>
        ))}
      </View>
    </Hint>
  );
}

const useStyles = makeStyles((t) => ({
  card: { overflow: 'hidden' },
  // In a tablet panel the soft floor of the day runs down to the panel's edge, whatever stands on it.
  fill: { flexGrow: 1 },
  grid: { gap: t.space.xxs },
  // The month's name (inset by `sm` more) stands on the same edge as the day panel under the grid.
  gridInset: { paddingHorizontal: t.space.card - t.space.sm, paddingTop: t.space.sm, paddingBottom: t.space.md },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: t.sizes.minTouch, paddingLeft: t.space.sm, gap: t.space.xxs },
  month: { flex: 1, minWidth: 0 },
  weeks: { gap: t.space.xxs },
  row: { flexDirection: 'row' },
  weekday: { flex: 1 },
  cellSlot: { flex: 1, minWidth: 0, paddingHorizontal: t.space.xxxs },
  cell: {
    minHeight: t.sizes.control.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xxxs,
    // The figure, the line of the marks and the ring of today are 38 points together: with more around them the week of today would be higher than the others.
    paddingVertical: t.space.xxxs,
    borderRadius: t.radii.md,
  },
  filled: { backgroundColor: t.colors.tabHover },
  today: { borderWidth: t.borders.interactive, borderColor: t.colors.calRing },
  selected: { backgroundColor: t.colors.tabActiveBg },
  pressed: { opacity: 0.6 },
  // As high as a figure in every cell: with a larger text of the phone it only stands out of the line.
  marks: { height: t.space.md, flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  dot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full },
  ring: { borderWidth: t.borders.interactive },
  diamond: { width: t.space.xs - t.space.xxxs, height: t.space.xs - t.space.xxxs, borderRadius: t.space.xxxs, transform: [{ rotate: '45deg' }] },
  // On the edge of the month's name; it breaks between the marks, never between a mark and its word.
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.md, rowGap: t.space.xxxs, paddingHorizontal: t.space.sm, paddingTop: t.space.xxs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  // The day's part of the card: a soft floor under a hairline, like the site's second column.
  dayPanel: {
    borderTopWidth: t.borders.hairline,
    borderTopColor: t.colors.line,
    backgroundColor: t.colors.softBg,
    paddingVertical: t.space.card,
  },
}));
