import { useMemo } from 'react';

import { MonthCalendar, type MonthCalendarProps } from '@/components/month-calendar';
import { useI18n } from '@/i18n';

import { buildScheduleWeeks, type ScheduleMonth } from './schedule-model';
import type { HomeworkStates } from './use-homework-states';

export type ScheduleCalendarProps = {
  /** Lessons and deadlines bucketed by device-zone day (`bucketByDay`). */
  lessonsByDay: ReadonlyMap<string, readonly { enrolled: boolean }[]>;
  deadlinesByDay: ReadonlyMap<string, readonly { status: string; assignmentId: string }[]>;
  /** What the rows of those homeworks say (`useHomeworkStates`). */
  homeworkStates: HomeworkStates;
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
 * lesson to sign up for, a diamond a homework deadline (red while something due that day is to be done by him: one that is wholly with the
 * teacher was red here, and «сдано, ждёт проверки» in the row the day opens — Вера, round 8; one with a mistake in its statement alone was green).
 */
export function ScheduleCalendar({ lessonsByDay, deadlinesByDay, homeworkStates, month, todayKey, ...rest }: ScheduleCalendarProps) {
  const { dict } = useI18n();
  const weeks = useMemo(
    () =>
      buildScheduleWeeks(month, lessonsByDay, deadlinesByDay, todayKey, ({ assignmentId }) => {
        const state = homeworkStates.get(assignmentId);
        return { settled: state?.settled === true, waits: state !== undefined && state.waits !== null };
      }),
    [month, lessonsByDay, deadlinesByDay, todayKey, homeworkStates],
  );
  return <MonthCalendar {...rest} weeks={weeks} month={month} ownLessonLabel={dict.schedule.calendar.legendMineStudent} testID="schedule-calendar" />;
}
