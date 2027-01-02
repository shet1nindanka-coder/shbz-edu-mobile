import { useMemo } from 'react';

import { MonthCalendar, type MonthCalendarProps } from '@/components/month-calendar';
import type { CalendarWeeks } from '@/domain/calendar-weeks';
import { useI18n } from '@/i18n';

import { buildScheduleWeeks, type ScheduleMonth } from './schedule-model';
import type { HomeworkStates } from './use-homework-states';

export type ScheduleCalendarProps = {
  /** The drawn weeks (`studentMonth`). */
  weeks: CalendarWeeks;
  /** The weeks before the one of today are left out of them: ‹ brings them, and says so (102 · 4.10). */
  folded: boolean;
  /** Which marks the whole schedule has (`marksIn`): so many words stand under the grid (102 · 1.13). */
  marks: { own: boolean; other: boolean; deadline: boolean };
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
 * The student's month (the shared `MonthCalendar`): a solid dot is a lesson the student is in — from two on with their number (102 · 9.7) —, a ring an open
 * lesson to sign up for, a diamond a homework deadline (red while something due that day is to be done by him: one that is wholly with the
 * teacher was red here, and «сдано, ждёт проверки» in the row the day opens — Вера, round 8; one with a mistake in its statement alone was green).
 */
export function ScheduleCalendar({ weeks: days, folded, marks, lessonsByDay, deadlinesByDay, homeworkStates, month, todayKey, ...rest }: ScheduleCalendarProps) {
  const { dict, m } = useI18n();
  const weeks = useMemo(
    () =>
      buildScheduleWeeks(days, month, lessonsByDay, deadlinesByDay, todayKey, ({ assignmentId }) => {
        const state = homeworkStates.get(assignmentId);
        return { settled: state?.settled === true, waits: state !== undefined && state.waits !== null };
      }),
    [days, month, lessonsByDay, deadlinesByDay, todayKey, homeworkStates],
  );
  const words = m.common.schedule;
  return (
    <MonthCalendar
      {...rest}
      weeks={weeks}
      month={month}
      ownLessonLabel={dict.schedule.calendar.legendMineStudent}
      ownLessonsLabel={words.ownManyStudent}
      legend={{
        own: marks.own ? words.legendOwnStudent : undefined,
        other: marks.other ? words.legendOpen : undefined,
        deadline: marks.deadline ? words.legendDeadline : undefined,
      }}
      prevLabel={folded ? m.student.schedule.monthStart : undefined}
      testID="schedule-calendar"
    />
  );
}
