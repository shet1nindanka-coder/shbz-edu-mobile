import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { RefreshControl, View } from 'react-native';

import { errorText } from '@/api';
import type { LessonItemResult, TeacherStudentLesson } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { useHandout } from '@/components/lessons';
import { useListPageStyle } from '@/components/list-page';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { useStableGroups } from '@/components/stable-list';
import { formatInZone } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, ListRow, LoadingState, Notice, Panel, Panels, Text } from '@/ui';

import { shortWhen } from '../students/short-when';
import { usePanelRow } from '../students/use-panel-row';
import { CardScreen, type CardChrome } from './card-screen';
import { LessonAddSheet } from './lesson-add-sheet';
import { LessonCard } from './lesson-card';
import { LessonComposeCard } from './lesson-compose-card';
import { LessonDetail } from './lesson-detail';
import { buildLessonRows, lessonGroup, type LessonItem, type LessonRow } from './lessons-logic';
import { useStudentGone } from './use-student-gone';
import { useStudentLessons } from './use-student-lessons';

export type LessonsTabProps = {
  studentId: string;
  studentName: string;
  chrome: CardChrome;
  /** The visit of the card (`useCardVisit`): a new one folds the past lessons again and forgets the places. */
  visit: number;
  /** Call right before the segment opens the file viewer: a return from it continues the visit. */
  onOpenViewer: () => void;
};

const NO_LESSONS: readonly TeacherStudentLesson[] = [];
const NO_ROWS: readonly LessonRow[] = [];
const lessonKey = (lesson: TeacherStudentLesson) => lesson.id;

/**
 * `teacher.student.lessons` (docs/spec/04-teacher-students.md S6): the student's lessons, newest first,
 * under the "compose a lesson" invitation — results per problem, set editing, "Retry" of the AI selection,
 * and the ways out to the lesson board, the handout and a homework from the results. What is over is hidden under
 * «Прошедшие занятия (N)» (owner 23.12.2026), closed on every visit; a lesson that ends meanwhile stays where it is.
 * A phone lists the lessons as cards that unfold; a tablet lists them on the left and shows the selected one on the
 * right, and with nothing ahead it opens the past ones by itself: its second panel must not be empty.
 * An empty segment says why, hints on or off: a teacher sees only the lessons he leads.
 * A lesson is its title and when it is («24 ноя, 16:00», «Идёт» while it runs); the duration
 * and the status are spoken, not shown (docs/design/glass-over-paper.md §1a).
 */
