import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { LessonListItem } from '@/api/types';
import { ActionSheet } from '@/components/action-sheet';
import { useChosenRow } from '@/components/chosen-row';
import { DisclosureRow } from '@/components/disclosure-row';
import { LessonRow, useMissingNumbers } from '@/components/lesson-row';
import { useListPage } from '@/components/list-portions';
import { LoadFailure, isWaitingForNetwork, refreshFailureOf } from '@/components/load-failure';
import { useLostPicks } from '@/components/lost-picks';
import { useSelectingPoll } from '@/components/selecting-poll';
import { useStableGroups } from '@/components/stable-list';
import { LESSON_LIST_STEP, nextLessonShow } from '@/domain/lesson-list';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useVisit } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { SectionTitleSwitch, ShellAppBar } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen, TextButton } from '@/ui';

import { LessonDetail } from './lessons/lesson-detail';
import { LessonPreview } from './lessons/lesson-preview';
import { groupLessons, hasScheduleAdvanced, isCountedAsPast, lessonListQuery, nextOnlyPast, openedLesson, pastPortion, todayPlace, type OnlyPast } from './lessons/lessons-list-logic';
import { menuLessonOfListItem } from './shared/lesson-menu';
import { PartFailure } from './shared/part-failure';
import { useLatched } from './shared/use-latched';
import { useLessonAbout } from './shared/use-lesson-about';
import { useLessonListMenu } from './shared/use-lesson-list-menu';

const NO_LESSONS: readonly LessonListItem[] = [];
const idOf = (lesson: LessonListItem) => lesson.id;

/** One question to the server, whatever portions it is asked with: `useListPage` keeps the last answer to it. */
const LIST = 'lessons';

/**
 * `planner.lessons` (docs/spec/05-teacher-lessons-plans.md §1.1, 95-sync-lessons §2.1; layout: mockup `T-lessons`): root of
 * the teacher's «занятия» section — the lesson plans as rows of one list, untimed first, then today from the lesson that is
 * on now; one that ends while the page is in front keeps its row (owner 09.12.2026). What is over has one place, folded behind
 * «Прошедшие занятия (14)»: the lessons of today on top of it, they are in the answer already, and under them the earlier ones, read only when
 * it is opened (owner 23.12.2026). Only the lesson whose whiteboard is still open, for an hour after its end, stays at the end of today: there
 * is work left in it (102 · 4.5). Upcoming and past lessons come in portions
 * of 30; a portion that did not come says so in its own place and takes nothing off the screen. Beside «Показать ещё» of the past ones
 * «Найти по дате» leads to the day of the last row in «Расписание».
 * «Составить» is the button of the header. A phone opens the board on a tap; a tablet shows the tapped lesson in the
 * panel next to the list — its class or the numbers of its student (`LessonPreview`) —, with «Перейти к занятию» — «Назначить время» for one
 * without it — and «⋯», the one lesson menu (99 §6.3); a press on the row that is shown already opens it. The menu, its questions and
 * «Перенести» are siblings of `Screen`: a tablet that is turned or split draws another page, and an open question stays.
 */
