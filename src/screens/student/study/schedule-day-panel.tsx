import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, SectionCaption, Text } from '@/ui';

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
 * over the date, then the day's lessons and its homework deadlines as rows. An empty day says so and
 * offers the nearest day that has something.
 */
export function ScheduleDayPanel({ dayKey, lessons, deadlines, nearestKey, now, onJump, onOpenLesson, onOpenHomework }: ScheduleDayPanelProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.calendar;
  const weekday = formatDayKey(dayKey, 'weekday', locale) ?? '';
  const kicker = relativeDay(dayKey, now, zone, t) ?? weekday.charAt(0).toUpperCase() + weekday.slice(1);
  const empty = lessons.length === 0 && deadlines.length === 0;

  return (
    <View accessibilityLiveRegion="polite" testID="schedule-day-panel">
      <View style={styles.head}>
        <Text variant="caption" color="textMuted" testID="schedule-day-kicker">
          {kicker}
        </Text>
        <Text variant="sectionTitle" accessibilityRole="header" testID="schedule-day-title">
          {formatDayKey(dayKey, 'dayMonth', locale) ?? dayKey}
        </Text>
      </View>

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
  head: { paddingHorizontal: t.space.card, paddingBottom: t.space.xs, gap: t.space.xxxs },
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
  jump: { alignSelf: 'flex-start' },
  caption: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
}));
