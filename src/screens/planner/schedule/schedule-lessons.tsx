import { useState } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { ScheduleDayHead } from '@/components/schedule-day-head';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatDayKey, formatInZone } from '@/domain/dates';
import { keepNames, keepTogether, nameLines } from '@/domain/keep-together';
import { lessonRowDay } from '@/domain/lesson-when';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, FactLine, ListCard, ListCardTitle, ListRow, Spinner, Text, useRowInset } from '@/ui';

import { PartFailure } from '../shared/part-failure';
import {
  foldsPast,
  hasMixedLessons,
  relativeDay,
  staffBadge,
  staffLessonMeta,
  staffListParts,
  staffRowAction,
  staffRowName,
  staffRowSeats,
  staffRowState,
  type StaffBadgeKey,
  type StaffRole,
} from './schedule-logic';

export type StaffLessonRowProps = {
  lesson: ScheduleLessonDto;
  role: StaffRole;
  /** «Сегодня», «Пт, 18 дек.»: a list of many days names the day in the row; the panel of the picked day does not. */
  day?: string;
  /** The day has others' lessons too: «Вы ведёте» tells the teacher's own ones apart. */
  markOwn?: boolean;
  /** Opens the sheet with the lesson's actions; a lesson that offers none (a colleague's that has begun) is no button. */
  onPress: (lesson: ScheduleLessonDto) => void;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson of the staff schedule (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, the start time and the
 * duration on the left, then the name on the full width — of a lesson for one student it is his — under it the state that
 * matters now («Идёт сейчас») on its own line and one caption: the students, else who leads it; on the right only the seats of
 * an open lesson, people and «3/10», which without a limit are words of the caption, «Записано: 3». The state is not a label
 * on the right: a label took a third of a phone's row and tore the title's words. A lesson that is over is muted, the word
 * «Прошло» is spoken. Everything the row leaves out is spoken. The row opens a sheet — its own lesson's with the one lesson
 * menu, somebody else's with one button; a row does not carry buttons — and is a plain row when there is nothing to do.
 */
export function StaffLessonRow({ lesson, role, day, markOwn = false, onPress, divider, inset }: StaffLessonRowProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const meta = staffLessonMeta(lesson, role, t);
  const badge = staffBadge(lesson, role);
  const state = staffRowState(lesson, role, markOwn);
  const badgeText = useBadgeText();
  const over = lesson.status === 'FINISHED';
  const tight = useTightScheduleRow();
  const seats = staffRowSeats(lesson, tight, t);
  const facts = [meta.caption, seats.caption].flatMap((fact) => (fact ? [keepNames(fact, [...lesson.studentNames, ...lesson.otherTeacherNames])] : []));
  const offers = staffRowAction(lesson, role) !== null;
  const label = [day, time, duration, lesson.title, meta.full, badge ? badgeText(badge) : null].filter(Boolean).join(', ');
  const row = (
    <ListRow
      title={nameLines(staffRowName(lesson).name, { fits: SCHEDULE_NAME_LINE })}
      // «Открытое занятие» / «Логарифмические уравнения» next to the time: the topic is the last word.
      titleLines={tight ? 5 : 3}
      subtitleNode={
        state || facts.length > 0 ? (
          <View>
            {/* On a line of its own: joined to the facts by a dot it left the dot hanging where the line broke. */}
            {state ? (
              <Text variant="smallStrong" color={state === 'statusActive' ? 'greenText' : 'label'} testID={`staff-schedule-state-${lesson.id}`}>
                {keepTogether(badgeText(state))}
              </Text>
            ) : null}
            {/* «Ведущий пока не назначен» / «Записано: 2»: the line breaks between the facts and leaves no dot behind. */}
            {facts.length > 0 ? <FactLine facts={facts} factLines={tight ? 4 : 2} /> : null}
          </View>
        ) : undefined
      }
      left={<ScheduleRowTime day={day} time={time} duration={duration} />}
      right={seats.right ? <SeatsFigure {...seats.right} testID={`staff-schedule-seats-${lesson.id}`} /> : undefined}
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

export type StaffLessonListProps = {
  /** Lessons that are not over, without the picked day's, by time; never empty (`StaffNothingAhead`). */
  lessons: readonly ScheduleLessonDto[];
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
  /** The server-corrected clock: «Сегодня» / «Завтра» of the rows. */
  now: number;
};

/**
 * The lessons ahead: ONE card, the day in every row (owner 23.12.2026: no headings of days, no counts). A teacher's own lessons
 * and the others' are two titled parts of it, «Мои занятия» and «Можно вести», when both kinds are there; one kind alone — and
 * the developer, who has no lessons of his own — needs no title. The student's list is drawn the same way.
 */
export function StaffLessonList({ lessons, role, onMore, loadingMore = false, moreFailure = null, onRetry, onOpenLesson, now }: StaffLessonListProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule;
  // In a tablet panel the rows lie flat on its padding (no second indent); on the page they bring the card's.
  const inset = useRowInset();
  const parts = staffListParts(lessons, role, t.sections);
  const last = parts.at(-1)?.lessons.at(-1);
  return (
    <View style={styles.section} testID="staff-schedule-upcoming">
      {/* The spoken name of the whole list: what the titles inside do not say. */}
      <ListCard accessibilityLabel={t.sections.upcoming}>
        {parts.flatMap((part) => [
          part.title ? (
            <ListCardTitle key={part.key} testID={`staff-schedule-part-${part.key}`}>
              {part.title}
            </ListCardTitle>
          ) : null,
          ...part.lessons.map((lesson) => (
            <StaffLessonRow
              key={lesson.id}
              lesson={lesson}
              role={role}
              day={lessonRowDay(lesson.startsAt, now, locale, t.calendar, zone)}
              onPress={onOpenLesson}
              // The row over the second title keeps its hairline.
              divider={lesson !== last}
              inset={inset}
            />
          )),
        ])}
      </ListCard>
      {moreFailure ? (
        <PartFailure error={moreFailure.error} onRetry={onRetry} testID="staff-schedule-more-error" />
      ) : onMore || loadingMore ? (
        <Button variant="outline" label={dict.students.scope.showMore} loading={loadingMore} onPress={onMore} testID="staff-schedule-more" />
      ) : null}
    </View>
  );
}

/** Nothing stands ahead besides the picked day: one line, never a hint (96 R22). */
export function StaffNothingAhead({ text }: { text: string }) {
  const inset = useRowInset();
  return (
    <ListCard testID="staff-schedule-upcoming">
      <ListRow title={text} titleLines={8} inset={inset} testID="staff-schedule-upcoming-empty" />
    </ListCard>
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

/**
 * The picked day under the month: «Сегодня» or the weekday over the date, then its lessons as rows. Of today, while something is on
 * or still ahead, the lessons that are over stand behind the platform's one fold, the first in the list: by the evening five of them
 * pushed the running one under the edge of an iPad. One alone stays in its place, and a day that is over is shown whole.
 */
export function StaffDayPanel({ dayKey, lessons, role, loading = false, failure = null, onRetry, counted = false, nearestKey, now, onJump, onOpenLesson }: StaffDayPanelProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.calendar;
  const mixed = hasMixedLessons(lessons, role);
  // The fold belongs to the day: another day, and today picked again, begin folded.
  const [unfolded, setUnfolded] = useState<string | null>(null);
  const folds = foldsPast(lessons, dayKey, now, zone);
  const open = unfolded === dayKey;
  if (unfolded !== null && !open) setUnfolded(null);
  const past = folds ? lessons.filter((lesson) => lesson.status === 'FINISHED') : [];
  const shown = folds ? [...(open ? past : []), ...lessons.filter((lesson) => lesson.status !== 'FINISHED')] : lessons;

  return (
    <View accessibilityLiveRegion="polite" testID="staff-schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relativeDay(dayKey, now, zone, t)} testID="staff-schedule-day">
        {counted && !loading && lessons.length > 0 ? (
          <Text variant="small" color="textMuted" tabular testID="staff-schedule-day-count">
            {capitalized(format(t.dayAriaLessons, { n: lessons.length }))}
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
        <>
          {folds ? (
            <View style={styles.fold}>
              <DisclosureRow
                label={format(dict.students.lessons.pastLessons, { n: past.length })}
                expanded={open}
                onToggle={() => setUnfolded(open ? null : dayKey)}
                testID="staff-schedule-day-past"
              />
            </View>
          ) : null}
          {shown.map((lesson, index) => (
            <StaffLessonRow key={lesson.id} lesson={lesson} role={role} markOwn={mixed} onPress={onOpenLesson} divider={index < shown.length - 1} />
          ))}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space.sm },
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
  fold: { paddingHorizontal: t.space.card },
  jump: { alignSelf: 'flex-start' },
  loading: { minHeight: t.sizes.row, alignItems: 'center', justifyContent: 'center' },
  failure: { marginHorizontal: t.space.card },
  failureOver: { marginBottom: t.space.sm },
  // The past is read, not looked for: the whole row steps back, its words stay legible.
  over: { opacity: 0.75 },
}));
