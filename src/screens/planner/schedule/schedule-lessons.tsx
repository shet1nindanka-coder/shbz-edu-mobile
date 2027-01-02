import { useRef, useState } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { LessonListItem, ScheduleLessonDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { keepCount, lessonRowView, pickFailedText } from '@/components/lesson-row';
import { ScheduleDayHead } from '@/components/schedule-day-head';
import { ScheduleDayJump } from '@/components/schedule-day-jump';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatDayKey, formatInZone } from '@/domain/dates';
import { factsOf, keepEnd, keepNames, keepTogether, nameLines } from '@/domain/keep-together';
import { lessonRowDay, lessonUntilText } from '@/domain/lesson-when';
import { dayKeyToDate } from '@/domain/moscow-time';
import { isOwnScheduleLesson } from '@/domain/open-lesson';
import { dayOnce } from '@/domain/schedule-days';
import { formatDuration } from '@/domain/teacher-hours';
import { capitalized } from '@/domain/text';
import { yearMatters, zonedDayKey } from '@/domain/time-zone';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, FactLine, ListCard, ListCardTitle, ListRow, Spinner, Text, accessibilityLabelOf, useRowInset } from '@/ui';

import { lessonEndsAt } from '../lessons/new-lesson-logic';
import { PartFailure } from '../shared/part-failure';
import {
  dayPanelOrder,
  isSpanGoingOn,
  needsLeader,
  relativeDay,
  saysOwn,
  staffBadge,
  staffLessonMeta,
  staffListParts,
  staffRowAction,
  staffRowName,
  staffRowOwn,
  staffRowSeats,
  staffRowState,
  type OlderDay,
  type OwnNumbers,
  type OwnTime,
  type StaffBadgeKey,
  type StaffRole,
} from './schedule-logic';

