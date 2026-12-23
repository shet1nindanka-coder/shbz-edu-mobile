import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { ScheduleDayHead, useScheduleDayNames } from '@/components/schedule-day-head';
import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, SectionCaption, Text, useEventAnnouncement } from '@/ui';

import { DayHomeworks } from './day-homeworks';
import type { DeadlineItem } from './deadline-model';
import { relativeDay } from './schedule-model';
import { ScheduleLessonRow } from './schedule-lessons';

export type ScheduleDayPanelProps = {
  dayKey: string;
  lessons: readonly ScheduleLessonDto[];
  deadlines: readonly DeadlineItem[];
  /** The nearest day with something on it, offered on an empty day; null = nothing ahead. */
  nearestKey: string | null;
  now: number;
  onJump: (dayKey: string) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  onOpenHomework: (item: DeadlineItem) => void;
};

/**
 * The picked day under the month (site: the second part of the calendar card): «Сегодня» or the weekday
 * over the date («21 декабря, понедельник» under «Сегодня» / «Завтра», the order from the dictionary), then
 * the day's lessons and its homework deadlines as rows. An empty day says so and offers the nearest day that
 * has something. A screen reader hears one line when another day is chosen («Выбрано: …»), not the panel.
 */
export function ScheduleDayPanel({ dayKey, lessons, deadlines, nearestKey, now, onJump, onOpenLesson, onOpenHomework }: ScheduleDayPanelProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.calendar;
  const relative = relativeDay(dayKey, now, zone, t);
  const { kicker, title } = useScheduleDayNames(dayKey, relative);
  const empty = lessons.length === 0 && deadlines.length === 0;

  const announce = useEventAnnouncement();
  const shownKey = useRef(dayKey);
  const spoken = format(t.selectedAnnounce, { day: `${kicker}, ${title}` });
  useEffect(() => {
    if (shownKey.current === dayKey) return;
    shownKey.current = dayKey;
    announce(spoken);
  }, [dayKey, spoken, announce]);

  return (
    <View testID="schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relative} testID="schedule-day" />

      {empty ? (
        <View style={styles.empty}>
          <Text variant="body" color="textMuted" testID="schedule-day-empty">
            {t.dayEmpty}
          </Text>
          {nearestKey && nearestKey !== dayKey ? (
            <Button
              label={format(t.jumpNearest, { date: formatDayKey(nearestKey, 'dayMonth', locale) ?? nearestKey })}
              variant="outline"
              size="sm"
              rightIcon="forward"
              onPress={() => onJump(nearestKey)}
              style={styles.jump}
              testID="schedule-day-jump"
            />
          ) : null}
        </View>
      ) : (
        <>
          {lessons.length > 0 ? (
            <>
              {deadlines.length > 0 ? <SectionCaption style={styles.caption}>{t.lessonsTitle}</SectionCaption> : null}
              {lessons.map((lesson, index) => (
                <ScheduleLessonRow key={lesson.id} lesson={lesson} onPress={onOpenLesson} divider={index < lessons.length - 1} />
              ))}
            </>
          ) : null}
          {deadlines.length > 0 ? (
            <>
              <SectionCaption style={styles.caption}>{t.deadlinesTitle}</SectionCaption>
              <DayHomeworks items={deadlines} now={now} onOpenHomework={onOpenHomework} />
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
  jump: { alignSelf: 'flex-start' },
  caption: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
}));
