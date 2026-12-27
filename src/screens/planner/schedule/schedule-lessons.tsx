import { useRef, useState } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { DayElsewhereRow } from '@/components/schedule-day-elsewhere';
import { ScheduleDayHead } from '@/components/schedule-day-head';
import { ScheduleDayJump } from '@/components/schedule-day-jump';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatInZone } from '@/domain/dates';
import { factsOf, keepNames, keepTogether, nameLines } from '@/domain/keep-together';
import { lessonRowDay } from '@/domain/lesson-when';
import { formatDuration } from '@/domain/teacher-hours';
import { capitalized } from '@/domain/text';
import { zonedDayKey } from '@/domain/time-zone';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, FactLine, ListCard, ListCardTitle, ListRow, Spinner, Text, useRowInset } from '@/ui';

import { lessonEndsAt } from '../lessons/new-lesson-logic';
import { PartFailure } from '../shared/part-failure';
import {
  dayPanelOrder,
  hasMixedLessons,
  relativeDay,
  staffBadge,
  staffLessonMeta,
  staffListParts,
  staffRowAction,
  staffRowName,
  staffRowSeats,
  staffRowState,
  type OwnTime,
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
  /** Other lessons of the same teacher that go at the same time (`ownClashes`). */
  clashes?: readonly ScheduleLessonDto[];
  /** Opens the sheet with the lesson's actions; a lesson that offers none (a colleague's that has begun) is no button. */
  onPress: (lesson: ScheduleLessonDto) => void;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson of the staff schedule (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, the start time and the
 * duration on the left, then the name on the full width — of a lesson for one student it is his — under it the state that
 * matters now («Идёт сейчас», «Накладка по времени») on its own line and one caption: the students, else who leads it — a teacher's
 * row without that is always his own, a developer's says both; on the right only the seats of
 * an open lesson, people and «3/10», which without a limit are words of the caption, «Записано: 3». The state is not a label
 * on the right: a label took a third of a phone's row and tore the title's words. A lesson that is over is muted, the word
 * «Прошло» is spoken. Everything the row leaves out is spoken. The row opens a sheet — its own lesson's with the one lesson
 * menu, somebody else's with one button; a row does not carry buttons — and is a plain row when there is nothing to do.
 */
export function StaffLessonRow({ lesson, role, day, markOwn = false, clashes = NO_CLASHES, onPress, divider, inset }: StaffLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const meta = staffLessonMeta(lesson, role, { ...t, leaderAssigned: m.planner.schedule.leaderAssigned, led: m.common.lesson });
  const badge = staffBadge(lesson, role);
  const state = staffRowState(lesson, role, markOwn);
  const badgeText = useBadgeText();
  const over = lesson.status === 'FINISHED';
  const tight = useTightScheduleRow();
  const seats = staffRowSeats(lesson, tight, t);
  const facts = [...(meta.caption ? factsOf(meta.caption) : []), seats.caption].flatMap((fact) =>
    fact ? [keepNames(fact, [...lesson.studentNames, ...lesson.otherTeacherNames])] : [],
  );
  const offers = staffRowAction(lesson, role) !== null;
  const running = state === 'statusActive';
  // «Накладка по времени», beside another state «Вы ведёте · накладка»: one line in every row. What goes on now says more than the clash.
  const clash = clashes.length > 0 && !running ? (state ? m.planner.schedule.clashShort : capitalized(m.planner.schedule.clash)) : null;
  const states = [state ? badgeText(state) : null, clash].flatMap((words) => (words ? [keepTogether(words)] : []));
  const clockOf = (at: string | number) => formatInZone(at, 'time', locale, zone) ?? '';
  // With which lesson it is: the eye has it in the next row.
  const clashText =
    clashes.length === 0
      ? null
      : format(m.planner.lessonNew.busy, {
          lessons: clashes
            .map((other) => {
              const name = staffRowName(other);
              return format(m.planner.lessonNew.busyLesson, { title: name.student ?? name.name, time: `${clockOf(other.startsAt)}–${clockOf(lessonEndsAt(other))}` });
            })
            .join('; '),
        });
  const label = [day, time, duration, lesson.title, meta.full, badge ? badgeText(badge) : null, clashText].filter(Boolean).join(', ');
  const row = (
    <ListRow
      title={nameLines(staffRowName(lesson).name, { fits: SCHEDULE_NAME_LINE })}
      // «Открытое занятие» / «Логарифмические уравнения» next to the time: the topic is the last word.
      titleLines={tight ? 5 : 3}
      subtitleNode={
        states.length > 0 || facts.length > 0 ? (
          <View>
            {/* On a line of its own: joined to the facts by a dot it left the dot hanging where the line broke. */}
            {states.length > 0 ? <FactLine variant="smallStrong" color={running ? 'greenText' : 'label'} facts={states} testID={`staff-schedule-state-${lesson.id}`} /> : null}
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

const NO_CLASHES: readonly ScheduleLessonDto[] = [];

type Clashes = ReadonlyMap<string, readonly ScheduleLessonDto[]>;

export type StaffLessonListProps = {
  /** Lessons that are not over, by time; some of them stand beside the picked day's (else `StaffNothingAhead`, or nothing). */
  lessons: readonly ScheduleLessonDto[];
  /** The day that is open in its panel: its lessons are one row of the list; null — none is. */
  foldedKey: string | null;
  /** Leads to that panel: on a phone it is above, out of sight. */
  onShowDay?: () => void;
  role: StaffRole;
  clashes: Clashes;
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
 * the developer, who has no lessons of his own — needs no title. The picked day is one muted row in its place, «Пт, 1 янв. — под
 * календарём»: left out in silence, its lessons were taken for lost. The student's list is drawn the same way.
 */
export function StaffLessonList({ lessons, foldedKey, onShowDay, role, clashes, onMore, loadingMore = false, moreFailure = null, onRetry, onOpenLesson, now }: StaffLessonListProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule;
  // In a tablet panel the rows lie flat on its padding (no second indent); on the page they bring the card's.
  const inset = useRowInset();
  const parts = staffListParts(lessons, role, t.sections, foldedKey, zone);
  const last = parts.at(-1)?.rows.at(-1);
  const dayOf = (startsAt: string) => lessonRowDay(startsAt, now, locale, t.calendar, zone);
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
          ...part.rows.map((row) =>
            row.kind === 'lesson' ? (
              <StaffLessonRow
                key={row.lesson.id}
                lesson={row.lesson}
                role={role}
                day={dayOf(row.lesson.startsAt)}
                clashes={clashes.get(row.lesson.id)}
                onPress={onOpenLesson}
                // The row over the second title keeps its hairline.
                divider={row !== last}
                inset={inset}
              />
            ) : (
              <DayElsewhereRow
                key={`${part.key}-day`}
                text={format(theme.tablet ? m.common.schedule.dayBeside : m.common.schedule.dayAbove, { day: keepTogether(dayOf(row.startsAt)) })}
                count={row.count}
                onPress={onShowDay}
                divider={row !== last}
                inset={inset}
                testID={`staff-schedule-day-elsewhere-${part.key}`}
              />
            ),
          ),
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
  clashes: Clashes;
  /** How much the teacher leads that day, in its week and its month; null — the developer. */
  ownTime?: OwnTime | null;
  /** Where an empty day leads (`jumpDay`); null — nothing is ahead. */
  nearestKey: string | null;
  now: number;
  onJump: (dayKey: string) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** The rows of the fold have come under its line (`fold`), at the very end of the panel: the page may have to show them. */
  onUnfold?: (fold: ViewInstance | null) => void;
};

/**
 * The picked day under the month: «Сегодня» or the weekday over the date, under it — for the developer, whose day may hold dozens — how
 * many lessons it has, for a teacher how much of them is his that day, that week and that month; then the lessons as rows. Today begins with what is
 * on now; what is over stands at its end, two and more behind the platform's one fold: by the evening five of them pushed the running one
 * under the edge of an iPad. A day that is over is shown whole.
 */
export function StaffDayPanel({ dayKey, lessons, role, clashes, loading = false, failure = null, onRetry, ownTime = null, nearestKey, now, onJump, onOpenLesson, onUnfold }: StaffDayPanelProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, zone } = useI18n();
  const t = dict.schedule.calendar;
  const mixed = hasMixedLessons(lessons, role);
  // The fold belongs to the day: another day, and today picked again, begin folded.
  const [unfolded, setUnfolded] = useState<string | null>(null);
  const open = unfolded === dayKey;
  if (unfolded !== null && !open) setUnfolded(null);
  const foldRef = useRef<ViewInstance>(null);
  // Only the press that unfolds moves the page, not a row that gets another height later.
  const unfolding = useRef(false);
  const { shown, folded } = dayPanelOrder(lessons, { today: dayKey === zonedDayKey(now, zone), role });
  const rowsOf = (rows: readonly ScheduleLessonDto[], more: boolean) =>
    rows.map((lesson, index) => (
      <StaffLessonRow
        key={lesson.id}
        lesson={lesson}
        role={role}
        markOwn={mixed}
        clashes={clashes.get(lesson.id)}
        onPress={onOpenLesson}
        divider={more || index < rows.length - 1}
      />
    ));

  return (
    <View accessibilityLiveRegion="polite" testID="staff-schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relativeDay(dayKey, now, zone, t)} testID="staff-schedule-day">
        {role === 'DEVELOPER' && !loading && lessons.length > 0 ? (
          <Text variant="small" color="textMuted" tabular testID="staff-schedule-day-count">
            {capitalized(format(t.dayAriaLessons, { n: lessons.length }))}
          </Text>
        ) : ownTime ? (
          <OwnTimeLine {...ownTime} />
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
          {nearestKey ? <ScheduleDayJump dayKey={nearestKey} pickedKey={dayKey} now={now} onJump={onJump} testID="staff-schedule-day-jump" /> : null}
        </View>
      ) : (
        <>
          {rowsOf(shown, folded.length > 0)}
          {folded.length > 0 ? (
            <View ref={foldRef} collapsable={false} style={styles.fold}>
              <DisclosureRow
                label={format(dict.students.lessons.pastLessons, { n: folded.length })}
                expanded={open}
                onToggle={() => {
                  unfolding.current = !open;
                  setUnfolded(open ? null : dayKey);
                }}
                testID="staff-schedule-day-past"
              />
            </View>
          ) : null}
          {open ? (
            <View
              onLayout={() => {
                if (!unfolding.current) return;
                unfolding.current = false;
                onUnfold?.(foldRef.current);
              }}
            >
              {rowsOf(folded, false)}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

/** «Вы ведёте 10 занятий, 7 ч 30 мин · за неделю 14 занятий, 10 ч · за месяц 17 занятий, 13 ч» (`ownTimeOf`); nothing, when there is nothing. */
function OwnTimeLine({ day, week, month }: OwnTime) {
  const { dict, m, locale } = useI18n();
  const t = m.planner.schedule;
  const parts = [
    { span: day, text: t.ownDay },
    { span: week, text: t.ownWeek },
    { span: month, text: t.ownMonth },
  ].flatMap(({ span, text }) =>
    span
      ? [
          format(text, {
            lessons: plural(locale, span.lessons, dict.planner.statistics.hours.lessonsForms),
            time: formatDuration(span.minutes, dict.planner.statistics.hours.duration),
          }),
        ]
      : [],
  );
  if (parts.length === 0) return null;
  const facts = parts.map((fact, index) => (index === 0 ? capitalized(fact) : fact));
  return (
    <>
      <FactLine facts={facts.map(keepTogether)} tabular accessibilityLabel={facts.join(', ')} testID="staff-schedule-day-hours" />
      {[day, week, month].some((span) => span?.together) ? (
        <Hint>
          <Text variant="small" color="textMuted" testID="staff-schedule-day-hours-hint">
            {t.ownTogether}
          </Text>
        </Hint>
      ) : null}
    </>
  );
}

/**
 * In place of the day panel while another month is in front: the marks of that month did not come (the developer's calendar). The panel
 * says it otherwise.
 */
export function StaffMonthFailure({ failure, onRetry }: { failure: { error: unknown }; onRetry: () => void }) {
  const styles = useStyles();
  return <PartFailure error={failure.error} onRetry={onRetry} style={styles.failure} testID="staff-schedule-day-error" />;
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space.sm },
  empty: { paddingHorizontal: t.space.card, gap: t.space.md },
  fold: { paddingHorizontal: t.space.card },
  loading: { minHeight: t.sizes.row, alignItems: 'center', justifyContent: 'center' },
  failure: { marginHorizontal: t.space.card },
  failureOver: { marginBottom: t.space.sm },
  // The past is read, not looked for: the whole row steps back, its words stay legible.
  over: { opacity: 0.75 },
}));
