import type { DeadlineItem } from './deadline-model';
import { ScheduleHomeworkRow } from './schedule-homework-row';
import type { HomeworkStates } from './use-homework-states';

export type DayHomeworksProps = {
  /** Homeworks due on one day. */
  items: readonly DeadlineItem[];
  /** «фото не сдано», «новое» of the homeworks (`useHomeworkStates`). */
  states?: HomeworkStates;
  /** The server-corrected clock, for «просрочено». */
  now: number;
  onOpenHomework: (item: DeadlineItem) => void;
  /** Something stands under the last row. */
  divided?: boolean;
};

/**
 * The homework deadlines of one calendar day (the day panel of the schedule), after its lessons and without a caption over them: the rows of the list
 * under the month, without the day, which is the title above them. All that are due that day, also the done and the overdue ones.
 */
export function DayHomeworks({ items, states, now, onOpenHomework, divided = false }: DayHomeworksProps) {
  return items.map((item, index) => (
    <ScheduleHomeworkRow key={item.id} item={item} state={states?.get(item.assignmentId)} now={now} onPress={onOpenHomework} divider={divided || index < items.length - 1} />
  ));
}
