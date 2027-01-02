import { useMemo, type ReactNode } from 'react';

import { MonthCalendar, type MonthCalendarProps } from '@/components/month-calendar';
import { useI18n } from '@/i18n';

import { buildStaffWeeks, type ScheduleMonth, type StaffDayMark } from './schedule-logic';

export type StaffCalendarProps = Pick<MonthCalendarProps, 'dayPanelRef' | 'onDayPanelLayout'> & {
  /** What is marked on the drawn days (`staffDayMarks` / `platformDayMarks`). */
  marks: ReadonlyMap<string, StaffDayMark>;
  /** Which marks there are at all (`staffLegend`): the line under the grid names them; null — the developer, whose every mark is a ring. */
  legend: { own: boolean; other: boolean } | null;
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
 * The staff month (the shared `MonthCalendar`): a solid dot is a lesson the teacher leads, beside it how many he leads that day; a ring is any other
 * lesson, and the number at it is of all of them (102 · 9.7). A developer has no own lessons. No deadline marks.
 */
export function StaffCalendar({ marks, legend, month, todayKey, ...rest }: StaffCalendarProps) {
  const { dict, m } = useI18n();
  const t = m.common.schedule;
  const weeks = useMemo(() => buildStaffWeeks(month, marks, todayKey), [month, marks, todayKey]);
  return (
    <MonthCalendar
      {...rest}
      weeks={weeks}
      month={month}
      ownLessonLabel={dict.schedule.calendar.legendMineTeacher}
      ownLessonsLabel={t.ownManyTeacher}
      legend={legend ? { own: legend.own ? t.legendOwnTeacher : undefined, other: legend.other ? t.legendOthers : undefined } : undefined}
      testID="staff-schedule-calendar"
    />
  );
}