export type StaffLessonRowProps = {
  lesson: ScheduleLessonDto;
  role: StaffRole;
  /** The server-corrected clock: a lesson finished before its time has no end to say. */
  now: number;
  /** «Сегодня», «Пт, 18 дек.»: a row of a list of many days is spoken with its day; the panel of the picked day has none. */
  day?: string;
  /** The row also draws it: the first one of that day in its part (`dayOnce`). */
  saysDay?: boolean;
  /** «Вы ведёте» at the teacher's own one (`saysOwn`). */
  markOwn?: boolean;
  /** Other lessons of the same teacher that go at the same time (`ownClashes`). */
  clashes?: readonly ScheduleLessonDto[];
  /** What is missing in it (`useOwnNumbers`). */
  numbers?: OwnNumbers | null;
  /** Opens the sheet with the lesson's actions; a lesson that offers none (a colleague's that has begun) is no button. */
  onPress: (lesson: ScheduleLessonDto) => void;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson of the staff schedule (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, once, the start and the
 * end on the left, then the name on the full width — of a lesson for one student it is his — under it the state that
 * matters now («Идёт сейчас», «Накладка по времени», «Нужен ведущий») on its own line and one caption: the students, else who leads it — a teacher's
 * row without that is always his own, a developer's says both; on the right only the seats of
 * an open lesson, people and «3/10», which without a limit are words of the caption, «Записано: 3». The state is not a label
 * on the right: a label took a third of a phone's row and tore the title's words. A teacher's own lesson of the coming week without a single
 * number says so, or what the AI is at, as in «Занятия»: «Вы ведёте» was all that stood at tomorrow's. A lesson that is over is muted, the word
 * «Прошло» is spoken. Everything the row leaves out is spoken. The row opens a sheet — its own lesson's with the one lesson
 * menu, somebody else's with one button; a row does not carry buttons — and is a plain row when there is nothing to do.
 */
export function StaffLessonRow({ lesson, role, now, day, saysDay = false, markOwn = false, clashes = NO_CLASHES, numbers = null, onPress, divider, inset }: StaffLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const until = lessonUntilText(lesson, now, locale, m.common.schedule.until, zone);
  const meta = staffLessonMeta(lesson, role, { ...t, leaderAssigned: m.planner.schedule.leaderAssigned, led: m.common.lesson });
  const badge = staffBadge(lesson, role);
  const state = staffRowState(lesson, role, markOwn);
  const badgeText = useBadgeText();
  const over = lesson.status === 'FINISHED';
  const tight = useTightScheduleRow();
  const seats = staffRowSeats(lesson, tight, t);
  const missing =
    numbers === null
      ? null
      : numbers.kind === 'failed'
        ? pickFailedText({ participantsCount: lesson.taken }, numbers.failed, locale, m.common.lesson)
        : numbers.kind === 'selecting'
          ? dict.planner.homeworkPlans.list.selecting
          : m.common.lesson.noNumbers;
  const facts = [
    ...[...(meta.caption ? factsOf(meta.caption) : []), seats.caption].flatMap((fact) => (fact ? [keepNames(fact, [...lesson.studentNames, ...lesson.otherTeacherNames])] : [])),
    ...(missing === null
      ? []
      : numbers?.kind === 'failed'
        ? [
            <Text key="failed" variant="small" color="redText">
              {keepCount(missing)}
            </Text>,
          ]
        : // Held whole it was torn inside a word where the seats leave it no line of its own (102 · R20).
          [keepEnd(missing)]),
  ];
  const offers = staffRowAction(lesson, role) !== null;
  const running = state === 'statusActive';
  // «Накладка по времени», beside another state «Вы ведёте · накладка»: one line in every row. What goes on now says more than the clash.
  const clash = clashes.length > 0 && !running ? (state ? m.planner.schedule.clashShort : capitalized(m.planner.schedule.clash)) : null;
  // In place of the grey sentence «Ведущий пока не назначен», which looked like one more name; the sentence is spoken.
  const unled = needsLeader(lesson, role) ? (state ? m.planner.schedule.needsLeader : capitalized(m.planner.schedule.needsLeader)) : null;
  // Whose the running one is, behind its state: «Идёт сейчас · вы ведёте».
  const ownToo = staffRowOwn(lesson, role, markOwn) ? m.planner.schedule.ownShort : null;
  // Each stands on a line of its own when it does not fit (`FactLine`); narrower than that it breaks between its words — glued, «Накладка по времени» was
  // torn inside the last one on an iPad held upright (102 · R20).
  const states = [state ? badgeText(state) : null, ownToo, clash, unled].filter((words) => words !== null);
  /** What goes on now is green; beside another fact that one alone. */
  const runningAlone = running && states.length === 1;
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
  // Of his own lesson the ear always hears whose it is, whatever state it is in and wherever the row stands.
  const ownSaid = isOwnScheduleLesson(lesson, role) && badge !== 'ownBadge' ? badgeText('ownBadge') : null;
  const label = [day, time, until, lesson.title, meta.full, badge ? badgeText(badge) : null, ownSaid, missing, clashText].filter(Boolean).join(', ');
  const row = (
    <ListRow
      title={nameLines(staffRowName(lesson).name, { fits: SCHEDULE_NAME_LINE })}
      // «Открытое занятие» / «Логарифмические уравнения» next to the time: the topic is the last word.
      titleLines={tight ? 5 : 3}
      subtitleNode={
        states.length > 0 || facts.length > 0 ? (
          <View>
            {/* On a line of its own: joined to the facts by a dot it left the dot hanging where the line broke. */}
            {states.length > 0 ? (
              <FactLine
                variant="smallStrong"
                color={runningAlone ? 'greenText' : 'label'}
                facts={states.map((words, index) =>
                  running && !runningAlone && index === 0 ? (
                    <Text key="running" variant="smallStrong" color="greenText">
                      {words}
                    </Text>
                  ) : (
                    words
                  ),
                )}
                testID={`staff-schedule-state-${lesson.id}`}
              />
            ) : null}
            {/* «Ведёт Анна Петрова» / «Записано: 2»: the line breaks between the facts and leaves no dot behind. */}
            {facts.length > 0 ? <FactLine facts={facts} factLines={tight ? 4 : 2} /> : null}
          </View>
        ) : undefined
      }
      left={<ScheduleRowTime inList={day !== undefined} day={saysDay ? day : undefined} time={time} until={until} />}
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

/**
 * A lesson of a day before the teacher's calendar begins (`OlderDay`). «Занятия» know less of it than the calendar does, but it is drawn as every other
 * lesson of a day, its hour on the left: in June the same thing looked another way than in December, and said its date a second time (Анна, round 9).
 */
function OlderLessonRow({ lesson, now, divider, onPress }: { lesson: LessonListItem; now: number; divider: boolean; onPress: (lesson: LessonListItem) => void }) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const untilText = m.common.schedule.until;
  const view = lessonRowView(lesson, { now, past: true, locale, t: dict.planner, noNumbers: m.common.lesson.noNumbers, texts: m.common.lesson, until: untilText, zone });
  // Its first fact is the date, which stands over the rows.
  const facts = factsOf(view.caption).slice(1);
  return (
    <ListRow
      title={nameLines(view.title, { fits: SCHEDULE_NAME_LINE })}
      titleLines={3}
      subtitleNode={facts.length > 0 ? <FactLine facts={facts} factLines={2} /> : undefined}
      left={
        <ScheduleRowTime
          time={lesson.startsAt === null ? '' : (formatInZone(lesson.startsAt, 'time', locale, zone) ?? '')}
          until={lessonUntilText(lesson, now, locale, untilText, zone)}
        />
      }
      meta={view.meta ?? undefined}
      onPress={() => onPress(lesson)}
      divider={divider}
      style={styles.over}
      accessibilityLabel={accessibilityLabelOf([format(m.planner.lessonsList.openLesson, { title: lesson.title }), ...view.spoken])}
      testID={`lesson-open-${lesson.id}`}
    />
  );
}

const NO_CLASHES: readonly ScheduleLessonDto[] = [];

type Clashes = ReadonlyMap<string, readonly ScheduleLessonDto[]>;

export type StaffLessonListProps = {
  /** Lessons that are not over, by time, never none (`StaffNothingAhead`). */
  lessons: readonly ScheduleLessonDto[];
  role: StaffRole;
  clashes: Clashes;
  /** What is missing in a lesson (`useOwnNumbers`). */
  numbersOf: (lesson: ScheduleLessonDto) => OwnNumbers | null;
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
 * The lessons ahead: ONE card, the day at its first row (owner 23.12.2026: no headings of days, no counts; 102 · 6.1: once). A teacher's own lessons
 * and the others' are two titled parts of it, «Мои занятия» and «Можно вести», when both kinds are there; one kind alone — and
 * the developer, who has no lessons of his own — needs no title, unless one that nobody leads has come before its time (`staffListParts`). The list leaves nothing out: the picked day stands in it too
 * (102 · 1.9). The student's list is drawn the same way.
 */
export function StaffLessonList({ lessons, role, clashes, numbersOf, onMore, loadingMore = false, moreFailure = null, onRetry, onOpenLesson, now }: StaffLessonListProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule;
  // In a tablet panel the rows lie flat on its padding (no second indent); on the page they bring the card's.
  const inset = useRowInset();
  const parts = staffListParts(lessons, role, t.sections);
  const last = parts.at(-1)?.lessons.at(-1);
  const dayOf = (startsAt: string) => lessonRowDay(startsAt, now, locale, t.calendar, zone);
  return (
    <View style={styles.section} testID="staff-schedule-upcoming">
      {/* The spoken name of the whole list: what the titles inside do not say. */}
      <ListCard accessibilityLabel={t.sections.upcoming}>
        {parts.flatMap((part) => {
          const says = dayOnce(part.lessons, (lesson) => zonedDayKey(lesson.startsAt, zone));
          return [
            part.title ? (
              <ListCardTitle key={part.key} testID={`staff-schedule-part-${part.key}`}>
                {part.title}
              </ListCardTitle>
            ) : null,
            ...part.lessons.map((lesson, index) => (
              <StaffLessonRow
                key={lesson.id}
                lesson={lesson}
                role={role}
                now={now}
                day={dayOf(lesson.startsAt)}
                saysDay={says[index]}
                clashes={clashes.get(lesson.id)}
                numbers={numbersOf(lesson)}
                onPress={onOpenLesson}
                // The row over the second title keeps its hairline.
                divider={lesson !== last}
                inset={inset}
              />
            )),
          ];
        })}
      </ListCard>
      {moreFailure ? (
        <PartFailure error={moreFailure.error} onRetry={onRetry} testID="staff-schedule-more-error" />
      ) : onMore || loadingMore ? (
        <Button variant="outline" label={dict.students.scope.showMore} loading={loadingMore} onPress={onMore} testID="staff-schedule-more" />
      ) : null}
    </View>
  );
}

/** Nothing stands ahead: one line, never a hint (96 R22). */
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
  /** A day before the teacher's calendar begins: his own lessons of it, or that the app does not see so far back (`olderDayOf`). */
  older?: OlderDay | null;
  role: StaffRole;
  /** The lessons of this day are on their way: never the previous day's under the new date, nor «занятий нет» of a day nobody has read. */
  loading?: boolean;
  /** The day (or the marks of the month above it) did not come; offline — `error: null`. */
  failure?: { error: unknown } | null;
  /** Asks for the day again. */
  onRetry: () => void;
  clashes: Clashes;
  /** What is missing in a lesson (`useOwnNumbers`). */
  numbersOf: (lesson: ScheduleLessonDto) => OwnNumbers | null;
  /** How much the teacher leads that day, in its week and its month; null — the developer. */
  ownTime?: OwnTime | null;
  /** Where an empty day leads (`jumpDay`); null — nothing is ahead. */
  nearestKey: string | null;
  now: number;
  onJump: (dayKey: string) => void;
  /** «Составить» of an empty day that is not over (102 · 4.3). */
  onCompose: (dayKey: string) => void;
  /** «‹» and «›» beside the date: the day before and the day after. */
  onStep: (delta: -1 | 1) => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** A lesson of an older day: there is nothing left to do with it but to look, and its page opens at once. */
  onOpenOlder: (lesson: LessonListItem) => void;
  /** The rows of the fold have come under its line (`fold`), at the very end of the panel: the page may have to show them. */
  onUnfold?: (fold: ViewInstance | null) => void;
};

/**
 * The picked day under the month: «Сегодня» or the weekday over the date, under it — for the developer, whose day may hold dozens — how
 * many lessons it has, for a teacher how much of them is his that day, that week and that month; then the lessons as rows. Today begins with what is
 * on now; what is over stands at its end, two and more behind the platform's one fold: by the evening five of them pushed the running one
 * under the edge of an iPad. A day that is over is shown whole.
 *
 * A day without a single lesson, today or later, offers to make one: «Составить», and the way to the nearest one is then words beside it (102 · 4.3;
 * it narrows 99 O4). A day with others' lessons is not empty, one that has not come, or is over, offers nothing.
 *
 * Of a day before the teacher's calendar begins (`older`) only his own lessons are known, by what «Занятия» say of them: that is said under
 * them. A day without one says that of his lessons alone, a day out of sight — from when they are seen.
 */
export function StaffDayPanel({
  dayKey,
  lessons,
  older = null,
  role,
  clashes,
  numbersOf,
  loading = false,
  failure = null,
  onRetry,
  ownTime = null,
  nearestKey,
  now,
  onJump,
  onCompose,
  onStep,
  onOpenLesson,
  onOpenOlder,
  onUnfold,
}: StaffDayPanelProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.calendar;
  const todayKey = zonedDayKey(now, zone);
  const dateOf = (key: string) => formatDayKey(key, yearMatters(dayKeyToDate(key), now) ? 'shortDate' : 'dayMonth', locale) ?? key;
  const olderRows = older?.kind === 'own' ? older.lessons : [];
  const total = lessons.length + olderRows.length;
  const composes = total === 0 && older === null && !loading && !failure && dayKey >= todayKey;
  const emptyText =
    older === null
      ? t.dayEmptyStaff
      : older.kind === 'own'
        ? m.planner.schedule.pastOwnNone
        : format(m.common.schedule.reach, { date: keepTogether(dateOf(older.from)) });
  const markOwn = saysOwn(lessons, role, total);
  // The fold belongs to the day: another day, and today picked again, begin folded.
  const [unfolded, setUnfolded] = useState<string | null>(null);
  const open = unfolded === dayKey;
  if (unfolded !== null && !open) setUnfolded(null);
  const foldRef = useRef<ViewInstance>(null);
  // Only the press that unfolds moves the page, not a row that gets another height later.
  const unfolding = useRef(false);
  const { shown, folded } = dayPanelOrder(lessons, { today: dayKey === todayKey, role });
  const rowsOf = (rows: readonly ScheduleLessonDto[], more: boolean) =>
    rows.map((lesson, index) => (
      <StaffLessonRow
        key={lesson.id}
        lesson={lesson}
        role={role}
        now={now}
        markOwn={markOwn}
        clashes={clashes.get(lesson.id)}
        numbers={numbersOf(lesson)}
        onPress={onOpenLesson}
        divider={more || index < rows.length - 1}
      />
    ));

  return (
    <View accessibilityLiveRegion="polite" testID="staff-schedule-day-panel">
      <ScheduleDayHead dayKey={dayKey} relative={relativeDay(dayKey, now, zone, t)} onPrev={() => onStep(-1)} onNext={() => onStep(1)} testID="staff-schedule-day">
        {role === 'DEVELOPER' && !loading && lessons.length > 0 ? (
          <Text variant="small" color="textMuted" tabular testID="staff-schedule-day-count">
            {capitalized(format(t.dayAriaLessons, { n: lessons.length }))}
          </Text>
        ) : null}
      </ScheduleDayHead>
      {/* Under the head and not in it: beside the arrows each of the sums took two lines of a phone. */}
      {ownTime ? <OwnTimeLine {...ownTime} dayKey={dayKey} /> : null}
      {failure ? <PartFailure error={failure.error} onRetry={onRetry} style={[styles.failure, loading ? null : styles.failureOver]} testID="staff-schedule-day-error" /> : null}
      {loading && failure ? null : loading ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={t.dayLoading} style={styles.loading} testID="staff-schedule-day-loading">
          <Spinner size={theme.sizes.icon.md} color="accentSolid" />
        </View>
      ) : total === 0 ? (
        <EmptyState
          variant="plain"
          inset={theme.space.card}
          title={emptyText}
          action={
            composes ? (
              <View style={styles.ways}>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon="plus"
                  label={m.planner.lessonsList.compose}
                  accessibilityLabel={format(m.planner.schedule.composeOn, { date: dateOf(dayKey) })}
                  onPress={() => onCompose(dayKey)}
                  testID="staff-schedule-day-compose"
                />
                {nearestKey ? (
                  <View style={styles.way}>
                    <ScheduleDayJump quiet dayKey={nearestKey} pickedKey={dayKey} now={now} onJump={onJump} testID="staff-schedule-day-jump" />
                  </View>
                ) : null}
              </View>
            ) : nearestKey ? (
              <ScheduleDayJump dayKey={nearestKey} pickedKey={dayKey} now={now} onJump={onJump} testID="staff-schedule-day-jump" />
            ) : null
          }
          testID="staff-schedule-day-empty"
        />
      ) : (
        <>
          {olderRows.map((lesson, index) => (
            <OlderLessonRow key={lesson.id} lesson={lesson} now={now} divider={lessons.length > 0 || index < olderRows.length - 1} onPress={onOpenOlder} />
          ))}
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
          {older?.kind === 'own' ? (
            <Text variant="small" color="textMuted" style={styles.note} testID="staff-schedule-day-own">
              {m.planner.schedule.pastOwn}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

/**
 * «Вы ведёте 10 занятий, 7 ч 30 мин · за неделю 14 занятий, 10 ч · за январь провели 61 (58 ч), впереди 17» (`ownTimeOf`): of a period that
 * is going on what is over and what is left are two figures. Nothing, when there is nothing. The month is the one of the picked day.
 */
function OwnTimeLine({ dayKey, day, week, month }: OwnTime & { dayKey: string }) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = m.planner.schedule;
  const lessonsIn = (n: number) => plural(locale, n, dict.planner.statistics.hours.lessonsForms);
  const timeOf = (minutes: number) => formatDuration(minutes, dict.planner.statistics.hours.duration);
  // «январь» of the calendar's title, «январь 2027 г.».
  const [monthName = ''] = (formatDayKey(dayKey, 'monthYear', locale) ?? '').split(' ');
  const parts = [
    { span: day, text: t.ownDay, held: null },
    { span: week, text: t.ownWeek, held: t.ownWeekHeld },
    { span: month, text: t.ownMonth, held: t.ownMonthHeld },
  ].flatMap(({ span, text, held }) => {
    if (!span) return [];
    if (held === null || !isSpanGoingOn(span)) return [keepTogether(format(text, { lessons: lessonsIn(span.lessons), time: timeOf(span.minutes), month: monthName }))];
    // Longer than a line of a small phone: it may break, but not inside «94 ч 45 мин» or «впереди 14».
    return [format(held, { held: span.held.lessons, time: keepTogether(timeOf(span.held.minutes)), n: span.lessons - span.held.lessons, month: monthName })];
  });
  if (parts.length === 0) return null;
  const facts = parts.map((fact, index) => (index === 0 ? capitalized(fact) : fact));
  return (
    <View style={styles.ownTime}>
      <FactLine facts={facts} tabular accessibilityLabel={facts.join(', ')} testID="staff-schedule-day-hours" />
      {[day, week, month].some((span) => span?.together) ? (
        <Hint>
          <Text variant="small" color="textMuted" testID="staff-schedule-day-hours-hint">
            {t.ownTogether}
          </Text>
        </Hint>
      ) : null}
    </View>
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
  // As close to the date as a line of the head itself.
  ownTime: { paddingHorizontal: t.space.card, marginTop: t.space.xxxs - t.space.xs, paddingBottom: t.space.xs, gap: t.space.xxxs },
  // Under one another where both do not fit, and then each keeps its 44 to press: the words are as high as the button.
  ways: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.lg, rowGap: t.space.xs },
  way: { minHeight: t.sizes.control.sm, justifyContent: 'center', maxWidth: '100%' },
  fold: { paddingHorizontal: t.space.card },
  note: { paddingHorizontal: t.space.card, paddingTop: t.space.sm },
  loading: { minHeight: t.sizes.row, alignItems: 'center', justifyContent: 'center' },
  failure: { marginHorizontal: t.space.card },
  failureOver: { marginBottom: t.space.sm },
  // The past is read, not looked for: the whole row steps back, its words stay legible.
  over: { opacity: 0.75 },
}));
