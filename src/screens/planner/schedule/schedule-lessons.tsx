import { Fragment } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { ScheduleDayHead } from '@/components/schedule-day-head';
import { formatDayKey, formatInZone } from '@/domain/dates';
import { keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { groupByDay } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, ListCard, ListRow, SectionCaption, Spinner, Text, useRowInset } from '@/ui';

import { PartFailure } from '../shared/part-failure';
import { relativeDay, staffActions, staffBadge, staffLessonMeta, staffRowState, staffSeatsShort, type StaffBadgeKey, type StaffRole } from './schedule-logic';

export type StaffLessonRowProps = {
  lesson: ScheduleLessonDto;
  role: StaffRole;
  /** Opens the sheet with the lesson's actions; a lesson that offers none (a colleague's that has begun) is no button. */
  onPress: (lesson: ScheduleLessonDto) => void;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson of the staff schedule (site `ScheduleLessonList`, after ClassPass / Mindbody): the start time and
 * the duration on the left, then the title on the full width and one caption — the state that matters now («Идёт
 * сейчас»), its students, else who leads it — and on the right only the seats of an open lesson, «3/10». A state
 * is a word at the head of the caption and not a label on the right: a label took a third of a phone's row and tore the
 * title's words. A lesson that is over is muted, the word «Прошло» is spoken. Everything the row leaves out is spoken.
 * The row opens a sheet with its actions — a row does not carry buttons — and is a plain row when there are none.
 */
export function StaffLessonRow({ lesson, role, onPress, divider, inset }: StaffLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const meta = staffLessonMeta(lesson, role, t);
  const badge = staffBadge(lesson, role);
  const state = staffRowState(lesson, role);
  const badgeText = useBadgeText();
  const over = lesson.status === 'FINISHED';
  const seats = staffSeatsShort(lesson, m.planner.schedule.seatsShort);
  const offers = staffActions(lesson, role).length > 0;
  const label = [time, duration, lesson.title, meta.full, badge ? badgeText(badge) : null].filter(Boolean).join(', ');
  const row = (
    <ListRow
      title={keepTimes(lesson.title)}
      // «Открытое занятие · Логарифмические уравнения» next to the time: the topic is the last word.
      titleLines={3}
      subtitleNode={
        state || meta.caption ? (
          <Text variant="small" color="textMuted" numberOfLines={3}>
            {state ? (
              <Text variant="smallStrong" color={state === 'statusActive' ? 'greenText' : 'label'} testID={`staff-schedule-state-${lesson.id}`}>
                {keepTogether(badgeText(state))}
              </Text>
            ) : null}
            {state && meta.caption ? '\u00a0· ' : null}
            {meta.caption ? keepNames(meta.caption, [...lesson.studentNames, ...lesson.otherTeacherNames]) : null}
          </Text>
        ) : undefined
      }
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
        seats ? (
          <Text variant="small" color="textMuted" tabular testID={`staff-schedule-seats-${lesson.id}`}>
            {seats}
          </Text>
        ) : undefined
      }
      onPress={offers ? () => onPress(lesson) : undefined}
      divider={divider}
      inset={inset}
      style={over ? styles.over : undefined}
      accessibilityLabel={label}
      testID={`staff-schedule-lesson-${lesson.id}`}
    />
  );
  if (offers) return row;
  // A plain row is not one element for a screen reader: it is made one, so that «Прошло» is still spoken.
  return (
    <View accessible accessibilityLabel={label}>
      {row}
    </View>
  );
}

/** The words of a lesson's state; «Вы ведёте» is the legend's (the card has no word of its own any more). */
function useBadgeText(): (key: StaffBadgeKey) => string {
  const { dict } = useI18n();
  return (key) => (key === 'ownBadge' ? dict.schedule.calendar.legendMineTeacher : dict.schedule.card[key]);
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
  /** How many there are in all: the developer reads them in portions. */
  total: number;
  /** Lessons of the selected day left out (they are in the day panel above). */
  hidden: number;
  role: StaffRole;
  /** «Показать ещё»: the next portion; absent when every lesson is shown. */
  onMore?: () => void;
  /** The portion is on its way; the rows stay in place. */
  loadingMore?: boolean;
  /** The portion did not come (offline — `error: null`); said in place of the button. */
  moreFailure?: { error: unknown } | null;
  /** Asks for the lost portion again. */
  onRetry: () => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the day captions. */
  now: number;
};

/**
 * «Ближайшие занятия · N»: lessons that are not over, grouped by device-zone day (as Google Calendar's
 * schedule view), without the selected day's (they are in the day panel above; 93-sync-lessons §2.8).
 */
