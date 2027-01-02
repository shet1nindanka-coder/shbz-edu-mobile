import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { LessonItemResult, TeacherStudentLesson } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { useHandout } from '@/components/lessons';
import { useListPageStyle } from '@/components/list-page';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { useStableGroups } from '@/components/stable-list';
import { useStudentNextLesson } from '@/components/student-next-lesson';
import { FOLDED_LIST_STEP } from '@/domain/folded-list';
import { nameLines } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, ListRow, LoadingState, Notice, Panel, Panels, Text } from '@/ui';

import { useOnLeave } from '../students/use-on-leave';
import { usePanelRow } from '../students/use-panel-row';
import { aboutLessons } from './about-logic';
import { CardScreen, type CardChrome } from './card-screen';
import { LessonAddSheet } from './lesson-add-sheet';
import { LessonCaption } from './lesson-caption';
import { LessonCard } from './lesson-card';
import { LessonComposeCard } from './lesson-compose-card';
import { LessonDetail } from './lesson-detail';
import { hasResults, lessonMarks, lessonOutcome } from './lesson-outcome';
import { buildLessonRows, lessonCardTexts, lessonGroup, lessonsByStart, type LessonItem, type LessonRow } from './lessons-logic';
import { MoreRows } from './more-rows';
import { portionWith } from './review-logic';
import { useLanding } from './use-landing';
import { useLessonAttendance } from './use-lesson-attendance';
import { useOtherTeacherLesson, useTeacherSchedule } from './use-other-lesson';
import { useStudentGone } from './use-student-gone';
import { useStudentLessons } from './use-student-lessons';
import { listToTop, useToTop } from './use-to-top';

export type LessonsTabProps = {
  studentId: string;
  studentName: string;
  chrome: CardChrome;
  /** The visit of the card (`useCardVisit`): a new one folds the past lessons again and forgets the places. */
  visit: number;
  /** Call right before the segment opens the file viewer or a lesson: a return from it continues the visit. */
  onLeavingForMoment: () => void;
};

const NO_LESSONS: readonly TeacherStudentLesson[] = [];
const NO_ROWS: readonly LessonRow[] = [];
/** A row is looked at once half of it has been on the screen. */
const LOOKED_AT = { itemVisiblePercentThreshold: 50 } as const;
/** What a line of the panel's title holds on an upright iPad. */
const PANEL_TITLE_LINE = 36;
const lessonKey = (lesson: TeacherStudentLesson) => lesson.id;

/**
 * `teacher.student.lessons` (docs/spec/04-teacher-students.md S6): the student's lessons in order of time,
 * under the "compose a lesson" invitation — results per problem, set editing, "Retry" of the AI selection,
 * and the ways out to the lesson board, the handout and a homework from the results. What is over is hidden under
 * «Прошедшие занятия (N)» (owner 23.12.2026), closed on every visit, in portions of thirty; a lesson that ends meanwhile stays where it is.
 * A phone lists the lessons as cards that unfold; a tablet lists them on the left and shows the selected one on the
 * right, and with nothing ahead it opens the past ones by itself: its second panel must not be empty. The lesson the teacher has opened goes
 * from one arrangement to the other (`useLanding`).
 * An empty segment says why, hints on or off: a teacher sees only the lessons he leads. When the nearest lesson of the student is
 * with another teacher, one line under the lessons ahead says so (`useOtherTeacherLesson`): the list of students names it. The first
 * show waits for it, or it would push «Прошедшие занятия» down under the finger; one that comes later stands last, where it moves nothing.
 * A lesson without a title of its own is named by its day and time, and one caption stands under the name
 * (`lessonCardTexts`, 98 §3.5), of a past one how it ended (`lessonOutcome`); the rest is spoken. Menus and questions call it by its
 * full title. A lesson opened from here is left for a moment: the fold, the picked lesson and the place are there when he comes back.
 */
