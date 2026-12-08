import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatDayKey } from '@/domain/dates';
import { dayKeyOf } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Enter, IconButton, PressableScale, Text, TextButton } from '@/ui';

import { buildScheduleWeeks, type ScheduleDayCell, type ScheduleMonth } from './schedule-model';

export type ScheduleCalendarProps = {
  /** Lessons and deadlines bucketed by device-zone day (`bucketByDay`). */
  lessonsByDay: ReadonlyMap<string, readonly { enrolled: boolean }[]>;
  deadlinesByDay: ReadonlyMap<string, readonly { status: string }[]>;
  month: ScheduleMonth;
  todayKey: string;
  /** The picked day; null = nothing picked (a calendar without a day panel). */
  selectedKey: string | null;
  onChangeMonth: (delta: -1 | 1) => void;
  onSelectDay: (dayKey: string) => void;
  /** «Сегодня» next to the arrows, shown while the month or the day is not today's. */
  onToday?: () => void;
  /** The picked day's content, under the month in the same card (site: one card of two parts). */
  dayPanel?: ReactNode;
  /** Draw without a card of its own: inside a tablet panel. */
  bare?: boolean;
};

/**
 * The month of the schedule (site `components/deadlines-calendar.tsx`, after Calendly / Cal.com): Monday
 * first, no days of the neighbouring months. A day with something on it is filled, the picked day is dark,
 * today has a ring. Under the number: a dot for a lesson (solid — the student's own, a ring — an open one)
 * and a diamond for a homework deadline (red while something due that day is not done). The marks have no
 * legend under the grid: a screen reader hears them with the day. The picked day's panel follows in the
 * same card — there is no day popup.
 */
export function ScheduleCalendar({
  lessonsByDay,
  deadlinesByDay,
  month,
  todayKey,
  selectedKey,
  onChangeMonth,
  onSelectDay,
  onToday,
  dayPanel,
  bare = false,
}: ScheduleCalendarProps) {
  const styles = useStyles();
  const { dict, locale } = useI18n();
  const t = dict.schedule.calendar;
  const weeks = useMemo(
    () => buildScheduleWeeks(month, lessonsByDay, deadlinesByDay, todayKey),
    [month, lessonsByDay, deadlinesByDay, todayKey],
  );
  const monthLabel = formatDayKey(dayKeyOf(month.year, month.monthIndex, 1), 'monthYear', locale) ?? '';
  const monthTitle = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  const cellLabel = (cell: ScheduleDayCell): string =>
    [
      format(t.dayAria, { date: formatDayKey(cell.key, 'dayMonth', locale) ?? String(cell.day) }),
      cell.isToday ? t.today : null,
      cell.lessons > 0 ? format(t.dayAriaLessons, { n: cell.lessons }) : null,
      cell.ownLesson ? t.legendMineStudent : null,
      cell.deadlines > 0 ? format(t.dayAriaDeadlines, { n: cell.deadlines }) : null,
      cell.incomplete ? t.legendIncomplete : null,
    ]
      .filter(Boolean)
      .join(', ');

  const content = (
    <>
      <View style={[styles.grid, bare ? null : styles.gridInset]}>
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
      {dayPanel ? <View style={styles.dayPanel}>{dayPanel}</View> : null}
    </>
  );

  return bare ? (
    <View testID="schedule-calendar">{content}</View>
  ) : (
    <Card padded={false} testID="schedule-calendar" style={styles.card}>
      {content}
    </Card>
  );
}

function DayCell({ cell, selected, label, onPress }: { cell: ScheduleDayCell; selected: boolean; label: string; onPress: (key: string) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const hasEvents = cell.lessons > 0 || cell.deadlines > 0;
  const ink = selected ? theme.colors.tabActiveText : theme.colors.textStrong;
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
        style={[styles.cell, hasEvents ? styles.filled : null, cell.isToday && !selected ? styles.today : null, selected ? styles.selected : null]}
      >
        <Text
          variant={hasEvents || cell.isToday || selected ? 'bodyBold' : 'bodyMedium'}
          tabular
          color={selected ? 'tabActiveText' : hasEvents || cell.isToday ? 'textStrong' : 'textMuted'}
        >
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
          {cell.deadlines > 0 ? (
            <View
              testID={cell.incomplete ? 'calendar-mark-late' : 'calendar-mark-ok'}
              style={[styles.diamond, { backgroundColor: cell.incomplete ? theme.colors.calLateMark : theme.colors.calOkMark }]}
            />
          ) : null}
        </View>
      </PressableScale>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { overflow: 'hidden' },
  grid: { gap: t.space.xxs },
  gridInset: { paddingHorizontal: t.space.sm, paddingTop: t.space.sm, paddingBottom: t.space.md },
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
