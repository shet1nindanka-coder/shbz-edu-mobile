import { useRef, type ReactNode, type Ref } from 'react';
import { View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { DayElsewhereRow } from '@/components/schedule-day-elsewhere';
import { ShowMoreRow } from '@/components/show-more-row';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatInZone } from '@/domain/dates';
import { keepTogether, nameLines } from '@/domain/keep-together';
import { lessonRowDay } from '@/domain/lesson-when';
import type { ScheduleListParts } from '@/domain/open-lesson';
import { studentLessonName } from '@/domain/student-lesson-name';
import { format, useI18n } from '@/i18n';
import { Hint, useLessonMove } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Icon, ListCard, ListCardTitle, ListRow, Text, useRowInset } from '@/ui';

import { callSeatsLine, lessonBadge, lessonMeta, lessonRowFacts, ownStateOf, signUpRows, topicsLine, type ScheduleListRow } from './schedule-model';
import { useLessonCardTexts } from './use-lesson-card-texts';

export type ScheduleLessonRowProps = {
  lesson: ScheduleLessonDto;
  onPress: (lesson: ScheduleLessonDto) => void;
  /** «Сегодня», «Пт, 18 дек.»: a list of many days names the day in the row; the panel of one day does not. */
  day?: string;
  /** The row stands under «Мои занятия»: nothing else has to say that the lesson is the student's own. */
  ownSaid?: boolean;
  /** The teacher has moved it (`useLessonMove`): the first thing under the name says so until the lesson begins. */
  moved?: boolean;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, the start time and the duration on the left, then
 * the name on the full width, the state and under it the facts — «Идёт сейчас», «Квадратные функции», «Ведёт …» — and the seats of an
 * open lesson of others, people and «3/10», on the right. The name leaves out the day and the time that stand beside it («Математика»). The state is a
 * line of its own over the facts, not a label on the right: a label took a third of a phone's row and tore the title's words. A
 * lesson that is over is muted and names its topics as it did before; «Прошло» is only spoken; where the seats of a coming one stand it has the glyph of a file while the PDF of
 * its whiteboard is kept (Саша opened five windows to read «PDF доски нет» five times). The row opens a sheet with the action (design §7: a row does not carry buttons). The staff schedule draws its
 * rows the same way.
 */
export function ScheduleLessonRow({ lesson, onPress, day, ownSaid, moved = false, divider, inset }: ScheduleLessonRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const copy = m.student.schedule;
  const t = {
    ...useLessonCardTexts(),
    seatsFree: copy.seatsFree,
    seatsFreeNone: copy.seatsFreeNone,
    topicMore: dict.planner.lessonBoard.topicMore,
    moved: copy.moved,
    movedByTeacher: m.common.lessonMove.byTeacher,
    past: dict.schedule.calendar.legendMineStudent,
    // «Назначено учителем» did not say whose it is, beside another one-to-one lesson of the same teacher (Тимур, round 8); its window does.
    assignedBadge: dict.schedule.calendar.legendMineStudent,
  };
  const name = studentLessonName(lesson, copy.individual);
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const badge = lessonBadge(lesson);
  const own = ownStateOf(lesson);
  // Spoken always, also under «Мои занятия»: a row is told apart from the next one by itself.
  const states = [...new Set([badge, own])].map((key) => (key ? t[key] : null));
  const { lead, facts, seats } = lessonRowFacts(lesson, t, { ownSaid, moved });
  const tight = useTightScheduleRow();
  // The seats come into a tight row in words: «1/10» in a line of text would not say what it counts.
  const caption = tight && seats ? [...facts, format(t.seats, seats)] : facts;
  const hasPdf = lesson.status === 'FINISHED' && lesson.boardPdfUntil !== null;
  return (
    <ListRow
      title={nameLines(name, { fits: SCHEDULE_NAME_LINE })}
      titleLines={tight ? 5 : 3}
      subtitleNode={
        lead || caption.length > 0 ? (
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
            {/* Two leaders beside the seats take three lines on a small phone; nobody of them is cut. */}
            {caption.length > 0 ? <FactLine facts={caption} factLines={3} testID={`schedule-lesson-facts-${lesson.id}`} /> : null}
          </View>
        ) : undefined
      }
      left={<ScheduleRowTime day={day} time={time} duration={duration} />}
      right={
        hasPdf ? (
          <View testID={`schedule-lesson-pdf-${lesson.id}`}>
            <Icon name="file" size={theme.sizes.icon.md} color="textMuted" />
          </View>
        ) : seats && !tight ? (
          <SeatsFigure taken={seats.taken} capacity={seats.capacity} testID={`schedule-lesson-seats-${lesson.id}`} />
        ) : undefined
      }
      style={lesson.status === 'FINISHED' ? styles.over : undefined}
      onPress={() => onPress(lesson)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[
        day,
        time,
        duration,
        moved ? copy.moved : null,
        name,
        hasPdf ? copy.hasPdf : null,
        lesson.enrolled ? topicsLine(lesson, dict.schedule.nextUp) : null,
        ...lessonMeta(lesson, t),
        // A fact of its window (98 §3.5: a row has one): for the eye it is there.
        callSeatsLine(lesson, locale, t.callSeatsForms),
        ...states,
      ]
        .filter(Boolean)
        .join(', ')}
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
  const moveOf = useLessonMove();
  const dayOf = (startsAt: string) => lessonRowDay(startsAt, now, locale, dict.schedule.calendar, zone);
  return rows.map((row, index) => {
    const divider = !last || index < rows.length - 1;
    return row.kind === 'lesson' ? (
      <ScheduleLessonRow
        key={row.lesson.id}
        lesson={row.lesson}
        day={dayOf(row.lesson.startsAt)}
        ownSaid={ownSaid}
        moved={moveOf(row.lesson) !== null}
        onPress={onOpenLesson}
        divider={divider}
        inset={inset}
      />
    ) : (
      <DayElsewhereRow
        key="day"
        text={format(dayPlace === 'above' ? m.common.schedule.dayAbove : m.common.schedule.dayBeside, { day: keepTogether(dayOf(row.startsAt)) })}
        count={row.count}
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
  /** Nothing of his own is ahead, and nothing else on the page says so: the first line of the card. */
  noneOwn?: boolean;
  /** «Можно записаться» shows its first rows and «Показать ещё {n}» (`signUpRows`); without it the list is whole. */
  onShowAll?: () => void;
  /** Where «Можно записаться» begins: a link leads there. */
  otherRef?: Ref<ViewInstance>;
  testID: string;
};

/**
 * The lessons ahead: ONE card, the day in every row (owner 23.12.2026: no headings of days, no counts). Own lessons and the ones
 * to sign up for are two titled parts of it — mixed together the others' were taken for one's own; own lessons alone need no
 * title. The day that is open beside the list is one muted row in its place, «Вт, 29 дек. — под календарём». A newcomer is told
 * first that nothing here is his yet (Тимур: a page of lessons and no word whether he had one); it is not a hint (96 R22). Under lessons of his
 * own those of others begin with a few rows (`onShowAll`): fourteen of them stood before the fold of his past ones (Артём, round 9). In a tablet
 * panel the rows lie flat on its padding, on the page they bring the card's.
 */
export function ScheduleLessonList({ rows, parts, noneOwn = false, onShowAll, otherRef, testID, ...where }: ScheduleLessonListProps) {
  const theme = useTheme();
  const { dict, m } = useI18n();
  const inset = useRowInset();
  const others = signUpRows(rows.other, onShowAll === undefined);
  const groups = [
    { key: 'own', title: parts.own, hint: null, rows: rows.own },
    { key: 'other', title: parts.other, hint: parts.otherHint, rows: others.rows },
  ].filter((group) => group.rows.length > 0);
  return (
    // The spoken name of the whole list: what the titles inside do not say.
    <ListCard accessibilityLabel={dict.schedule.sections.upcoming} testID={testID}>
      {noneOwn ? <DayElsewhereRow key="none-own" text={m.common.schedule.noneOwn} divider inset={inset} testID="schedule-none-own" /> : null}
      {groups.flatMap((group, index) => [
        // A mark without a height: the title itself has to stay a child of the card, which knows where it stands.
        group.key === 'other' ? <View key="other-top" ref={otherRef} collapsable={false} /> : null,
        group.title ? (
          <ListCardTitle key={group.key} first={index === 0 && !noneOwn} testID={`schedule-part-${group.key}`}>
            {group.title}
          </ListCardTitle>
        ) : null,
        // Until when one can sign up, and what becomes of a lesson that is on: a newcomer was lost here (the site, 26.12.2026).
        group.hint ? (
          <Hint key={`${group.key}-hint`}>
            <Text variant="hint" style={{ paddingHorizontal: inset ?? theme.space.card, paddingBottom: theme.space.xxs }} testID={`schedule-hint-${group.key}`}>
              {group.hint}
            </Text>
          </Hint>
        ) : null,
        // The row over the second title keeps its hairline.
        <LessonRows key={`${group.key}-rows`} {...where} rows={group.rows} part={group.key} ownSaid={group.title !== null} last={index === groups.length - 1 && others.hidden === 0} inset={inset} />,
      ])}
      {onShowAll && others.hidden > 0 ? (
        <View key="more" style={{ paddingHorizontal: inset ?? theme.space.card }}>
          <ShowMoreRow count={others.hidden} onPress={onShowAll} testID="schedule-sign-up-more" />
        </View>
      ) : null}
    </ListCard>
  );
}

type UnfoldHandler = (rows: ViewInstance | null, toggle: ViewInstance | null) => void;

type PastFoldProps = {
  label: string;
  expanded: boolean;
  onToggle: () => void;
  /** The rows have just come under the pressed one: the owner of the scroller brings them into sight. */
  onUnfold: UnfoldHandler;
  toggleStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /** `{testID}-toggle`. */
  testID: string;
  /** What is folded. */
  children: ReactNode;
  /** Under it, while it is open. */
  after?: ReactNode;
  topRef?: Ref<ViewInstance>;
};

/** What is over, behind one row (owner 23.12.2026). */
function PastFold({ label, expanded, onToggle, onUnfold, toggleStyle, style, testID, children, after, topRef }: PastFoldProps) {
  const toggleRef = useRef<ViewInstance>(null);
  const rowsRef = useRef<ViewInstance>(null);
  // Only the press that unfolds moves the page: not «Показать ещё», and not a row that has got another height.
  const unfolding = useRef(false);
  return (
    <View ref={toggleRef} collapsable={false} style={style}>
      <View ref={topRef} collapsable={false} style={toggleStyle}>
        <DisclosureRow
          label={label}
          expanded={expanded}
          onToggle={() => {
            unfolding.current = !expanded;
            onToggle();
          }}
          testID={`${testID}-toggle`}
        />
      </View>
      {expanded ? (
        <View
          ref={rowsRef}
          collapsable={false}
          onLayout={() => {
            if (!unfolding.current) return;
            unfolding.current = false;
            onUnfold(rowsRef.current, toggleRef.current);
          }}
        >
          {children}
        </View>
      ) : null}
      {expanded ? after : null}
    </View>
  );
}

export type DayFoldProps = {
  label: string;
  /** What is folded, by time. */
  lessons: readonly ScheduleLessonDto[];
  /** Held by the page: a tablet that is split draws this panel anew. */
  open: boolean;
  onToggle: () => void;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  onUnfold: UnfoldHandler;
  testID: string;
};

/**
 * The one fold of a day, at its end: «Прошедшие занятия (2)» of today, others' among them (`todayOrder`); «Другие занятия (7)» of a day that
 * is over (`studentPastDay`). Another day picked and this one again — folded again.
 */
export function DayFold({ label, lessons, open, onToggle, onOpenLesson, onUnfold, testID }: DayFoldProps) {
  const styles = useStyles();
  return (
    <PastFold label={label} expanded={open} onToggle={onToggle} onUnfold={onUnfold} toggleStyle={styles.overToggle} testID={testID}>
      {lessons.map((lesson, index) => (
        <ScheduleLessonRow key={lesson.id} lesson={lesson} onPress={onOpenLesson} divider={index < lessons.length - 1} />
      ))}
    </PastFold>
  );
}

/** So many past lessons come with one press. */
const PAST_STEP = 10;

export type SchedulePastLessonsProps = Pick<RowsProps, 'rows' | 'onOpenLesson' | 'dayPlace' | 'onShowDay' | 'now'> & {
  /** How many lessons are behind the row; the day that is open elsewhere makes one row of several. */
  total: number;
  /** How many rows are unfolded, 0 — none; held by the page, as `open` of `DayFold`. */
  shown: number;
  onShown: (shown: number) => void;
  /** Where the fold stands. */
  topRef?: Ref<ViewInstance>;
  onUnfold: UnfoldHandler;
  /** Under the last of them: from which day on the server gives lessons at all (`scheduleReach`); null — he had none before it. */
  end?: string | null;
};

/**
 * «Мои прошедшие занятия (4)» under everything: what is over is folded (owner 23.12.2026). In the month they are only dots, and the last
 * lesson — its topics, the PDF of its whiteboard — had to be found by pressing one day after another. The last one comes first;
 * nothing is over — no row. All of them are the student's own: the row says so, those behind it do not repeat it. After a year they are not all
 * he had: the line under the last one says since when they are (Саша, round 9).
 */
export function SchedulePastLessons({ rows, total, shown, onShown, topRef, onUnfold, end = null, ...where }: SchedulePastLessonsProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  const inset = useRowInset();
  if (total === 0) return null;
  return (
    <PastFold
      topRef={topRef}
      label={format(m.student.schedule.pastMine, { n: total })}
      expanded={shown > 0}
      onToggle={() => onShown(shown > 0 ? 0 : PAST_STEP)}
      onUnfold={onUnfold}
      style={styles.past}
      toggleStyle={theme.tablet ? null : styles.pastToggle}
      testID="schedule-past"
      after={
        rows.length > shown || end === null ? null : (
          <Text variant="small" color="textMuted" style={theme.tablet ? null : styles.pastEnd} testID="schedule-past-end">
            {end}
          </Text>
        )
      }
    >
      <ListCard testID="schedule-past">
        <LessonRows {...where} rows={rows.slice(0, shown)} part="past" ownSaid last={rows.length <= shown} inset={inset} />
        {/* As the last row of «Можно записаться» right over it: one thing had two looks in one column (Саша, round 9). */}
        {rows.length > shown ? (
          <View key="more" style={{ paddingHorizontal: inset ?? theme.space.card }}>
            <ShowMoreRow count={Math.min(PAST_STEP, rows.length - shown)} onPress={() => onShown(shown + PAST_STEP)} testID="schedule-past-more" />
          </View>
        ) : null}
      </ListCard>
    </PastFold>
  );
}

const useStyles = makeStyles((t) => ({
  over: { opacity: 0.75 },
  past: { gap: t.space.xs },
  // On the page the row stands level with the text of the cards around it, as in «Занятия» of the staff.
  pastToggle: { paddingHorizontal: t.space.xxs },
  // Level with the texts of the rows over it.
  pastEnd: { paddingHorizontal: t.space.card },
  // … and inside the card of the day with its rows.
  overToggle: { paddingHorizontal: t.space.card },
}));
