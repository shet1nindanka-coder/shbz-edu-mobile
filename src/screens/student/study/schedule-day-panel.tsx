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
import { DayFold, ScheduleLessonRow } from './schedule-lessons';
import { relativeDay, studentDay, type OwnDayKind } from './schedule-model';
import type { HomeworkStates } from './use-homework-states';

export type ScheduleDayPanelProps = {
  dayKey: string;
  lessons: readonly ScheduleLessonDto[];
  deadlines: readonly DeadlineItem[];
  /** What waits in them (`useHomeworkStates`). */
  homeworkStates?: HomeworkStates;
  /** The day offered on an empty one (`jumpDay`); null = nothing ahead. */
  jumpKey: string | null;
  /** What of his own that day has, which its button names; null — nothing. */
  jumpKind?: OwnDayKind | null;
  /** The day lies before the first one the server gives lessons of: the line that says so (`scheduleReach`). */
  reachNote?: string | null;
  now: number;
  /** ‹ and › in the head: the day before, the day after. */
  onStep: (delta: -1 | 1) => void;
  onJump: (dayKey: string) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  onOpenHomework: (item: DeadlineItem) => void;
  /** Where his own lessons that are over begin today; null — he had none yet, or it is another day. */
  overRef?: Ref<ViewInstance>;
  /** The fold of the day, the lessons of others that are over: «Другие прошедшие занятия» of today, «Другие занятия» of a past day. */
  overOpen: boolean;
  onToggleOver: () => void;
  /** It has been unfolded: the owner of the scroller brings the rows into sight. */
  onUnfoldOver: (rows: ViewInstance | null, toggle: ViewInstance | null) => void;
};

/**
 * The picked day under the month (site: the second part of the calendar card): «Сегодня» or the weekday
 * over the date («21 декабря, понедельник» under «Сегодня» / «Завтра», the order from the dictionary), then
 * the day's lessons and its homework deadlines as rows, without captions: a lesson starts with its time, a homework says «до
 * 23:59» and «0/3». An own lesson says so in its row — here nothing else does.
 *
 * In what order, and what of it stands behind one row: `studentDay`. His own lessons that are over are in sight also today. An empty
 * day says so and leads to the nearest one that has something — of his own, when there is any: «Ближайшее — сегодня» led a newcomer to
 * lessons of others, with hers three days away (Вера). Of a day the server gives no lessons of any more it is not said that it had none.
 */
export function ScheduleDayPanel({
  dayKey,
  lessons,
  deadlines,
  homeworkStates,
  jumpKey,
  jumpKind = null,
  reachNote = null,
  now,
  onStep,
  onJump,
  onOpenLesson,
  onOpenHomework,
  overRef,
  overOpen,
  onToggleOver,
  onUnfoldOver,
}: ScheduleDayPanelProps) {
  const styles = useStyles();
  const { dict, m, zone } = useI18n();
  const moveOf = useLessonMove();
  const todayKey = zonedDayKey(now, zone);
  const isToday = dayKey === todayKey;
  const day = studentDay(lessons, isToday ? 'today' : dayKey < todayKey ? 'past' : 'ahead');
  const isFollowed = { first: deadlines.length + day.over.length + day.others.length > 0, homeworks: day.over.length + day.others.length > 0, over: day.others.length > 0 };

  const rows = (part: readonly ScheduleLessonDto[], followed: boolean) =>
    part.map((lesson, index) => (
      <ScheduleLessonRow key={lesson.id} lesson={lesson} moved={moveOf(lesson) !== null} onPress={onOpenLesson} divider={followed || index < part.length - 1} />
    ));

  return (
    <View testID="schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relativeDay(dayKey, now, zone, dict.schedule.calendar)} onPrev={() => onStep(-1)} onNext={() => onStep(1)} testID="schedule-day" />
      <View testID="schedule-day-body">
        {lessons.length === 0 && deadlines.length === 0 ? (
          <View style={styles.empty}>
            <Text variant="body" color="textMuted" testID={reachNote === null ? 'schedule-day-empty' : 'schedule-day-reach'}>
              {reachNote ?? m.student.schedule.dayEmpty}
            </Text>
            {jumpKey ? (
              <ScheduleDayJump
                dayKey={jumpKey}
                pickedKey={dayKey}
                now={now}
                onJump={onJump}
                label={jumpKind ? { lesson: m.student.schedule.jumpLesson, homework: m.student.schedule.jumpHomework }[jumpKind] : undefined}
                testID="schedule-day-jump"
              />
            ) : null}
          </View>
        ) : (
          <>
            {rows(day.first, isFollowed.first)}
            <DayHomeworks items={deadlines} states={homeworkStates} now={now} onOpenHomework={onOpenHomework} divided={isFollowed.homeworks} />
            {day.over.length > 0 ? (
              // «Сегодня — под календарём · 2» of his past lessons leads here.
              <View ref={overRef} collapsable={false}>
                {rows(day.over, isFollowed.over)}
              </View>
            ) : null}
            {day.folds ? (
              <DayFold
                lessons={day.others}
                open={overOpen}
                onToggle={onToggleOver}
                onOpenLesson={onOpenLesson}
                onUnfold={onUnfoldOver}
                label={format(isToday ? m.student.schedule.pastOthersToday : m.student.schedule.pastOthers, { n: day.others.length })}
                testID={isToday ? 'schedule-day-over' : 'schedule-day-others'}
              />
            ) : (
              rows(day.others, false)
            )}
            {reachNote === null ? null : (
              <Text variant="small" color="textMuted" style={styles.reach} testID="schedule-day-reach">
                {reachNote}
              </Text>
            )}
          </>
        )}
      </View>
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
  reach: { paddingHorizontal: t.space.card, paddingTop: t.space.sm },
}));