export function LessonsTab({ studentId, studentName, chrome, visit, onOpenViewer }: LessonsTabProps) {
  const styles = useStyles();
  const listStyle = useListPageStyle();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.lessons;
  const panelRow = usePanelRow();
  const isDeveloper = useCurrentUser().role === 'DEVELOPER';

  const controller = useStudentLessons(studentId);
  const { list, lessons } = controller;
  useStudentGone(studentId, list.error);
  const listFailure = loadFailureOf(list);
  const handout = useHandout(onOpenViewer);

  // Every lesson starts collapsed; local view state is reset when the screen is opened again.
  const [expandedIds, setExpandedIds] = useState<readonly string[]>([]);
  const [addFor, setAddFor] = useState<string | null>(null);
  // The lesson the tablet's second panel shows; null = the first of the list.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // The fold of the past lessons as the teacher left it during this visit.
  const [pastToggle, setPastToggle] = useState<{ visit: number; open: boolean } | null>(null);

  const groups = useStableGroups(lessons ?? NO_LESSONS, lessonKey, lessonGroup, `${studentId}|${visit}`);
  const noCurrent = (groups.get('current')?.length ?? 0) === 0;
  const pastOpen = pastToggle?.visit === visit ? pastToggle.open : theme.tablet && noCurrent;
  const rows = lessons ? buildLessonRows(groups, pastOpen) : NO_ROWS;

  const addLesson = lessons?.find((lesson) => lesson.id === addFor) ?? null;
  const waitSeconds = Math.max(controller.waits.result.seconds, controller.waits.items.seconds, controller.waits.plan.seconds);

  const { refreshing, refresh } = usePullRefresh([list]);

  const toggle = (id: string) => setExpandedIds((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));

  // A lesson with no time says so instead of a date (93 §2.13.2, the site's `planner.common.noTimeShort`).
  const noTime = dict.planner.common.noTimeShort;

  /** The one caption of a lesson: when it is — or that it is running now, or that it has no time yet. */
  const whenOf = (lesson: TeacherStudentLesson) =>
    lesson.status === 'ACTIVE' ? t.status.ACTIVE : lesson.startsAt ? shortWhen(lesson.startsAt, controller.now, locale, zone) : noTime;

  /** For screen readers: when (device zone), the duration and the status. */
  const metaOf = (lesson: TeacherStudentLesson) =>
    [lesson.startsAt ? formatInZone(lesson.startsAt, 'dateTime', locale, zone) : noTime, format(t.minutes, { n: lesson.durationMinutes }), lesson.status === 'PLANNED' ? null : t.status[lesson.status]]
      .filter(Boolean)
      .join(' · ');

  /** What every view of a lesson needs besides the lesson itself. */
  const detailProps = (lesson: TeacherStudentLesson) => ({
    lesson,
    when: whenOf(lesson),
    meta: metaOf(lesson),
    planState: controller.planStateOf(lesson),
    busy: controller.busy[lesson.id],
    savingItemIds: controller.savingItemIds,
    error: controller.errors[lesson.id],
    waitSeconds,
    itemsBlocked: controller.waits.items.waiting,
    resultsBlocked: controller.waits.result.waiting,
    planBlocked: controller.waits.plan.waiting,
    handout,
    onDismissError: () => controller.dismissError(lesson.id),
    onOpen: () => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id }),
    onRetry: () => controller.regenerate(lesson),
    onResult: (item: LessonItem, result: LessonItemResult | null) => controller.markResult(lesson, item, result),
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

  // Not a hint: a teacher must not read an empty segment as «this student never had a lesson» (96 R22).
  const placeholder = lessons ? (
    <EmptyState variant="plain" title={isDeveloper ? t.empty : t.emptyOwn} testID="student-lessons-empty" />
  ) : listFailure ? (
    <LoadFailure query={list} testID="student-lessons-error" />
  ) : (
    <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="student-lessons-loading" />
  );

  const pastRow = (row: Extract<LessonRow, { kind: 'pastToggle' }>) => (
    <DisclosureRow
      label={format(t.pastLessons, { n: row.count })}
      expanded={row.open}
      onToggle={() => setPastToggle({ visit, open: !row.open })}
      testID="student-lessons-past"
    />
  );

  let content;
  if (!theme.tablet) {
    content = (
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        renderItem={({ item: row }) =>
          row.kind === 'pastToggle' ? (
            <View style={styles.past}>{pastRow(row)}</View>
          ) : (
            // Keyed by the lesson: a recycled cell must not carry another card's open menu.
            <View key={row.lesson.id} style={styles.item}>
              <LessonCard {...detailProps(row.lesson)} expanded={expandedIds.includes(row.lesson.id)} onToggle={() => toggle(row.lesson.id)} />
            </View>
          )
        }
        // Everything a card shows besides its lesson: expansion, the clock and the request states.
        extraData={[expandedIds, controller.now, controller.busy, controller.savingItemIds, controller.errors, waitSeconds, handout.failure, handout.wait.waiting]}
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
    const shown = rows.flatMap((row) => (row.kind === 'lesson' ? [row.lesson] : []));
    const selected = shown.find((lesson) => lesson.id === pickedId) ?? shown[0] ?? null;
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
            <Panel weight={2} padded={false} header={<View style={styles.panelCompose}>{compose}</View>} contentStyle={styles.listPanel} testID="student-lessons-list">
              {rows.map((row, index) => {
                if (row.kind === 'pastToggle') {
                  return (
                    <View key={row.key} style={styles.panelPast}>
                      {pastRow(row)}
                    </View>
                  );
                }
                const { lesson } = row;
                return (
                  <ListRow
                    key={row.key}
                    title={lesson.title}
                    titleLines={3}
                    subtitle={whenOf(lesson)}
                    accessibilityLabel={`${lesson.title}. ${metaOf(lesson)}`}
                    selected={lesson.id === selected?.id}
                    // A lesson above the fold has no line under it: the fold is not a row of the list.
                    {...panelRow(lesson.id === selected?.id, rows[index + 1]?.kind === 'lesson')}
                    onPress={() => setPickedId(lesson.id)}
                    testID={`student-lesson-toggle-${lesson.id}`}
                  />
                );
              })}
            </Panel>
            <Panel weight={3} testID="student-lessons-detail">
              {selected ? (
                <View style={styles.detail} testID={`student-lesson-${selected.id}`}>
                  <View style={styles.detailHead}>
                    <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2}>
                      {selected.title}
                    </Text>
                    <Text variant="small" color="textMuted" tabular accessibilityLabel={metaOf(selected)}>
                      {whenOf(selected)}
                    </Text>
                  </View>
                  <LessonDetail {...detailProps(selected)} />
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
        existingIds={addLesson?.items.map((item) => item.homeworkNumberId) ?? []}
        mainCount={addLesson?.items.filter((item) => !item.isExtra).length ?? 0}
        extraCount={addLesson?.items.filter((item) => item.isExtra).length ?? 0}
        onClose={() => setAddFor(null)}
        onAdd={(homeworkNumberIds, toExtra) => {
          if (addLesson) controller.addNumbers(addLesson, homeworkNumberIds, toExtra);
        }}
      />
    </CardScreen>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.md, paddingBottom: t.space.block },
  item: { paddingBottom: t.space.block },
  // The fold stands between two lists of cards: the gap above it is the card's, below it is a little tighter.
  past: { paddingHorizontal: t.space.xxs, paddingBottom: t.space.xs },
  panelPast: { paddingHorizontal: t.space.card },
  // The invitation stays above the rows of the tablet's list panel; the rows bring their own padding.
  // As wide as the selected row under it.
  panelCompose: { padding: t.space.sm, paddingBottom: 0 },
  listPanel: { gap: 0, paddingTop: t.space.sm, paddingBottom: t.space.sm },
  detail: { gap: t.space.lg },
  detailHead: { gap: t.space.xxxs },
}));