export function LessonsTab({ studentId, studentName, chrome, visit, onLeavingForMoment }: LessonsTabProps) {
  const styles = useStyles();
  const listStyle = useListPageStyle();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const api = useApi();
  const i18n = useI18n();
  const { dict, m, locale, zone } = i18n;
  const t = dict.students.lessons;
  const panelRow = usePanelRow();
  const isDeveloper = useCurrentUser().role === 'DEVELOPER';

  const controller = useStudentLessons(studentId, studentName);
  const { list } = controller;
  useStudentGone(studentId, list.error);
  const listFailure = loadFailureOf(list);
  const handout = useHandout(onLeavingForMoment);
  const { dismissErrors } = controller;
  // Read or not, they are about something pressed before the teacher went elsewhere.
  useOnLeave(() => {
    dismissErrors();
    handout.dismiss();
  });

  // Every lesson starts collapsed; local view state is reset when the screen is opened again.
  const [expandedIds, setExpandedIds] = useState<readonly string[]>([]);
  const [addFor, setAddFor] = useState<string | null>(null);
  // The lesson the teacher has gone to himself: the tablet's second panel shows it; null = the first of the list.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // … and the one he has folded on the narrow page since: the panel of a wide window still shows it, the next narrow one does not open it again.
  const [closedId, setClosedId] = useState<string | null>(null);
  const pick = (id: string) => {
    setPickedId(id);
    setClosedId(null);
  };
  const openId = pickedId === closedId ? null : pickedId;
  // The fold of the past lessons as the teacher left it during this visit.
  const [pastToggle, setPastToggle] = useState<{ visit: number; open: boolean } | null>(null);
  // How many of them are shown, by portions, and which have been on the screen.
  const [pastShown, setPastShown] = useState(FOLDED_LIST_STEP);
  const [seenIds, setSeenIds] = useState<readonly string[]>([]);

  const groups = useStableGroups(controller.lessons ?? NO_LESSONS, lessonKey, lessonGroup, `${studentId}|${visit}`);
  const noCurrent = (groups.get('current')?.length ?? 0) === 0;
  const pastOpen = pastToggle?.visit === visit ? pastToggle.open : theme.tablet && noCurrent;
  // A teacher's list has his own lessons only, and the list of students names the nearest one with anybody.
  const schedule = useTeacherSchedule();
  const nextLessonAt = useStudentNextLesson({ id: studentId, name: studentName });
  const other = useOtherTeacherLesson(nextLessonAt, list.data?.lessons, schedule, controller.now);
  const otherLesson = other.text;
  // The list waits for that line, or it would be put in over «Прошедшие занятия» under the finger.
  const lessons = other.settled ? controller.lessons : undefined;
  // «Сводка» knows of a lesson that is not here: it is with another teacher. Only what is read already.
  const overview = useQuery({
    queryKey: qk('teacherStudents', 'getStudentOverview', studentId),
    queryFn: () => api.teacherStudents.getStudentOverview(studentId),
    enabled: false,
  });
  const othersPast =
    !isDeveloper &&
    aboutLessons(overview.data?.overview.current.lessons ?? [], controller.lessons, { now: controller.now, teacher: true, untitled: '' }).some((lesson) => lesson.withOther);
  const portion = portionWith(lessonsByStart(groups.get('past') ?? [], true).map(lessonKey), pastShown, [pickedId]);
  const rows = lessons ? buildLessonRows(groups, pastOpen, otherLesson === null ? null : other.late ? 'last' : 'inPlace', othersPast, portion) : NO_ROWS;
  // How those under the open fold have ended; of the ones without a result that have been on the screen the attendance is asked. The list of a tablet
  // does not say what of it is in sight: there it is the portion that is shown.
  const silent = new Set(rows.flatMap((row) => (row.kind === 'lesson' && row.folded && !hasResults(lessonMarks(row.lesson.items)) ? [row.lesson.id] : [])));
  const attendanceOf = useLessonAttendance(studentId, (theme.tablet ? [...silent] : seenIds).filter((id) => silent.has(id)));
  const noteSeen = useCallback(({ viewableItems }: { viewableItems: readonly { item: LessonRow; isViewable: boolean }[] }) => {
    const ids = viewableItems.flatMap(({ item, isViewable }) => (isViewable && item.kind === 'lesson' && item.folded ? [item.lesson.id] : []));
    setSeenIds((current) => (ids.every((id) => current.includes(id)) ? current : [...new Set([...current, ...ids])]));
  }, []);
  const outcomeOf = (lesson: TeacherStudentLesson) => lessonOutcome(lessonMarks(lesson.items), attendanceOf(lesson.id).attendance, studentName, i18n);
  const studentsOf = (lesson: TeacherStudentLesson) => schedule?.find((entry) => entry.id === lesson.id)?.taken ?? null;

  // One that is over stands under the fold, which a tablet may have opened by itself.
  const listRef = useRef<FlashListRef<LessonRow>>(null);
  // The list panel of a tablet, and where its rows stand.
  const panelRef = useRef<ScrollViewInstance>(null);
  const rowTops = useRef(new Map<string, number>());
  const rowHeight = theme.sizes.row;
  useLanding({
    openId,
    unfold: (id) => {
      setExpandedIds((current) => (current.includes(id) ? current : [...current, id]));
      if (groups.get('past')?.some((lesson) => lesson.id === id)) setPastToggle({ visit, open: true });
    },
    indexOf: (id) => rows.findIndex((row) => row.kind === 'lesson' && row.lesson.id === id),
    land: (id, index) => {
      void listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0 });
      panelRef.current?.scrollTo({ y: Math.max(0, (rowTops.current.get(id) ?? 0) - rowHeight), animated: false });
    },
  });

  useToTop(chrome.toTop, (animated) => {
    listToTop(listRef.current, animated);
    panelRef.current?.scrollTo({ y: 0, animated });
  });

  const addLesson = lessons?.find((lesson) => lesson.id === addFor) ?? null;
  const waitSeconds = Math.max(controller.waits.result.seconds, controller.waits.items.seconds, controller.waits.plan.seconds);

  const { refreshing, refresh } = usePullRefresh([list]);

  const toggle = (id: string) => {
    const opens = !expandedIds.includes(id);
    setExpandedIds(opens ? [...expandedIds, id] : expandedIds.filter((entry) => entry !== id));
    // The one unfolded last is what a wide window shows.
    if (opens) pick(id);
    else if (id === pickedId) setClosedId(id);
  };

  const textsOf = (row: Extract<LessonRow, { kind: 'lesson' }>) => lessonCardTexts(row.lesson, row.folded, controller.now, locale, dict, m.common.schedule.until, zone, studentsOf(row.lesson), row.folded ? outcomeOf(row.lesson) : null);

  /** What every view of a lesson needs besides the lesson itself. */
  const detailProps = (lesson: TeacherStudentLesson) => ({
    lesson,
    studentName,
    now: controller.now,
    planState: controller.planStateOf(lesson),
    busy: controller.busy[lesson.id],
    savingItemIds: controller.savingItemIds,
    error: controller.errors[lesson.id],
    waitSeconds,
    itemsBlocked: controller.waits.items.waiting,
    resultsBlocked: controller.waits.result.waiting,
    planBlocked: controller.waits.plan.waiting,
    handout,
    onDismissError: () => controller.dismissError(lesson),
    // On him: in a class he had to be looked for once more.
    onOpen: () => {
      onLeavingForMoment();
      navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id, studentId });
    },
    onOpenItem: (item: LessonItem) => {
      onLeavingForMoment();
      navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id, studentId, homeworkNumberId: item.homeworkNumberId });
    },
    onRetry: () => controller.regenerate(lesson),
    onResult: (item: LessonItem, result: LessonItemResult | null) => {
      pick(lesson.id);
      controller.markResult(lesson, item, result);
    },
    // As on the site: the set minus this problem is saved at once (a `409 blockedNumbers` shows in the card).
    onRemove: (item: LessonItem) => controller.removeItem(lesson, item),
    onAdd: () => setAddFor(lesson.id),
    onAssignFromResults: () => navigation.open({ screen: 'planner.draftNew', lessonId: lesson.id, studentId }),
    // Opened from a student's card, the handout holds this student's set only (90-addendum-2 A.2.6).
    onDownloadPdf: () =>
      handout.open({
        lessonId: lesson.id,
        kind: 'LESSON',
        date: lesson.startsAt ?? lesson.createdAt,
        title: lesson.title,
        studentNames: [studentName],
        studentId,
      }),
  });

  // Cached lessons stay on screen when a refresh fails: say so instead of replacing them (not a lost connection).
  const refreshFailure = lessons ? refreshFailureOf(list) : null;
  const intro = refreshFailure ? (
    <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="student-lessons-refresh-error" />
  ) : null;

  const compose = lessons ? (
    <LessonComposeCard
      hint={t.composeHint}
      onPress={() => navigation.open({ screen: 'planner.lessonNew', studentId })}
      testID="student-lessons-compose"
    />
  ) : null;

  const otherLine = otherLesson ? (
    <Text variant="small" color="textMuted" testID="student-lessons-other">
      {otherLesson}
    </Text>
  ) : null;

  // Not a hint either: without it the last past lesson of his own looks like the last one of the student.
  const othersPastLine = (
    <Text variant="small" color="textMuted" testID="student-lessons-others-past">
      {m.teacher.lessons.othersPast}
    </Text>
  );

  // The second line is not a hint: a teacher must not read an empty segment as «this student never had a lesson» (96 R22).
  // «Сводка» knows of no lesson with anybody and of no work: then it is said so, and a new teacher need not look for the lessons of others.
  const known = overview.data?.overview;
  const neverHad = !isDeveloper && otherLesson === null && known !== undefined && known.current.lessons.length === 0 && known.discipline.lastActivityAt === null;
  const placeholder = lessons ? (
    <EmptyState
      title={isDeveloper ? t.empty : neverHad ? m.teacher.lessons.neverHad : m.teacher.lessons.noneYet}
      hint={isDeveloper || neverHad ? undefined : (otherLesson ?? m.teacher.lessons.othersPast)}
      testID="student-lessons-empty"
    />
  ) : listFailure ? (
    <LoadFailure query={list} testID="student-lessons-error" />
  ) : (
    <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="student-lessons-loading" />
  );

  const pastRow = (row: Extract<LessonRow, { kind: 'pastToggle' }>) => (
    <DisclosureRow
      label={format(t.pastLessons, { n: row.count })}
      expanded={row.open}
      onToggle={() => {
        setPastToggle({ visit, open: !row.open });
        // Folded with the lesson he was in: it is closed with it.
        if (row.open && groups.get('past')?.some((lesson) => lesson.id === pickedId)) setClosedId(pickedId);
      }}
      testID="student-lessons-past"
    />
  );

  const moreRow = (row: Extract<LessonRow, { kind: 'pastMore' }>) => <MoreRows onPress={() => setPastShown(row.next)} testID="student-lessons-more" />;

  let content;
  if (!theme.tablet) {
    content = (
      <FlashList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        onViewableItemsChanged={noteSeen}
        viewabilityConfig={LOOKED_AT}
        renderItem={({ item: row }) =>
          row.kind === 'pastToggle' ? (
            <View style={styles.past}>{pastRow(row)}</View>
          ) : row.kind === 'pastMore' ? (
            moreRow(row)
          ) : row.kind === 'other' || row.kind === 'othersPast' ? (
            <View style={styles.other}>{row.kind === 'other' ? otherLine : othersPastLine}</View>
          ) : (
            // Keyed by the lesson: a recycled cell must not carry another card's open menu.
            <View key={row.lesson.id} style={styles.item}>
              <LessonCard {...detailProps(row.lesson)} texts={textsOf(row)} expanded={expandedIds.includes(row.lesson.id)} onToggle={() => toggle(row.lesson.id)} />
            </View>
          )
        }
        // Everything a card shows besides its lesson: expansion, the clock and the request states.
        extraData={[expandedIds, controller.now, controller.busy, controller.savingItemIds, controller.errors, waitSeconds, handout.failure, handout.wait.waiting, schedule, otherLesson, rows.map((row) => (row.kind === 'lesson' ? textsOf(row).caption : '')).join('|')]}
        ListHeaderComponent={
          <View style={styles.header}>
            {intro}
            {compose}
          </View>
        }
        ListEmptyComponent={placeholder}
        contentContainerStyle={listStyle}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.colors.accentSolid}
            colors={[theme.colors.accentSolid]}
            progressBackgroundColor={theme.colors.cardBg}
          />
        }
        testID="student-lessons-list"
      />
    );
  } else {
    const shown = rows.flatMap((row) => (row.kind === 'lesson' ? [row] : []));
    // With nothing ahead and the fold closed by him the panel keeps a past one: it must not be empty.
    const past = lessonsByStart(groups.get('past') ?? [], true);
    const underFold = past.find((lesson) => lesson.id === pickedId) ?? past[0];
    const selectedRow = shown.find((row) => row.lesson.id === pickedId) ?? shown[0] ?? (underFold ? { kind: 'lesson' as const, key: underFold.id, lesson: underFold, folded: true } : null);
    const selected = selectedRow?.lesson ?? null;
    const selectedTexts = selectedRow ? textsOf(selectedRow) : null;
    content = (
      <>
        {intro}
        {lessons && lessons.length === 0 ? (
          <>
            {compose}
            {placeholder}
          </>
        ) : lessons ? (
          <Panels testID="student-lessons-panels">
            <Panel
              weight={2}
              padded={false}
              scrollRef={panelRef}
              header={<View style={styles.panelCompose}>{compose}</View>}
              accessibilityLabel={t.title}
              contentStyle={styles.listPanel}
              testID="student-lessons-list"
            >
              {rows.map((row, index) => {
                if (row.kind !== 'lesson') {
                  return (
                    <View key={row.key} style={row.kind === 'pastToggle' ? styles.panelPast : styles.panelOther}>
                      {row.kind === 'pastToggle' ? pastRow(row) : row.kind === 'pastMore' ? moreRow(row) : row.kind === 'other' ? otherLine : othersPastLine}
                    </View>
                  );
                }
                const { lesson } = row;
                const texts = textsOf(row);
                return (
                  <View key={row.key} onLayout={(event) => rowTops.current.set(lesson.id, event.nativeEvent.layout.y)}>
                    <ListRow
                      title={nameLines(texts.title)}
                      titleLines={3}
                      subtitleNode={<LessonCaption texts={texts} />}
                      accessibilityLabel={`${lesson.title}. ${texts.spoken}`}
                      selected={lesson.id === selected?.id}
                      // A lesson above the fold has no line under it: the fold is not a row of the list.
                      {...panelRow(lesson.id === selected?.id, rows[index + 1]?.kind === 'lesson')}
                      onPress={() => pick(lesson.id)}
                      testID={`student-lesson-toggle-${lesson.id}`}
                    />
                  </View>
                );
              })}
            </Panel>
            <Panel weight={3} testID="student-lessons-detail">
              {selected && selectedTexts ? (
                <View style={styles.detail} testID={`student-lesson-${selected.id}`}>
                  <View style={styles.detailHead}>
                    <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={3}>
                      {nameLines(selectedTexts.title, { fits: PANEL_TITLE_LINE })}
                    </Text>
                    <LessonCaption texts={selectedTexts} spoken={selectedTexts.spoken} />
                  </View>
                  <LessonDetail {...detailProps(selected)} meta={selectedTexts.spoken} />
                </View>
              ) : null}
            </Panel>
          </Panels>
        ) : (
          placeholder
        )}
      </>
    );
  }

  return (
    <CardScreen chrome={chrome} panels={theme.tablet}>
      {content}

      <LessonAddSheet
        visible={addLesson !== null}
        studentId={studentId}
        studentName={studentName}
        existingIds={addLesson?.items.map((item) => item.homeworkNumberId) ?? []}
        mainCount={addLesson?.items.filter((item) => !item.isExtra).length ?? 0}
        extraCount={addLesson?.items.filter((item) => item.isExtra).length ?? 0}
        wait={controller.waits.items}
        onClose={() => setAddFor(null)}
        onAdd={(homeworkNumberIds, toExtra) => (addLesson ? controller.addNumbers(addLesson, homeworkNumberIds, toExtra) : Promise.resolve(null))}
      />
    </CardScreen>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.md, paddingBottom: t.space.block },
  item: { paddingBottom: t.space.block },
  // The fold stands between two lists of cards: the gap above it is the card's, below it is a little tighter.
  past: { paddingHorizontal: t.space.xxs, paddingBottom: t.space.xs },
  // The line belongs to the cards above it.
  other: { paddingHorizontal: t.space.xxs, paddingBottom: t.space.sm },
  panelPast: { paddingHorizontal: t.space.card },
  panelOther: { paddingHorizontal: t.space.card, paddingVertical: t.space.sm },
  // The invitation stays above the rows of the tablet's list panel; the rows bring their own padding.
  // As wide as the selected row under it.
  panelCompose: { padding: t.space.sm, paddingBottom: 0 },
  listPanel: { gap: 0, paddingTop: t.space.sm, paddingBottom: t.space.sm },
  detail: { gap: t.space.lg },
  detailHead: { gap: t.space.xxxs },
}));
