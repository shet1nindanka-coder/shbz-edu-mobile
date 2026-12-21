import { Fragment } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatDayKey, formatInZone } from '@/domain/dates';
import { groupByDay } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Badge, Button, ListCard, ListRow, SectionCaption, Text } from '@/ui';

import { isGreenStaffBadge, relativeDay, staffBadge, staffLessonMeta, staffSeatsShort, type StaffRole } from './schedule-logic';

export type StaffLessonRowProps = {
  lesson: ScheduleLessonDto;
  role: StaffRole;
  onPress: (lesson: ScheduleLessonDto) => void;
  divider?: boolean;
};

/**
 * One lesson of the staff schedule (site `ScheduleLessonList`, after ClassPass / Mindbody): the start time and
 * the duration on the left, the title and one caption — its students, else who leads it — in the middle, one
 * element on the right: the label, else the seats of an open lesson («3/10»). Everything the row leaves out
 * is spoken. The row opens a sheet with its actions — a row does not carry buttons.
 */
export function StaffLessonRow({ lesson, role, onPress, divider }: StaffLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const meta = staffLessonMeta(lesson, role, t);
  const badge = staffBadge(lesson, role);
  const seats = badge ? null : staffSeatsShort(lesson, m.planner.schedule.seatsShort);
  return (
    <ListRow
      title={lesson.title}
      // «Открытое занятие · Логарифмические уравнения» next to the time and the label: the topic is the last word.
      titleLines={3}
      subtitle={meta.caption ?? undefined}
      subtitleLines={2}
      left={
        <View style={styles.time}>
          <Text variant="bodyBold" tabular numberOfLines={1}>
            {time}
          </Text>
          <Text variant="caption" color="textMuted" tabular numberOfLines={1}>
            {duration}
          </Text>
        </View>
      }
      right={
        badge ? (
          <Badge label={t[badge]} tone={isGreenStaffBadge(badge) ? 'GREEN' : 'none'} />
        ) : seats ? (
          <Text variant="small" color="textMuted" tabular testID={`staff-schedule-seats-${lesson.id}`}>
            {seats}
          </Text>
        ) : undefined
      }
      onPress={() => onPress(lesson)}
      divider={divider}
      accessibilityLabel={[time, duration, lesson.title, meta.full, badge ? t[badge] : null].filter(Boolean).join(', ')}
      testID={`staff-schedule-lesson-${lesson.id}`}
    />
  );
}

/** «Сегодня, понедельник, 8 декабря» / «Вторник, 9 декабря» — the caption of a day of a list. */
function useDayHeading(now: number): (dayKey: string, instant: string) => string {
  const { dict, locale, zone } = useI18n();
  return (dayKey, instant) => {
    const weekday = formatInZone(instant, 'weekday', locale, zone) ?? '';
    const date = formatInZone(instant, 'dayMonth', locale, zone) ?? '';
    const label = weekday ? `${weekday}, ${date}` : date;
    const relative = relativeDay(dayKey, now, zone, dict.schedule.calendar);
    return relative ? `${relative}, ${label}` : label.charAt(0).toUpperCase() + label.slice(1);
  };
}

export type StaffLessonListProps = {
  lessons: readonly ScheduleLessonDto[];
  /** Lessons of the selected day left out (they are in the day panel above). */
  hidden: number;
  role: StaffRole;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the day captions. */
  now: number;
};

/**
 * «Ближайшие занятия · N»: lessons that are not over, grouped by device-zone day (as Google Calendar's
 * schedule view), without the selected day's (they are in the day panel above; 93-sync-lessons §2.8).
 */
