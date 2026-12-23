import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { LessonListItem } from '@/api/types';
import { ActionSheet, MoreButton, type SheetAction } from '@/components/action-sheet';
import { DisclosureRow } from '@/components/disclosure-row';
import { HandoutNotice, useHandout } from '@/components/lessons';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { LESSON_LIST_STEP, nextLessonShow } from '@/domain/lesson-list';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { Hint } from '@/providers';
import { PlannerSegments, ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, Dialog, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen, Text } from '@/ui';

import { LessonDetail } from './lessons/lesson-detail';
import { LessonRow } from './lessons/lesson-row';
import { groupLessons, hasOnlyPast, hasScheduleAdvanced, lessonListQuery, pastPortion, type LessonSectionKey } from './lessons/lessons-list-logic';
import { invalidateAroundLesson } from './shared/invalidate';

/**
 * `planner.lessons` (docs/spec/05-teacher-lessons-plans.md §1.1, 95-sync-lessons §2.1; layout: mockup `T-lessons`): root of
 * the teacher's «занятия» section — the lesson plans as rows grouped into «Без времени» / Today / Upcoming; the past ones
 * stand folded behind «Прошедшие занятия (14)» and are read only when it is opened (owner 23.12.2026). Upcoming and past
 * lessons come in portions of 30. «Составить» is the button of the header. A phone opens the board on a tap; a tablet
 * shows the tapped lesson in the panel next to the list, with «Открыть» and «⋯» (handout, delete).
 */