export function PlannerLessonsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m, zone } = useI18n();
  const t = dict.planner.lessonsList;
  const viewer = useCurrentUser();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The rows keep their places, and the panel its lesson, until the teacher leaves the page, or the app.
  const visit = useVisit();
  /** The lesson the panel of a tablet has opened on by itself. */
  const [opened, setOpened] = useState<{ visit: number; id: string } | null>(null);
  const [upcomingShown, setUpcomingShown] = useState(LESSON_LIST_STEP);
  // `null` until the teacher presses «Прошедшие занятия»: folded, or open by itself on an otherwise empty tablet. The
  // screen of a tab stays mounted, so coming back from a board finds the section as it was left.
  const [pastChosen, setPastChosen] = useState<number | null>(null);
  // The section that was opened or grown last: the portion on its way (or lost) is spoken of there.
  const [grown, setGrown] = useState<'upcoming' | 'past'>('past');
  /** The lesson whose «⋯» is open: its own state, for the panel goes over to the next lesson when this one leaves the list. */
  const [menuId, setMenuId] = useState<string | null>(null);

  // "Today" follows the server clock: a wrong device clock must not move lessons between sections. The correction belongs
  // to the answer it came with: a read on its way has no arrival time yet.
  const [clock, setClock] = useState<{ serverNow: string | undefined; at: number }>({ serverNow: undefined, at: 0 });
  const deviceNow = useNowTick(60_000);
  const now = correctedNow(clock.serverNow, clock.at, deviceNow);

  // Known from the last answer: with nothing but past lessons their section opens by itself (`pastPortion`). Of this day: in the morning a
  // phone begins with what is ahead, and the page of last evening is folded again.
  const todayKey = zonedDayKey(now, zone);
  const [openedPast, setOpenedPast] = useState<{ day: string; only: OnlyPast }>({ day: todayKey, only: null });
  const onlyPast = openedPast.day === todayKey ? openedPast.only : null;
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
  // An error drops the placeholder rows of TanStack, so the list keeps the last answer itself: a portion that did not come
  // must not take today's lessons — and the way to fold the section back — off the screen.
  const portion = useListPage(lessons, LIST);
  const data = portion.page;
  const selecting = (data?.lessons ?? []).filter((lesson) => lesson.pendingCount > 0);
  const lost = useLostPicks(selecting);
  useSelectingPoll(
    selecting.filter((lesson) => lesson.pendingCount > lost.countOf(lesson.id)).map((lesson) => lesson.id),
    lessons.refetch,
  );
  /** The answer of this very request; the rows of a portion on its way, or lost, are the previous answer's. */
  const answered = lessons.data !== undefined && !lessons.isPlaceholderData;

  if (answered && lessons.data.serverNow !== clock.serverNow) setClock({ serverNow: lessons.data.serverNow, at: lessons.dataUpdatedAt });

  const sections = data ? groupLessons(data.lessons, now) : [];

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

  const menu = useLessonListMenu({ now, testID: 'lessons', listed: (lessonId) => data && (data.lessons.find((lesson) => lesson.id === lessonId) ?? null) });

  const open = (lesson: LessonListItem, studentId?: string) => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id, studentId });
  const compose = () => navigation.open({ screen: 'planner.lessonNew' });

  // A lesson he has just moved takes its new place: the rows stay under the eye, not against the hand.
  const today = useStableGroups(sections.find((section) => section.key === 'today')?.lessons ?? NO_LESSONS, idOf, (lesson) => todayPlace(lesson, now), `${visit} ${menu.moves}`);
  // Of the past ones the server counts and sends by portions those of the days before its answer; those of its own day came with the answer.
  const earlier = sections.find((section) => section.key === 'past')?.lessons ?? NO_LESSONS;
  const isEarlier = (lesson: LessonListItem) => data !== undefined && isCountedAsPast(lesson, data.serverNow, zone);
  const pastOfToday = [...(today.get('past') ?? []), ...earlier.filter((lesson) => !isEarlier(lesson))];
  const pastPortionRows = pastShown > 0 ? earlier.filter(isEarlier) : [];
  const pastRows = pastShown > 0 ? [...pastOfToday, ...pastPortionRows] : [];
  const pastCount = (data?.pastTotal ?? 0) + pastOfToday.length;
  // Somebody has signed up for tomorrow and has no numbers: the row said «4 ученика». A developer leads none of them, nothing is asked for him.
  const missing = useMissingNumbers(viewer.role === 'DEVELOPER' ? NO_LESSONS : (data?.lessons ?? NO_LESSONS), now);
  // One list without captions: the untimed first, then from what is on now — the row says when (98 O1). Its name is spoken.
  const current = sections.flatMap((section) => (section.key === 'past' ? [] : section.key === 'today' ? [...(today.get('ahead') ?? []), ...(today.get('recent') ?? [])] : section.lessons));
  const heldToday = today.get('past')?.length ?? 0;
  const nowOnlyPast = nextOnlyPast(onlyPast, data && answered && pastShown === 0 ? { current: current.length, today: heldToday, earlier: pastCount - heldToday } : null);
  if (nowOnlyPast !== onlyPast) setOpenedPast({ day: todayKey, only: nowOnlyPast });
  // The tablet panel shows the tapped lesson, or the one it opens on by itself.
  const ordered = [...current, ...pastRows];
  const byItself = ordered.find((lesson) => lesson.id === opened?.id && opened.visit === visit) ?? openedLesson(ordered, now);
  if (theme.tablet && byItself && (byItself.id !== opened?.id || opened.visit !== visit)) setOpened({ visit, id: byItself.id });
  const picked = ordered.find((lesson) => lesson.id === selectedId) ?? null;
  const selected = theme.tablet ? (picked ?? byItself) : null;
  const listRef = useRef<ScrollViewInstance>(null);
  const chosen = useChosenRow(picked?.id ?? null, listRef, listRef);
  /** The row whose panel stands beside the list, or stood there before the window became narrow. */
  const filledId = theme.tablet ? (selected?.id ?? null) : chosen.markedId;
  const pressRow = (lesson: LessonListItem) => {
    // Remembered in a narrow window too: the panel of the next one shows the lesson he was in.
    chosen.unmark();
    setSelectedId(lesson.id);
    if (!theme.tablet || lesson.id === selected?.id) open(lesson);
  };

  const isEmpty = data !== undefined && data.lessons.length === 0 && data.upcomingTotal === 0 && data.pastTotal === 0;

  const header = (
    <ShellAppBar
      titleNode={<SectionTitleSwitch active="planner.lessons" />}
      aside={
        <Button
          label={m.planner.lessonsList.compose}
          // The site's full name of the action stays the spoken one.
          accessibilityLabel={dict.planner.lessonComposeCard.title}
          // Nothing explains a list from above (98 §3.2): what the button offers is said with the button.
          accessibilityHint={t.hint}
          leftIcon="plus"
          onPress={compose}
          testID="lessons-compose"
        />
      }
    />
  );

  const stale = portion.growFailure ? null : refreshFailureOf(lessons);
  const notices = (
    <>
      {/* Cached lessons stay on screen when a refresh fails: say so instead of replacing them. */}
      {stale && data ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="lessons-refresh-error" /> : null}
      {menu.notices}
    </>
  );

  const rowsOf = (list: readonly LessonListItem[], past = false) =>
    list.map((lesson, index) => (
      <View key={lesson.id} ref={chosen.rowId === lesson.id ? chosen.rowRef : undefined} collapsable={false}>
        <LessonRow
          lesson={lesson}
          now={now}
          past={past}
          lost={lost.countOf(lesson.id)}
          missing={missing.countOf(lesson.id)}
          selected={filledId === lesson.id}
          divider={index < list.length - 1}
          onPress={pressRow}
        />
      </View>
    ));

  const growing = (section: 'upcoming' | 'past') => grown === section && portion.growing;
  const growFailure = (section: 'upcoming' | 'past') => (grown === section ? portion.growFailure : null);
  /**
   * The end of a section that has more than it shows: «Показать ещё», its spinner while the portion is on its way — the
   * last portion too — or why it did not come. The rows above stay in place.
   */
  const moreOf = (section: 'upcoming' | 'past') => {
    const failure = growFailure(section);
    const inPanel = theme.tablet ? styles.moreInPanel : undefined;
    if (failure) return <PartFailure error={failure.error} onRetry={() => void lessons.refetch()} style={inPanel} testID={`lessons-${section}-error`} />;
    const next = section === 'upcoming' ? nextLessonShow(upcomingShown, data?.upcomingTotal ?? 0) : nextLessonShow(pastShown, data?.pastTotal ?? 0);
    const more =
      next === null && !growing(section) ? null : (
        <Button
          variant="outline"
          label={dict.students.scope.showMore}
          loading={growing(section)}
          onPress={() => {
            if (next === null) return;
            setGrown(section);
            if (section === 'upcoming') setUpcomingShown(next);
            else setPastChosen(next);
          }}
          style={section === 'past' ? styles.moreButton : inPanel}
          testID={`lessons-${section}-more`}
        />
      );
    if (section === 'upcoming') return more;
    // The list goes back by thirty: a lesson of June is the two hundredth. The calendar has it by its day.
    const lastDay = (data?.pastTotal ?? 0) > pastPortionRows.length ? pastPortionRows.at(-1)?.startsAt : null;
    if (more === null && !lastDay) return null;
    return (
      <View style={[styles.moreRow, inPanel]}>
        {more}
        {lastDay ? (
          <TextButton
            label={m.planner.lessonsList.byDate}
            onPress={() => navigation.open({ screen: 'planner.schedule', day: zonedDayKey(lastDay, zone) })}
            testID="lessons-past-by-date"
          />
        ) : null}
      </View>
    );
  };
  /** Under the rows of the fold, of today's too. While it has none the spinner of the first portion is the toggle's own; without earlier ones nothing is waited for. */
  const pastEnd = pastShown > 0 && ((pastRows.length > 0 && pastCount > pastOfToday.length) || growFailure('past')) ? moreOf('past') : null;

  // «Прошедшие занятия (14)» — the total, not what is shown: folded, it is the only thing said about them.
  const pastToggle =
    data && pastCount > 0 ? (
      <DisclosureRow
        label={format(dict.students.lessons.pastLessons, { n: pastCount })}
        expanded={pastShown > 0}
        busy={pastShown > 0 && pastRows.length === 0 && growing('past')}
        onToggle={() => {
          // Folded, there is no place of its own left: what may still be on its way are the upcoming ones.
          setGrown(pastShown > 0 ? 'upcoming' : 'past');
          setPastChosen(pastShown > 0 ? 0 : LESSON_LIST_STEP);
        }}
        testID="lessons-past-toggle"
      />
    ) : null;

  // The menu keeps its lesson while it slides away; one that has left the list closes it.
  const ofMenu = menuId === null ? null : (ordered.find((lesson) => lesson.id === menuId) ?? null);
  const menuLesson = useLatched(ofMenu);
  if (menuId !== null && ofMenu === null) setMenuId(null);

  // The list names the only student; of several the panel has read who they are.
  const aboutOf = useLessonAbout(now);
  const menuClass = useQuery({ queryKey: qk('planner', 'getLessonBoard', menuLesson?.id ?? ''), queryFn: () => api.planner.getLessonBoard(menuLesson?.id ?? ''), enabled: false }).data;
  const menuNames = menuLesson?.soloStudentName ? [menuLesson.soloStudentName] : (menuClass?.participants.map((participant) => participant.studentName) ?? []);

  // One line: the way out of an empty list is the header's «Составить». A developer has the lessons of the whole school here.
  const emptyCard = <EmptyState title={viewer.role === 'DEVELOPER' ? m.planner.lessonsList.emptySchool : m.planner.lessonsList.empty} testID="lessons-empty" />;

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
      <Panel weight={3} padded={false} contentStyle={styles.listPanel} scrollRef={listRef}>
        {current.length > 0 ? <View accessibilityLabel={t.current}>{rowsOf(current)}</View> : null}
        {current.length > 0 ? moreOf('upcoming') : null}
        {pastToggle ? (
          <View>
            <View style={styles.panelToggle}>{pastToggle}</View>
            {rowsOf(pastRows, true)}
            {pastEnd}
          </View>
        ) : null}
      </Panel>
      <Panel
        weight={2}
        padded={false}
        edges
        header={selected ? <LessonDetail lesson={selected} missing={missing.countOf(selected.id)} now={now} onOpen={() => open(selected)} onMenu={() => setMenuId(selected.id)} /> : undefined}
      >
        {selected ? (
          // Another lesson begins at its top, and with nothing of the last one.
          <LessonPreview key={selected.id} lesson={selected} lost={lost.countOf(selected.id)} now={now} onOpen={(studentId) => open(selected, studentId)} />
        ) : null}
      </Panel>
    </Panels>
  ) : (
    <View style={styles.sections} testID="lessons-list">
      {current.length > 0 ? (
        <View style={styles.section}>
          <ListCard accessibilityLabel={t.current}>{rowsOf(current)}</ListCard>
          {moreOf('upcoming')}
        </View>
      ) : null}
      {pastToggle ? (
        <View style={styles.section}>
          <View style={styles.toggle}>{pastToggle}</View>
          {pastRows.length > 0 ? <ListCard testID="lessons-past">{rowsOf(pastRows, true)}</ListCard> : null}
          {pastEnd}
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Screen
        testID="planner-lessons-screen"
        header={header}
        bottomInset={false}
        scroll={!theme.tablet}
        maxWidth="full"
        scrollRef={listRef}
        onRefresh={refresh}
        refreshing={refreshing}
      >
        {notices}
        {body}
      </Screen>

      <ActionSheet
        visible={ofMenu !== null}
        // Without its day and time: they stand right under it.
        title={menuLesson?.nameNearTime ?? ''}
        subtitle={menuLesson ? aboutOf({ startsAt: menuLesson.startsAt, count: menuLesson.participantsCount, names: menuNames, isOpen: menuLesson.isOpen }) : undefined}
        actions={menuLesson ? menu.actionsOf(menuLessonOfListItem(menuLesson, viewer.id)) : []}
        onClose={() => setMenuId(null)}
        testID="lesson-detail-actions"
      />
      {menu.questions}
      {menu.floating}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  sections: { gap: t.space.block },
  section: { gap: t.space.xs },
  listPanel: { paddingVertical: t.space.sm, gap: t.space.xs },
  panelToggle: { paddingHorizontal: t.space.card },
  toggle: { paddingHorizontal: t.space.xxs },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  moreButton: { flex: 1 },
  moreInPanel: { marginHorizontal: t.space.card, marginTop: t.space.sm },
}));
