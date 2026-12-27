import { useEffect, useRef, type Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { ScheduleDayHead, useScheduleDayNames } from '@/components/schedule-day-head';
import { ScheduleDayJump } from '@/components/schedule-day-jump';
import { zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useLessonMove } from '@/providers';
import { makeStyles } from '@/theme';
import { Text, useEventAnnouncement } from '@/ui';

import { DayHomeworks } from './day-homeworks';
import type { DeadlineItem } from './deadline-model';
import { OverToday, ScheduleLessonRow } from './schedule-lessons';
import { relativeDay, studentToday } from './schedule-model';
import type { HomeworkStates } from './use-homework-states';

export type ScheduleDayPanelProps = {
  dayKey: string;
  lessons: readonly ScheduleLessonDto[];
  deadlines: readonly DeadlineItem[];
  /** What waits in them (`useHomeworkStates`). */
  homeworkStates?: HomeworkStates;
  /** The day offered on an empty one (`jumpDay`); null = nothing ahead. */
  jumpKey: string | null;
  /** That day has something of his own: its button says so. */
  jumpIsOwn?: boolean;
  now: number;
  onJump: (dayKey: string) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  onOpenHomework: (item: DeadlineItem) => void;
  /** Where what is over today begins, folded or not; null — it stands with the rest of the day. */
  overRef?: Ref<ViewInstance>;
  /** «Прошедшие занятия» of today (`OverToday`). */
  overOpen: boolean;
  onToggleOver: () => void;
  /** «Прошедшие занятия» of today has been unfolded: the owner of the scroller brings the rows into sight. */
  onUnfoldOver: (rows: ViewInstance | null, toggle: ViewInstance | null) => void;
  /** For `useDayRoom`; give the panel `key={dayKey}`, or a day as high as the one before it says nothing. */
  onHeight?: (dayKey: string, height: number) => void;
};

/**
 * The picked day under the month (site: the second part of the calendar card): «Сегодня» or the weekday
 * over the date («21 декабря, понедельник» under «Сегодня» / «Завтра», the order from the dictionary), then
 * the day's lessons and its homework deadlines as rows, without captions: a lesson starts with its time, a homework says «до
 * 23:59» and «0/3». An own lesson says so in its row — here nothing else does.
 *
 * Today begins with his own lessons, the one that is on first, then those of others and the homeworks; what is over is last
 * (`studentToday`): by time alone two finished lessons of others pushed the running one under the dock (Артём). Any other day is whole and by time. An empty
 * day says so and leads to the nearest one that has something — of his own, when there is any: «Ближайшее — сегодня» led a newcomer to
 * lessons of others, with hers three days away (Вера).
 */
export function ScheduleDayPanel({
  dayKey,
  lessons,
  deadlines,
  homeworkStates,
  jumpKey,
  jumpIsOwn = false,
  now,
  onJump,
  onOpenLesson,
  onOpenHomework,
  overRef,
  overOpen,
  onToggleOver,
  onUnfoldOver,
  onHeight,
}: ScheduleDayPanelProps) {
  const styles = useStyles();
  const { dict, m, zone } = useI18n();
  const moveOf = useLessonMove();
  const order = dayKey === zonedDayKey(now, zone) ? studentToday(lessons) : null;
  // Nothing on and nothing ahead: today is a day like the others.
  const split = order !== null && order.ahead.length > 0 ? order : { ahead: lessons, over: [], folds: false };

  const rows = (part: readonly ScheduleLessonDto[], followed: boolean) =>
    part.map((lesson, index) => (
      <ScheduleLessonRow key={lesson.id} lesson={lesson} moved={moveOf(lesson) !== null} onPress={onOpenLesson} divider={followed || index < part.length - 1} />
    ));

  return (
    <View onLayout={onHeight ? (event) => onHeight(dayKey, event.nativeEvent.layout.height) : undefined} testID="schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relativeDay(dayKey, now, zone, dict.schedule.calendar)} testID="schedule-day" />

      {lessons.length === 0 && deadlines.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="body" color="textMuted" testID="schedule-day-empty">
            {m.student.schedule.dayEmpty}
          </Text>
          {jumpKey ? <ScheduleDayJump dayKey={jumpKey} pickedKey={dayKey} now={now} onJump={onJump} label={jumpIsOwn ? m.student.schedule.jumpMine : undefined} testID="schedule-day-jump" /> : null}
        </View>
      ) : (
        <>
          {rows(split.ahead, deadlines.length > 0 || split.over.length > 0)}
          <DayHomeworks items={deadlines} states={homeworkStates} now={now} onOpenHomework={onOpenHomework} divided={split.over.length > 0} />
          {split.over.length > 0 ? (
            <View ref={overRef} collapsable={false}>
              {split.folds ? <OverToday lessons={split.over} open={overOpen} onToggle={onToggleOver} onOpenLesson={onOpenLesson} onUnfold={onUnfoldOver} /> : rows(split.over, false)}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

/**
 * A screen reader hears one line when another day is opened («Выбрано: …»), not the panel. Asked by the page, not by the panel: under
 * a month that has not the picked day there is no panel, and the next tap brings it anew. `dayKey` — null while there is none.
 */
export function useDaySpoken(dayKey: string | null, now: number): void {
  const { dict, zone } = useI18n();
  const last = useRef(dayKey);
  const names = useScheduleDayNames(dayKey ?? '', dayKey === null ? null : relativeDay(dayKey, now, zone, dict.schedule.calendar));
  const announce = useEventAnnouncement();
  const spoken = format(dict.schedule.calendar.selectedAnnounce, { day: `${names.kicker}, ${names.title}` });
  useEffect(() => {
    if (dayKey === null || last.current === dayKey) return;
    last.current = dayKey;
    announce(spoken);
  }, [dayKey, spoken, announce]);
}

const useStyles = makeStyles((t) => ({
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
}));
