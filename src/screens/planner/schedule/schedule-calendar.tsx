import { useMemo, type ReactNode } from 'react';

import { MonthCalendar, type MonthCalendarProps } from '@/components/month-calendar';
import { useI18n } from '@/i18n';

import { buildStaffWeeks, type ScheduleMonth, type StaffDayMark } from './schedule-logic';

export type StaffCalendarProps = Pick<MonthCalendarProps, 'dayPanelRef' | 'onDayPanelLayout'> & {
  /** What is marked on the days of the month (`staffDayMarks` / `platformDayMarks`). */
  marks: ReadonlyMap<string, StaffDayMark>;
  month: ScheduleMonth;
  todayKey: string;
  selectedKey: string;
  onChangeMonth: (delta: -1 | 1) => void;
  onSelectDay: (dayKey: string) => void;
  /** «Сегодня» next to the arrows, shown while the month or the day is not today's. */
  onToday?: () => void;
  /** The picked day's lessons, under the month in the same card (site: one card of two parts). */
  dayPanel: ReactNode;
  /** Draw without a card of its own: inside a tablet panel. */
  bare?: boolean;
};

/**
 * The staff month (the shared `MonthCalendar`): a solid dot is a lesson the teacher leads, a ring any other
 * lesson; a developer has no own lessons. No deadline marks.
 */
export function StaffCalendar({ marks, month, todayKey, ...rest }: StaffCalendarProps) {
  const { dict } = useI18n();
  const weeks = useMemo(() => buildStaffWeeks(month, marks, todayKey), [month, marks, todayKey]);
  return <MonthCalendar {...rest} weeks={weeks} month={month} ownLessonLabel={dict.schedule.calendar.legendMineTeacher} testID="staff-schedule-calendar" />;
}
