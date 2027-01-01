import type { ReactNode, Ref } from 'react';
import { View, type LayoutChangeEvent, type ViewInstance } from 'react-native';

import { formatDayKey } from '@/domain/dates';
import { dayKeyOf } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Enter, IconButton, PressableScale, Text, TextButton } from '@/ui';

/** A calendar month: `monthIndex` 0 – 11. */
export type CalendarMonth = { year: number; monthIndex: number };

/** One day of the grid. What counts as a lesson, an own lesson or a deadline is the caller's rule. */
export type CalendarDayCell = {
  key: string;
  day: number;
  isToday: boolean;
  lessons: number;
  /** An own lesson that day: a solid dot; any other lesson draws a ring. */
  ownLesson: boolean;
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

export type MonthCalendarProps = {
  /** The weeks of `month`, Monday first, `null` where no day is drawn (the neighbouring months). */
  weeks: readonly (readonly (CalendarDayCell | null)[])[];
  month: CalendarMonth;
  /** The picked day; null = nothing picked. */
  selectedKey: string | null;
  /** What a solid dot means for this viewer, read with the day («ваше занятие», «вы ведёте»). */
  ownLessonLabel: string;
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
 * Calendly / Cal.com): Monday first, no days of the neighbouring months. A day with something on it is filled,
 * the picked day is dark, today has a ring. Under the number: a dot for a lesson (solid — an own one, a ring —
 * any other) and a diamond for a homework deadline (red while something due that day is his to do, green while all that is open waits for
 * the teacher, grey when all is done). The marks
 * have no legend under the grid: a screen reader hears them with the day. A day of the student's month that is over is pale: as
 * bright as the days ahead, a lesson he had not signed up for looked like one he had missed. The picked day's panel follows in
 * the same card — there is no day popup.
 */
export function MonthCalendar({
  weeks,
  month,
  selectedKey,
  ownLessonLabel,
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

  const cellLabel = (cell: CalendarDayCell): string =>
    [
      formatDayKey(cell.key, 'dayMonth', locale) ?? String(cell.day),
      cell.isToday ? t.today : null,
      cell.lessons > 0 ? format(t.dayAriaLessons, { n: cell.lessons }) : null,
      cell.ownLesson ? ownLessonLabel : null,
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
          <IconButton icon="chevronLeft" variant="ghost" accessibilityLabel={t.prevMonth} onPress={() => onChangeMonth(-1)} testID="calendar-prev" />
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
              <View key={index} style={styles.row}>
                {week.map((cell, column) =>
                  cell ? (
                    <DayCell key={cell.key} cell={cell} selected={cell.key === selectedKey} label={cellLabel(cell)} onPress={onSelectDay} />
                  ) : (
                    <View key={`empty-${column}`} style={styles.cellSlot} />
                  ),
                )}
              </View>
            ))}
          </View>
        </Enter>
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

function DayCell({ cell, selected, label, onPress }: { cell: CalendarDayCell; selected: boolean; label: string; onPress: (key: string) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const deadlines = cell.deadlines ?? 0;
  const hasEvents = cell.lessons > 0 || deadlines > 0;
  // Over, and not picked: the figure and the marks alone, no fill.
  const pale = Boolean(cell.past) && !selected;
  const strong = !pale && (hasEvents || cell.isToday || selected);
  const ink = selected ? theme.colors.tabActiveText : pale ? theme.colors.textMuted : theme.colors.textStrong;
  const calm = selected ? theme.colors.tabActiveText : theme.colors.textMuted;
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
        style={[styles.cell, hasEvents && !pale ? styles.filled : null, cell.isToday && !selected ? styles.today : null, selected ? styles.selected : null]}
      >
        <Text variant={strong ? 'bodyBold' : 'bodyMedium'} tabular color={selected ? 'tabActiveText' : strong ? 'textStrong' : 'textMuted'}>
          {cell.day}
        </Text>
        {/* The marks' row keeps its height on an empty day: every number stands on one line. */}
        <View style={styles.marks}>
          {cell.lessons > 0 ? (
            <View
              testID={cell.ownLesson ? 'calendar-mark-own' : 'calendar-mark-lesson'}
              style={[styles.dot, cell.ownLesson ? { backgroundColor: ink } : { borderColor: ink, borderWidth: theme.borders.interactive }]}
            />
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
    paddingVertical: t.space.xxs,
    borderRadius: t.radii.md,
  },
  filled: { backgroundColor: t.colors.tabHover },
  today: { borderWidth: t.borders.interactive, borderColor: t.colors.calRing },
  selected: { backgroundColor: t.colors.tabActiveBg },
  pressed: { opacity: 0.6 },
  marks: { height: t.space.xs, flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  dot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full },
  diamond: { width: t.space.xs - t.space.xxxs, height: t.space.xs - t.space.xxxs, borderRadius: t.space.xxxs, transform: [{ rotate: '45deg' }] },
  // The day's part of the card: a soft floor under a hairline, like the site's second column.
  dayPanel: {
    borderTopWidth: t.borders.hairline,
    borderTopColor: t.colors.line,
    backgroundColor: t.colors.softBg,
    paddingVertical: t.space.card,
  },
}));
