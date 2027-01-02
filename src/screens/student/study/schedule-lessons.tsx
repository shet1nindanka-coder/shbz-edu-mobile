import { useRef, type ReactNode, type Ref } from 'react';
import { View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { ShowMoreRow } from '@/components/show-more-row';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatInZone } from '@/domain/dates';
import { nameLines } from '@/domain/keep-together';
import { lessonRowDay, lessonUntilText } from '@/domain/lesson-when';
import type { ScheduleListParts } from '@/domain/open-lesson';
import { dayOnce } from '@/domain/schedule-days';
import { studentLessonName } from '@/domain/student-lesson-name';
import { zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { Hint, useLessonMove } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Icon, ListCard, ListCardTitle, ListRow, Text, useRowInset } from '@/ui';

import type { DeadlineItem } from './deadline-model';
import { ScheduleHomeworkRow } from './schedule-homework-row';
import { callSeatsLine, lessonBadge, lessonMeta, lessonRowFacts, ownStateOf, signUpRows, topicsLine, type OwnScheduleRow } from './schedule-model';
import type { HomeworkStates } from './use-homework-states';
import { useLessonCardTexts } from './use-lesson-card-texts';

export type ScheduleLessonRowProps = {
  lesson: ScheduleLessonDto;
  onPress: (lesson: ScheduleLessonDto) => void;
  /** The server-corrected clock: a lesson that was finished before its time has no end until then (102 · 3.3). */
  now: number;
  /** «Сегодня», «Пт, 18 дек.»: the row stands in a list of many days, and its spoken name begins with the day; the panel of one day has none. */
  day?: string;
  /** The day is drawn too: this row is the first one of it (`dayOnce`, 102 · 6.1). */
  showDay?: boolean;
  /** Homeworks stand among the rows of this day: its column of the time has room for «до 23:59». */
  withDue?: boolean;
  /** The row stands under «Мои занятия»: nothing else has to say that the lesson is the student's own. */
  ownSaid?: boolean;
  /** The teacher has moved it (`useLessonMove`): the first thing under the name says so until the lesson begins. */
  moved?: boolean;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, the start and the end on the left, then
 * the name on the full width, the state and under it the facts — «Идёт сейчас», «Квадратные функции», «Ведёт …» — and the seats of an
 * open lesson of others, people and «3/10», on the right. The name leaves out the day and the time that stand beside it («Математика»). The state is a
 * line of its own over the facts, not a label on the right: a label took a third of a phone's row and tore the title's words. A
 * lesson that is over is muted and names its topics as it did before; «Прошло» is only spoken; where the seats of a coming one stand it has the glyph of a file while the PDF of
 * its whiteboard is kept (Саша opened five windows to read «PDF доски нет» five times). The row opens a sheet with the action (design §7: a row does not carry buttons). The staff schedule draws its
 * rows the same way.
 */
export function ScheduleLessonRow({ lesson, onPress, now, day, showDay = true, withDue, ownSaid, moved = false, divider, inset }: ScheduleLessonRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const copy = m.student.schedule;
  const t = {
    ...useLessonCardTexts(),
    topicMore: dict.planner.lessonBoard.topicMore,
    moved: copy.moved,
    movedByTeacher: m.common.lessonMove.byTeacher,
    past: dict.schedule.calendar.legendMineStudent,
    // «Назначено учителем» did not say whose it is, beside another one-to-one lesson of the same teacher (Тимур, round 8); its window does.
    assignedBadge: dict.schedule.calendar.legendMineStudent,
  };
  const name = studentLessonName(lesson, copy.individual);
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const until = lessonUntilText(lesson, now, locale, m.common.schedule.until, zone);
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
      left={<ScheduleRowTime inList={day !== undefined} withDue={withDue} day={showDay ? day : undefined} time={time} until={until} />}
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
        until,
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

type ListProps = {
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the rows. */
  now: number;
};

type RowsProps = Pick<ListProps, 'now'> & {
  /** One part of a list: the first row of each of its days says the day. */
  rows: readonly OwnScheduleRow[];
  ownSaid: boolean;
  /** The last row of its card: the hairline under it is dropped. */
  last: boolean;
  /** `useRowInset()` of the place the card stands in: inside the card itself it is another one. */
  inset: number | undefined;
  /** Absent in a list without lessons. */
  onOpenLesson?: (lesson: ScheduleLessonDto) => void;
  /** What the rows of the homeworks say, and where they lead; absent in a list without them. */
  homeworkStates?: HomeworkStates;
  onOpenHomework?: (item: DeadlineItem) => void;
};

const nowhere = () => undefined;

/** The rows of many days: the day is drawn in the first row of it alone (102 · 6.1: «Сегодня» stood seven times one under the other), and spoken in every one. */
function DayRows({ rows, ownSaid, last, inset, now, onOpenLesson = nowhere, homeworkStates, onOpenHomework = nowhere }: RowsProps) {
  const { dict, locale, zone } = useI18n();
  const moveOf = useLessonMove();
  const says = dayOnce(rows, (row) => zonedDayKey(row.at, zone));
  return rows.map((row, index) => {
    const where = { now, day: lessonRowDay(row.at, now, locale, dict.schedule.calendar, zone), showDay: says[index], divider: !last || index < rows.length - 1, inset };
    return row.kind === 'lesson' ? (
      <ScheduleLessonRow key={row.lesson.id} {...where} lesson={row.lesson} ownSaid={ownSaid} moved={moveOf(row.lesson) !== null} onPress={onOpenLesson} />
    ) : (
      <ScheduleHomeworkRow key={row.homework.id} {...where} item={row.homework} state={homeworkStates?.get(row.homework.assignmentId)} onPress={onOpenHomework} />
    );
  });
}

const lessonRow = (lesson: ScheduleLessonDto): OwnScheduleRow => ({ kind: 'lesson', at: lesson.startsAt, lesson });

export type ScheduleLessonListProps = ListProps &
  Required<Pick<RowsProps, 'homeworkStates' | 'onOpenHomework'>> & {
    /** What is his own, lessons and homeworks by time, then the lessons of others (`studentScheduleLayout`). */
    rows: { own: readonly OwnScheduleRow[]; other: readonly ScheduleLessonDto[] };
    /** The titles of the parts (`scheduleListParts`). */
    parts: ScheduleListParts;
    /** The spoken name of the whole list: what the titles inside do not say. */
    name: string;
    /** Nothing of his own is ahead, and nothing else on the page says so: the first line of the card. */
    noneOwn?: boolean;
    /** «Можно записаться» shows its first rows and «Показать ещё {n}» (`signUpRows`); without it the list is whole. */
    onShowAll?: () => void;
    /** Where «Можно записаться» begins: a link leads there. */
    otherRef?: Ref<ViewInstance>;
    testID: string;
  };

/**
 * What is ahead: ONE card, the day at the first row of it (owner 23.12.2026: no headings of days, no counts). His own — lessons and, among them,
 * the homeworks that are still his to do (102 · 4.11) — and the lessons to sign up for are two titled parts of it: mixed together the others' were
 * taken for one's own; his own alone needs no title. Nothing is left out of it, whatever day is picked (102 · 1.9). A newcomer is told
 * first that nothing here is his yet (Тимур: a page of lessons and no word whether he had one); it is not a hint (96 R22). Under what is his
 * own the lessons of others begin with a few rows (`onShowAll`): fourteen of them stood before the fold of his past ones (Артём, round 9). In a tablet
 * panel the rows lie flat on its padding, on the page they bring the card's.
 */
export function ScheduleLessonList({ rows, parts, name, noneOwn = false, onShowAll, otherRef, testID, ...own }: ScheduleLessonListProps) {
  const theme = useTheme();
  const { m } = useI18n();
  const inset = useRowInset();
  const others = signUpRows(rows.other, onShowAll === undefined);
  const groups = [
    { key: 'own', title: parts.own, hint: null, rows: rows.own },
    { key: 'other', title: parts.other, hint: parts.otherHint, rows: others.rows.map(lessonRow) },
  ].filter((group) => group.rows.length > 0);
  return (
    <ListCard accessibilityLabel={name} testID={testID}>
      {noneOwn ? <ListRemark key="none-own" text={m.common.schedule.noneOwn} inset={inset} testID="schedule-none-own" /> : null}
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
        <DayRows key={`${group.key}-rows`} {...own} rows={group.rows} ownSaid={group.title !== null} last={index === groups.length - 1 && others.hidden === 0} inset={inset} />,
      ])}
      {onShowAll && others.hidden > 0 ? (
        <View key="more" style={{ paddingHorizontal: inset ?? theme.space.card }}>
          <ShowMoreRow count={others.hidden} onPress={onShowAll} testID="schedule-sign-up-more" />
        </View>
      ) : null}
    </ListCard>
  );
}