export function StaffLessonList({ lessons, total, hidden, role, onMore, loadingMore = false, moreFailure = null, onRetry, onOpenLesson, now }: StaffLessonListProps) {
  const styles = useStyles();
  const { dict, zone } = useI18n();
  const t = dict.schedule;
  const heading = useDayHeading(now);
  // In a tablet panel the rows lie flat on its padding (no second indent); on the page they bring the card's. The
  // captions stand on the same edge as the rows.
  const inset = useRowInset();
  const flush = inset === 0 ? styles.flush : null;
  const groups = groupByDay(lessons, (lesson) => new Date(lesson.startsAt), zone);
  return (
    <View style={styles.section} testID="staff-schedule-upcoming">
      <Text variant="sectionTitle" accessibilityRole="header" style={[styles.title, inset === 0 ? styles.titleFlush : null]}>
        {total > 0 ? `${t.sections.upcoming} · ${total}` : t.sections.upcoming}
      </Text>
      {groups.length === 0 ? (
        <ListCard>
          <ListRow
            // SYNC-TODO(planner): the day in the row, two titled parts, `m.planner.schedule.nothingElse`, no section when all of it
            // is in the picked day (98 R29, 97-sync-staff §2.5).
            title={hidden > 0 ? t.empty.staffNoneAhead : t.empty.staff}
            titleLines={4}
            inset={inset}
            testID="staff-schedule-upcoming-empty"
          />
        </ListCard>
      ) : (
        groups.map((group) => (
          <Fragment key={group.dayKey}>
            <SectionCaption style={flush} testID={`staff-schedule-day-${group.dayKey}`}>{heading(group.dayKey, group.items[0]?.startsAt ?? '')}</SectionCaption>
            <ListCard>
              {group.items.map((lesson, index) => (
                <StaffLessonRow key={lesson.id} lesson={lesson} role={role} onPress={onOpenLesson} divider={index < group.items.length - 1} inset={inset} />
              ))}
            </ListCard>
          </Fragment>
        ))
      )}
      {moreFailure ? (
        <PartFailure error={moreFailure.error} onRetry={onRetry} testID="staff-schedule-more-error" />
      ) : (onMore || loadingMore) && groups.length > 0 ? (
        <Button variant="outline" label={dict.students.scope.showMore} loading={loadingMore} onPress={onMore} testID="staff-schedule-more" />
      ) : null}
    </View>
  );
}

export type StaffDayPanelProps = {
  dayKey: string;
  lessons: readonly ScheduleLessonDto[];
  role: StaffRole;
  /** The lessons of this day are on their way (the developer's calendar): never the previous day's under the new date. */
  loading?: boolean;
  /** The day (or the marks of the month above it) did not come; offline — `error: null`. */
  failure?: { error: unknown } | null;
  /** Asks for the day again. */
  onRetry: () => void;
  /** Say how many lessons the day has: the developer's day may hold dozens. */
  counted?: boolean;
  /** The nearest day with a lesson, offered on an empty day; null = nothing ahead. */
  nearestKey: string | null;
  now: number;
  onJump: (dayKey: string) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
};

/** The picked day under the month: «Сегодня» or the weekday over the date, then its lessons as rows. */
export function StaffDayPanel({ dayKey, lessons, role, loading = false, failure = null, onRetry, counted = false, nearestKey, now, onJump, onOpenLesson }: StaffDayPanelProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.calendar;

  return (
    <View accessibilityLiveRegion="polite" testID="staff-schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relativeDay(dayKey, now, zone, t)} testID="staff-schedule-day">
        {counted && !loading && lessons.length > 0 ? (
          <Text variant="small" color="textMuted" tabular testID="staff-schedule-day-count">
            {format(t.dayAriaLessons, { n: lessons.length })}
          </Text>
        ) : null}
      </ScheduleDayHead>
      {failure ? <PartFailure error={failure.error} onRetry={onRetry} style={[styles.failure, loading ? null : styles.failureOver]} testID="staff-schedule-day-error" /> : null}
      {loading && failure ? null : loading ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={t.dayLoading} style={styles.loading} testID="staff-schedule-day-loading">
          <Spinner size={theme.sizes.icon.md} color="accentSolid" />
        </View>
      ) : lessons.length === 0 ? (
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
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
  jump: { alignSelf: 'flex-start' },
  loading: { minHeight: t.sizes.row, alignItems: 'center', justifyContent: 'center' },
  failure: { marginHorizontal: t.space.card },
  failureOver: { marginBottom: t.space.sm },
  flush: { paddingHorizontal: 0 },
  // First line of a panel: level with the title of the panel next to it.
  titleFlush: { paddingHorizontal: 0, paddingTop: 0 },
  // The past is read, not looked for: the whole row steps back, its words stay legible.
  over: { opacity: 0.75 },
}));
