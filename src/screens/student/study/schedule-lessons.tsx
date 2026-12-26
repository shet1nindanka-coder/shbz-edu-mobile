import { useRef, useState } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatInZone } from '@/domain/dates';
import { keepTogether, nameLines } from '@/domain/keep-together';
import { lessonRowDay } from '@/domain/lesson-when';
import type { ScheduleListParts } from '@/domain/open-lesson';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, FactLine, Icon, ListCard, ListCardTitle, ListRow, PressableScale, Text, useRowInset } from '@/ui';

import { lessonBadge, lessonMeta, lessonRowFacts, oneToOne, ownStateOf, type ScheduleListRow } from './schedule-model';

export type ScheduleLessonRowProps = {
  lesson: ScheduleLessonDto;
  onPress: (lesson: ScheduleLessonDto) => void;
  /** «Сегодня», «Пт, 18 дек.»: a list of many days names the day in the row; the panel of one day does not. */
  day?: string;
  /** The row stands under «Мои занятия»: nothing else has to say that the lesson is the student's own. */
  ownSaid?: boolean;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, the start time and the duration on the left, then
 * the name on the full width, the state and under it the facts — «Идёт сейчас», «Ведёт …» — and the seats of an open lesson,
 * people and «3/10», on the right. The name leaves out the day and the time that stand beside it («Математика»). The state is a
 * line of its own over the facts, not a label on the right: a label took a third of a phone's row and tore the title's words. A
 * lesson that is over is muted; «Прошло» is only spoken. The row opens a sheet with the action (design §7: a row does not carry buttons). The staff schedule draws its
 * rows the same way.
 */
export function ScheduleLessonRow({ lesson, onPress, day, ownSaid, divider, inset }: ScheduleLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = { ...dict.schedule.card, individual: m.student.schedule.individual, past: dict.schedule.calendar.legendMineStudent };
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const badge = lessonBadge(lesson);
  const own = ownStateOf(lesson);
  // Spoken always, also under «Мои занятия»: a row is told apart from the next one by itself.
  const states = [...new Set([badge, own])].map((key) => (key ? t[key] : null));
  const { lead, facts, seats } = lessonRowFacts(lesson, t, { ownSaid });
  const tight = useTightScheduleRow();
  // The seats come into a tight row in words: «1/10» in a line of text would not say what it counts.
  const said = tight && seats ? [...facts, format(t.seats, seats)] : facts;
  return (
    <ListRow
      title={nameLines(lesson.nameNearTime, { fits: SCHEDULE_NAME_LINE })}
      titleLines={tight ? 5 : 3}
      subtitleNode={
        lead || said.length > 0 ? (
          <View>
            {lead ? (
              <FactLine
                variant="smallStrong"
                color={lead.green ? 'greenText' : 'label'}
                facts={lead.facts}
                factLines={2}
                testID={`schedule-lesson-state-${lesson.id}`}
              />
            ) : null}
            {said.length > 0 ? <FactLine facts={said} factLines={tight ? 3 : 2} testID={`schedule-lesson-facts-${lesson.id}`} /> : null}
          </View>
        ) : undefined
      }
      left={<ScheduleRowTime day={day} time={time} duration={duration} />}
      right={
        seats && !tight ? <SeatsFigure taken={seats.taken} capacity={seats.capacity} testID={`schedule-lesson-seats-${lesson.id}`} /> : undefined
      }
      style={lesson.status === 'FINISHED' ? styles.over : undefined}
      onPress={() => onPress(lesson)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[day, time, duration, lesson.nameNearTime, oneToOne(lesson, t.individual), ...lessonMeta(lesson, t), ...states].filter(Boolean).join(', ')}
      testID={`schedule-lesson-${lesson.id}`}
    />
  );
}

type RowsProps = {
  rows: readonly ScheduleListRow[];
  /** `schedule-day-elsewhere-…` of the day that is left out. */
  part: string;
  ownSaid: boolean;
  /** The last row of its card: the hairline under it is dropped. */
  last: boolean;
  /** `useRowInset()` of the place the card stands in: inside the card itself it is another one. */
  inset: number | undefined;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** Where the left-out day is: under the month above the list, or in the panel beside it. */
  dayPlace: 'above' | 'beside';
  /** Leads to that day; without it the row only says where it is. */
  onShowDay?: () => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the rows. */
  now: number;
};

/** The rows of many days: the day in every row, the one that is open elsewhere as one muted line in its place. */
function LessonRows({ rows, part, ownSaid, last, inset, onOpenLesson, dayPlace, onShowDay, now }: RowsProps) {
  const { dict, m, locale, zone } = useI18n();
  const dayOf = (startsAt: string) => lessonRowDay(startsAt, now, locale, dict.schedule.calendar, zone);
  return rows.map((row, index) => {
    const divider = !last || index < rows.length - 1;
    return row.kind === 'lesson' ? (
      <ScheduleLessonRow
        key={row.lesson.id}
        lesson={row.lesson}
        day={dayOf(row.lesson.startsAt)}
        ownSaid={ownSaid}
        onPress={onOpenLesson}
        divider={divider}
        inset={inset}
      />
    ) : (
      <DayElsewhereRow
        key="day"
        text={format(dayPlace === 'above' ? m.student.schedule.dayAbove : m.student.schedule.dayBeside, { day: keepTogether(dayOf(row.startsAt)) })}
        onPress={onShowDay}
        divider={divider}
        inset={inset}
        testID={`schedule-day-elsewhere-${part}`}
      />
    );
  });
}

export type ScheduleLessonListProps = Pick<RowsProps, 'onOpenLesson' | 'dayPlace' | 'onShowDay' | 'now'> & {
  /** Own lessons, then the others; each part by time (`studentScheduleLayout`). */
  rows: { own: readonly ScheduleListRow[]; other: readonly ScheduleListRow[] };
  /** The titles of the parts (`scheduleListParts`). */
  parts: ScheduleListParts;
  testID: string;
};

/**
 * The lessons ahead: ONE card, the day in every row (owner 23.12.2026: no headings of days, no counts). Own lessons and the ones
 * to sign up for are two titled parts of it — mixed together the others' were taken for one's own; own lessons alone need no
 * title. The day that is open beside the list is one muted row in its place, «Вт, 29 дек. — выше, под календарём». In a tablet
 * panel the rows lie flat on its padding, on the page they bring the card's.
 */
export function ScheduleLessonList({ rows, parts, testID, ...where }: ScheduleLessonListProps) {
  const { dict } = useI18n();
  const inset = useRowInset();
  const groups = [
    { key: 'own', title: parts.own, rows: rows.own },
    { key: 'other', title: parts.other, rows: rows.other },
  ].filter((group) => group.rows.length > 0);
  return (
    // The spoken name of the whole list: what the titles inside do not say.
    <ListCard accessibilityLabel={dict.schedule.sections.upcoming} testID={testID}>
      {groups.flatMap((group, index) => [
        group.title ? (
          <ListCardTitle key={group.key} testID={`schedule-part-${group.key}`}>
            {group.title}
          </ListCardTitle>
        ) : null,
        // The row over the second title keeps its hairline.
        <LessonRows key={`${group.key}-rows`} {...where} rows={group.rows} part={group.key} ownSaid={group.title !== null} last={index === groups.length - 1} inset={inset} />,
      ])}
    </ListCard>
  );
}

/** So many past lessons come with one press. */
const PAST_STEP = 10;

export type SchedulePastLessonsProps = Pick<RowsProps, 'rows' | 'onOpenLesson' | 'dayPlace' | 'onShowDay' | 'now'> & {
  /** How many lessons are behind the row; the day that is open elsewhere makes one row of several. */
  total: number;
  /** The rows have just come under the pressed one, at the very end of the page: the owner of the scroller brings them into sight. */
  onUnfold: (rows: ViewInstance | null, toggle: ViewInstance | null) => void;
};

/**
 * «Прошедшие занятия (4)» under everything: what is over is folded (owner 23.12.2026). In the month they are only dots, and the last
 * lesson — its topics, the PDF of its whiteboard — had to be found by pressing one day after another. The last one comes first;
 * nothing is over — no row. All of them are the student's own, so the rows do not say it.
 */
export function SchedulePastLessons({ rows, total, onUnfold, ...where }: SchedulePastLessonsProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const inset = useRowInset();
  const [shown, setShown] = useState(0);
  const toggleRef = useRef<ViewInstance>(null);
  const rowsRef = useRef<ViewInstance>(null);
  // Only the press that unfolds moves the page: not «Показать ещё», and not a row that has got another height.
  const unfolding = useRef(false);
  if (total === 0) return null;
  return (
    <View ref={toggleRef} collapsable={false} style={styles.past}>
      <View style={theme.tablet ? null : styles.pastToggle}>
        <DisclosureRow
          label={format(dict.students.lessons.pastLessons, { n: total })}
          expanded={shown > 0}
          onToggle={() => {
            unfolding.current = shown === 0;
            setShown(shown > 0 ? 0 : PAST_STEP);
          }}
          testID="schedule-past-toggle"
        />
      </View>
      {shown > 0 ? (
        <View
          ref={rowsRef}
          collapsable={false}
          onLayout={() => {
            if (!unfolding.current) return;
            unfolding.current = false;
            onUnfold(rowsRef.current, toggleRef.current);
          }}
        >
          <ListCard testID="schedule-past">
            <LessonRows {...where} rows={rows.slice(0, shown)} part="past" ownSaid last inset={inset} />
          </ListCard>
        </View>
      ) : null}
      {shown > 0 && rows.length > shown ? (
        <Button variant="outline" label={dict.students.scope.showMore} onPress={() => setShown(shown + PAST_STEP)} testID="schedule-past-more" />
      ) : null}
    </View>
  );
}

/** The place of the lessons that are shown in the day panel: muted, a line high, and it leads there. */
function DayElsewhereRow({ text, onPress, divider, inset, testID }: { text: string; onPress?: () => void; divider: boolean; inset?: number; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  const row = [styles.elsewhere, divider ? styles.divider : null, { paddingHorizontal: inset ?? theme.space.card }];
  const words = (
    <Text variant="small" color="textMuted" style={styles.elsewhereText}>
      {text}
    </Text>
  );
  if (!onPress) {
    return (
      <View testID={testID} style={row}>
        {words}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} scaleTo={1} style={row} pressedStyle={styles.pressed} testID={testID}>
      {words}
      <Icon name="chevronUp" size={theme.sizes.icon.sm} color="textMuted" />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  over: { opacity: 0.75 },
  past: { gap: t.space.xs },
  // On the page the row stands level with the text of the cards around it, as in «Занятия» of the staff.
  pastToggle: { paddingHorizontal: t.space.xxs },
  elsewhere: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm },
  elsewhereText: { flexShrink: 1 },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
}));