/** «Твоих занятий впереди нет»: a muted line in the place of a row, over the lessons he can sign up for. */
function ListRemark({ text, inset, testID }: { text: string; inset: number | undefined; testID: string }) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <View testID={testID} style={[styles.remark, { paddingHorizontal: inset ?? theme.space.card }]}>
      <Text variant="small" color="textMuted">
        {text}
      </Text>
    </View>
  );
}

export type ScheduleHomeworkListProps = Required<Pick<RowsProps, 'now' | 'homeworkStates' | 'onOpenHomework'>> & {
  rows: readonly OwnScheduleRow[];
  testID: string;
};

/**
 * His homeworks in a card of their own (102 · 4.11): he has no lesson ahead, those to sign up for stand above the month, and what is due is nothing to
 * sign up for. It explains itself — «до 23:59», «ДЗ 2 · …» —, so its name is for the ear alone.
 */
export function ScheduleHomeworkList({ rows, testID, ...own }: ScheduleHomeworkListProps) {
  const { m } = useI18n();
  const inset = useRowInset();
  if (rows.length === 0) return null;
  return (
    <ListCard accessibilityLabel={m.student.schedule.homeworkOnly} testID={testID}>
      <DayRows {...own} rows={rows} ownSaid={false} last inset={inset} />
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

export type DayFoldProps = Pick<ScheduleLessonRowProps, 'now' | 'withDue'> & {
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
 * The one fold of a day, at its end, the lessons of others that are over (`studentDay`): «Другие прошедшие занятия (2)» of today, «Другие занятия (7)»
 * of a past day. Another day picked and this one again — folded again.
 */
export function DayFold({ label, lessons, open, onToggle, onOpenLesson, onUnfold, testID, ...row }: DayFoldProps) {
  const styles = useStyles();
  return (
    <PastFold label={label} expanded={open} onToggle={onToggle} onUnfold={onUnfold} toggleStyle={styles.overToggle} testID={testID}>
      {lessons.map((lesson, index) => (
        <ScheduleLessonRow key={lesson.id} {...row} lesson={lesson} onPress={onOpenLesson} divider={index < lessons.length - 1} />
      ))}
    </PastFold>
  );
}

/** So many past lessons come with one press. */
const PAST_STEP = 10;

export type SchedulePastLessonsProps = ListProps & {
  /** All of them, the last one first. */
  lessons: readonly ScheduleLessonDto[];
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
export function SchedulePastLessons({ lessons, shown, onShown, topRef, onUnfold, end = null, ...where }: SchedulePastLessonsProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  const inset = useRowInset();
  if (lessons.length === 0) return null;
  return (
    <PastFold
      topRef={topRef}
      label={format(m.student.schedule.pastMine, { n: lessons.length })}
      expanded={shown > 0}
      onToggle={() => onShown(shown > 0 ? 0 : PAST_STEP)}
      onUnfold={onUnfold}
      style={styles.past}
      toggleStyle={theme.tablet ? null : styles.pastToggle}
      testID="schedule-past"
      after={
        lessons.length > shown || end === null ? null : (
          <Text variant="small" color="textMuted" style={theme.tablet ? null : styles.pastEnd} testID="schedule-past-end">
            {end}
          </Text>
        )
      }
    >
      <ListCard testID="schedule-past">
        <DayRows {...where} rows={lessons.slice(0, shown).map(lessonRow)} ownSaid last={lessons.length <= shown} inset={inset} />
        {/* As the last row of «Можно записаться» right over it: one thing had two looks in one column (Саша, round 9). */}
        {lessons.length > shown ? (
          <View key="more" style={{ paddingHorizontal: inset ?? theme.space.card }}>
            <ShowMoreRow count={Math.min(PAST_STEP, lessons.length - shown)} onPress={() => onShown(shown + PAST_STEP)} testID="schedule-past-more" />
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
  remark: { minHeight: t.sizes.minTouch, justifyContent: 'center', paddingVertical: t.space.sm, borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
}));
