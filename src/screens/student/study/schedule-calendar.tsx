import { useMemo } from 'react';

import { MonthCalendar, type MonthCalendarProps } from '@/components/month-calendar';
import { useI18n } from '@/i18n';

import { buildScheduleWeeks, type ScheduleMonth } from './schedule-model';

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
} & Pick<MonthCalendarProps, 'dayPanel' | 'dayPanelRef' | 'onDayPanelLayout' | 'bare'>;

/**
 * The student's month (the shared `MonthCalendar`): a solid dot is a lesson the student is in, a ring an open
 * lesson to sign up for, a diamond a homework deadline (red while something due that day is not done).
 */
export function ScheduleCalendar({ lessonsByDay, deadlinesByDay, month, todayKey, ...rest }: ScheduleCalendarProps) {
  const { dict } = useI18n();
  const weeks = useMemo(
    () => buildScheduleWeeks(month, lessonsByDay, deadlinesByDay, todayKey),
    [month, lessonsByDay, deadlinesByDay, todayKey],
  );
  return <MonthCalendar {...rest} weeks={weeks} month={month} ownLessonLabel={dict.schedule.calendar.legendMineStudent} testID="schedule-calendar" />;
}