export function PlannerLessonsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonsList;
  const del = dict.planner.lessonDelete;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [upcomingShown, setUpcomingShown] = useState(LESSON_LIST_STEP);
  // `null` until the teacher presses «Прошедшие занятия»: folded, or open by itself on an otherwise empty tablet. The
  // screen of a tab stays mounted, so coming back from a board finds the section as it was left.
  const [pastChosen, setPastChosen] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState<LessonListItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const handout = useHandout();
  const deleteWait = useRetryWait();

  // Known from the last answer: a tablet with nothing but past lessons opens them by itself (`pastPortion`).
  const [onlyPast, setOnlyPast] = useState(false);
  const pastShown = pastPortion(pastChosen, theme.tablet, onlyPast);
  const show = lessonListQuery({ upcoming: upcomingShown, past: pastShown });
  // Opening the list runs the lazy finalisation of finished lessons on the server, so it is always re-read. Another
  // portion keeps the rows that are on the screen until it arrives.
  const lessons = useQuery({
    queryKey: qk('planner', 'listLessons', show),
    queryFn: () => api.planner.listLessons(show),
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  });
  // A tab root stays mounted: `refetchOnMount` covers the first visit only, so a list that went stale
  // while another tab or a board was open is re-read on the way back (00 §2.3 "refetch on focus").
  useRefetchOnFocus([lessons]);
  const data = lessons.data;
  /** The portion just asked for is on its way; the rows on the screen are the previous answer's. */
  const portionLoading = lessons.isPlaceholderData && lessons.isFetching;

  // "Today" follows the server clock: a wrong device clock must not move lessons between sections.
  const deviceNow = useNowTick(60_000);
  const now = deviceNow + serverClockOffset(data?.serverNow, lessons.dataUpdatedAt);

  const sections = useMemo(() => (data ? groupLessons(data.lessons, now) : []), [data, now]);
  const nothingCurrent = data !== undefined && hasOnlyPast(sections, data.pastTotal);
  if (nothingCurrent !== onlyPast) setOnlyPast(nothingCurrent);

  // A lesson that has started or ended by the clock since the list was read: read it again (the
  // statuses on the wire are computed by the server at response time).
  const refetchLessons = lessons.refetch;
  const lessonsFetching = lessons.isFetching;
  useEffect(() => {
    if (data && !lessonsFetching && hasScheduleAdvanced(data.lessons, now)) void refetchLessons();
    // Only the minute tick drives this check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceNow]);

  const { refreshing, refresh } = usePullRefresh([lessons]);

  const remove = useMutation({
    mutationFn: (lesson: LessonListItem) => api.planner.deleteLesson(lesson.id),
    onSuccess: (_result, lesson) => {
      setDeleting(null);
      queryClient.removeQueries({ queryKey: qk('planner', 'getLessonBoard', lesson.id) });
      // The lesson also disappears from the student card, the group's lessons block and its attendance
      // table and statistics — the same set the board's own delete refreshes.
      invalidateAroundLesson(queryClient);
    },
    onError: (error) => {
      setDeleting(null);
      deleteWait.note(error);
      setDeleteError(errorText(error, del.failed));
      // `404 lessonNotFound`: somebody already removed it — show the list as it is now.
      void lessons.refetch();
    },
  });

  const open = (lesson: LessonListItem) => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id });
  const compose = () => navigation.open({ screen: 'planner.lessonNew' });

  const pastRows = pastShown > 0 ? (sections.find((section) => section.key === 'past')?.lessons ?? []) : [];
  const listed = [...sections.filter((section) => section.key !== 'past'), ...(pastRows.length > 0 ? [{ key: 'past' as const, lessons: pastRows }] : [])];
  // The tablet panel shows the tapped lesson, or the first of the list (today's first when there is one).
  const ordered = listed.flatMap((section) => section.lessons);
  const selected = theme.tablet ? (ordered.find((lesson) => lesson.id === selectedId) ?? ordered[0] ?? null) : null;
  const pressRow = theme.tablet ? (lesson: LessonListItem) => setSelectedId(lesson.id) : open;

  const sectionTitle: Record<Exclude<LessonSectionKey, 'past'>, string> = { untimed: t.untimed, today: t.today, upcoming: t.upcoming };
  // The captions carry no numbers; how many lessons are ahead is spoken (95-sync-lessons §7 item 5).
  const spokenTitle = (key: Exclude<LessonSectionKey, 'past'>) => (key === 'upcoming' && data ? `${t.upcoming}, ${data.upcomingTotal}` : sectionTitle[key]);
  /** `SectionCaption` with the count spoken: one heading, not a heading inside a heading. */
  const caption = (key: Exclude<LessonSectionKey, 'past'>) => (
    <Text
      variant="kicker"
      color="textMuted"
      accessibilityRole="header"
      accessibilityLabel={spokenTitle(key)}
      style={[styles.caption, theme.tablet ? styles.panelCaption : null]}
    >
      {sectionTitle[key]}
    </Text>
  );
  const isEmpty = data !== undefined && data.lessons.length === 0 && data.upcomingTotal === 0 && data.pastTotal === 0;

  const header = (
    <ShellAppBar
      title={screenTitle('planner.lessons', m.shell.tabs)}
      aside={
        <View style={styles.aside}>
          <PlannerSegments active="lessons" />
          <Button
            label={m.planner.lessonsList.compose}
            // The site's full name of the action stays the spoken one.
            accessibilityLabel={dict.planner.lessonComposeCard.title}
            leftIcon="plus"
            onPress={compose}
            testID="lessons-compose"
          />
        </View>
      }
    />
  );

  const stale = refreshFailureOf(lessons);
  const notices = (
    <>
      {/* Cached lessons stay on screen when a refresh fails: say so instead of replacing them. */}
      {stale && data ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="lessons-refresh-error" /> : null}
      {deleteError ? (
        <Notice tone="error" text={deleteError} onDismiss={() => setDeleteError(null)} dismissLabel={m.common.actions.close} testID="lessons-delete-error" />
      ) : null}
      {/* The site's compose card hint: what «Составить» offers (one line, behind the hints preference). */}
      {data && !isEmpty ? (
        <Hint>
          <Text variant="small" color="textMuted" testID="lessons-hint">
            {t.hint}
          </Text>
        </Hint>
      ) : null}
      {/* «Delete» stays locked after a dismissed notice: the reason stays with it. */}
      <RetryWaitLine seconds={deleteWait.seconds} testID="lessons-delete-wait" />
      <HandoutNotice handout={handout} testID="lessons-handout-error" />
    </>
  );

  const sectionRows = (key: LessonSectionKey, list: readonly LessonListItem[]) =>
    list.map((lesson, index) => (
      <LessonRow
        key={lesson.id}
        lesson={lesson}
        today={key === 'today'}
        now={now}
        selected={selected?.id === lesson.id}
        divider={index < list.length - 1}
        onPress={pressRow}
      />
    ));

  /** «Показать ещё» of a section that has more than it shows; the rows stay in place while the portion is on its way. */
  const moreButton = (section: 'upcoming' | 'past') => {
    const next = section === 'upcoming' ? nextLessonShow(upcomingShown, data?.upcomingTotal ?? 0) : nextLessonShow(pastShown, data?.pastTotal ?? 0);
    if (next === null) return null;
    return (
      <Button
        variant="outline"
        label={dict.students.scope.showMore}
        loading={portionLoading}
        onPress={() => (section === 'upcoming' ? setUpcomingShown(next) : setPastChosen(next))}
        style={theme.tablet ? styles.moreInPanel : undefined}
        testID={`lessons-${section}-more`}
      />
    );
  };

  // «Прошедшие занятия (14)» — the total, not what is shown: folded, it is the only thing said about them.
  const pastToggle =
    data && data.pastTotal > 0 ? (
      <DisclosureRow
        label={format(dict.students.lessons.pastLessons, { n: data.pastTotal })}
        expanded={pastShown > 0}
        busy={pastShown > 0 && pastRows.length === 0 && portionLoading}
        onToggle={() => setPastChosen(pastShown > 0 ? 0 : LESSON_LIST_STEP)}
        testID="lessons-past-toggle"
      />
    ) : null;

  const menuActions: SheetAction[] = selected
    ? [
        {
          key: 'handout',
          label: dict.planner.lessonBoard.downloadPdf,
          icon: 'download',
          disabled: handout.wait.waiting,
          onPress: () =>
            handout.open({
              lessonId: selected.id,
              kind: 'LESSON',
              date: selected.startsAt ?? selected.createdAt,
              title: selected.title,
              studentNames: selected.soloStudentName ? [selected.soloStudentName] : [],
            }),
        },
        // Only the primary leader or the developer deletes (owner 09.12.2026); why the others cannot is told on the board.
        ...(selected.canDelete
          ? [
              {
                key: 'delete',
                label: del.label,
                icon: 'trash' as const,
                tone: 'danger' as const,
                disabled: deleteWait.waiting,
                onPress: () => {
                  setDeleteError(null);
                  setDeleting(selected);
                },
              },
            ]
          : []),
      ]
    : [];

  // One line: the way out of an empty list is the header's «Составить».
  const emptyCard = <EmptyState title={m.planner.lessonsList.empty} testID="lessons-empty" />;

  const body = !data ? (
    lessons.isError || isWaitingForNetwork(lessons) ? (
      <LoadFailure query={lessons} testID="lessons-error" />
    ) : (
      <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="lessons-loading" />
    )
  ) : isEmpty ? (
    emptyCard
  ) : theme.tablet ? (
    <Panels testID="lessons-list">
      <Panel weight={3} padded={false} contentStyle={styles.listPanel}>
        {listed.map((section) =>
          section.key === 'past' ? null : (
            <View key={section.key}>
              {caption(section.key)}
              {sectionRows(section.key, section.lessons)}
              {section.key === 'upcoming' ? moreButton('upcoming') : null}
            </View>
          ),
        )}
        {pastToggle ? (
          <View>
            <View style={styles.panelToggle}>{pastToggle}</View>
            {sectionRows('past', pastRows)}
            {pastRows.length > 0 ? moreButton('past') : null}
          </View>
        ) : null}
      </Panel>
      <Panel
        weight={2}
        footer={
          selected ? (
            <View style={styles.actions}>
              <Button label={dict.planner.common.open} rightIcon="forward" onPress={() => open(selected)} style={styles.open} testID="lesson-detail-open" />
              <MoreButton name={selected.title} onPress={() => setMenuOpen(true)} testID="lesson-detail-menu" />
            </View>
          ) : undefined
        }
      >
        {selected ? <LessonDetail lesson={selected} now={now} /> : null}
      </Panel>
    </Panels>
  ) : (
    <View style={styles.sections} testID="lessons-list">
      {listed.map((section) =>
        section.key === 'past' ? null : (
          <View key={section.key} style={styles.section}>
            {caption(section.key)}
            <ListCard>{sectionRows(section.key, section.lessons)}</ListCard>
            {section.key === 'upcoming' ? moreButton('upcoming') : null}
          </View>
        ),
      )}
      {pastToggle ? (
        <View style={styles.section}>
          <View style={styles.toggle}>{pastToggle}</View>
          {pastRows.length > 0 ? (
            <>
              <ListCard testID="lessons-past">{sectionRows('past', pastRows)}</ListCard>
              {moreButton('past')}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen
      testID="planner-lessons-screen"
      header={header}
      bottomInset={false}
      scroll={!theme.tablet}
      maxWidth="full"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {notices}
      {body}

      <ActionSheet
        visible={menuOpen && selected !== null}
        title={selected?.title ?? ''}
        actions={menuActions}
        onClose={() => setMenuOpen(false)}
        testID="lesson-detail-actions"
      />

      <Dialog
        visible={deleting !== null}
        title={del.title}
        description={del.description}
        confirmLabel={dict.topics.widgets.confirm.confirm}
        pendingLabel={dict.topics.widgets.confirm.pending}
        cancelLabel={dict.topics.widgets.confirm.cancel}
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
        }}
        onCancel={() => setDeleting(null)}
        testID="lesson-delete-dialog"
      >
        {deleting ? (
          <Text variant="smallStrong" numberOfLines={2}>
            {deleting.title}
          </Text>
        ) : null}
      </Dialog>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  caption: { paddingHorizontal: t.space.xxs, paddingTop: t.space.xxs },
  // Tablet: the switch and the button stand in the header row; phone: one under the other, full width.
  aside: t.tablet ? { flexDirection: 'row', alignItems: 'center', gap: t.space.sm } : { gap: t.space.xs },
  sections: { gap: t.space.block },
  section: { gap: t.space.xs },
  listPanel: { paddingVertical: t.space.sm, gap: t.space.xs },
  panelCaption: { paddingHorizontal: t.space.card, paddingTop: t.space.sm, paddingBottom: t.space.xxs },
  panelToggle: { paddingHorizontal: t.space.card },
  // As the captions of the sections above it: the caption's own inset.
  toggle: { paddingHorizontal: t.space.xxs },
  moreInPanel: { marginHorizontal: t.space.card, marginTop: t.space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  open: { flex: 1 },
}));
