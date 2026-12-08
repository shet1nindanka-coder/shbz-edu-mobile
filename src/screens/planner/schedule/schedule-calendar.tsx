import { useMemo, type ReactNode } from 'react';

import type { ScheduleLessonDto } from '@/api/types';
import { MonthCalendar } from '@/components/month-calendar';
import { useI18n } from '@/i18n';

import { buildStaffWeeks, type ScheduleMonth, type StaffRole } from './schedule-logic';

export type StaffCalendarProps = {
  /** Lessons bucketed by device-zone day (`lessonsByDay`). */
  byDay: ReadonlyMap<string, readonly Pick<ScheduleLessonDto, 'enrolled' | 'canOpenBoard'>[]>;
  role: StaffRole;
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
export function StaffCalendar({ byDay, role, month, todayKey, ...rest }: StaffCalendarProps) {
  const { dict } = useI18n();
  const weeks = useMemo(() => buildStaffWeeks(month, byDay, todayKey, role), [month, byDay, todayKey, role]);
  return <MonthCalendar {...rest} weeks={weeks} month={month} ownLessonLabel={dict.schedule.calendar.legendMineTeacher} testID="staff-schedule-calendar" />;
}