export function StaffLessonList({ lessons, hidden, role, onOpenLesson, now }: StaffLessonListProps) {
  const styles = useStyles();
  const { dict, zone } = useI18n();
  const t = dict.schedule;
  const heading = useDayHeading(now);
  const groups = groupByDay(lessons, (lesson) => new Date(lesson.startsAt), zone);
  return (
    <View style={styles.section} testID="staff-schedule-upcoming">
      <Text variant="sectionTitle" accessibilityRole="header" style={styles.title}>
        {lessons.length > 0 ? `${t.sections.upcoming} · ${lessons.length}` : t.sections.upcoming}
      </Text>
      {hidden > 0 && groups.length > 0 ? (
        <Hint>
          <Text variant="small" color="textMuted" style={styles.title} testID="staff-schedule-below-hidden">
            {t.calendar.belowHidden}
          </Text>
        </Hint>
      ) : null}
      {groups.length === 0 ? (
        <ListCard>
          <ListRow
            title={hidden > 0 ? t.calendar.belowAllInDay : t.empty.staff}
            titleLines={4}
            testID={hidden > 0 ? 'staff-schedule-below-all-in-day' : 'staff-schedule-upcoming-empty'}
          />
        </ListCard>
      ) : (
        groups.map((group) => (
          <Fragment key={group.dayKey}>
            <SectionCaption testID={`staff-schedule-day-${group.dayKey}`}>{heading(group.dayKey, group.items[0]?.startsAt ?? '')}</SectionCaption>
            <ListCard>
              {group.items.map((lesson, index) => (
                <StaffLessonRow key={lesson.id} lesson={lesson} role={role} onPress={onOpenLesson} divider={index < group.items.length - 1} />
              ))}
            </ListCard>
          </Fragment>
        ))
      )}
    </View>
  );
}

export type StaffDayPanelProps = {
  dayKey: string;
  lessons: readonly ScheduleLessonDto[];
  role: StaffRole;
  /** The nearest day with a lesson, offered on an empty day; null = nothing ahead. */
  nearestKey: string | null;
  now: number;
  onJump: (dayKey: string) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
};

/** The picked day under the month: «Сегодня» or the weekday over the date, then its lessons as rows. */
export function StaffDayPanel({ dayKey, lessons, role, nearestKey, now, onJump, onOpenLesson }: StaffDayPanelProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.calendar;
  const weekday = formatDayKey(dayKey, 'weekday', locale) ?? '';
  const kicker = relativeDay(dayKey, now, zone, t) ?? weekday.charAt(0).toUpperCase() + weekday.slice(1);

  return (
    <View accessibilityLiveRegion="polite" testID="staff-schedule-day-panel">
      <View style={styles.head}>
        <Text variant="caption" color="textMuted" testID="staff-schedule-day-kicker">
          {kicker}
        </Text>
        <Text variant="sectionTitle" accessibilityRole="header" testID="staff-schedule-day-title">
          {formatDayKey(dayKey, 'dayMonth', locale) ?? dayKey}
        </Text>
      </View>
      {lessons.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="body" color="textMuted" testID="staff-schedule-day-empty">
            {t.dayEmptyStaff}
          </Text>
          {nearestKey && nearestKey !== dayKey ? (
            <Button
              label={format(t.jumpNearest, { date: formatDayKey(nearestKey, 'dayMonth', locale) ?? nearestKey })}
              variant="outline"
              size="sm"
              rightIcon="forward"
              onPress={() => onJump(nearestKey)}
              style={styles.jump}
              testID="staff-schedule-day-jump"
            />
          ) : null}
        </View>
      ) : (
        lessons.map((lesson, index) => <StaffLessonRow key={lesson.id} lesson={lesson} role={role} onPress={onOpenLesson} divider={index < lessons.length - 1} />)
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Wide enough for «18:00» and «90 мин» at the same width in every row.
  time: { minWidth: t.sizes.control.lg + t.space.md },
  section: { gap: t.space.xs },
  title: { paddingHorizontal: t.space.xxs, paddingTop: t.space.xs },
  head: { paddingHorizontal: t.space.card, paddingBottom: t.space.xs, gap: t.space.xxxs },
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
  jump: { alignSelf: 'flex-start' },
}));
