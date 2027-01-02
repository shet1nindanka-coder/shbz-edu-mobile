// `planner.schedule` — the teacher's and the developer's «Расписание» (site `/teacher/schedule`: the shared
// calendar of open lessons plus the viewer's own lessons with a time; docs/spec/92 R9).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { UndoToast } from '@/components/undo-toast';
import { keepDots, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useTabAgain, type ScreenParams } from '@/navigation';
import { useRole } from '@/providers';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { StaffCalendar } from './schedule/schedule-calendar';
import { StaffDayPanel, StaffLessonList, StaffMonthFailure, StaffNothingAhead } from './schedule/schedule-lessons';
import { ScheduleLeadSheet } from './schedule/schedule-lead-sheet';
import { staffRowAction, type StaffRole } from './schedule/schedule-logic';
import { useDayScroll } from './schedule/use-day-scroll';
import { useOwnNumbers } from './schedule/use-own-numbers';
import { useStaffSchedule } from './schedule/use-staff-schedule';
import { menuLessonOfSchedule } from './shared/lesson-menu';
import { TOLD_NAMED } from './shared/told';
import { useLatched } from './shared/use-latched';
import { useLessonAbout } from './shared/use-lesson-about';
import { useLessonListMenu } from './shared/use-lesson-list-menu';

/** «Теперь вы ведёте: …» with the way to the lesson stands so long. */
const TAKEN_MS = 8_000;

/** Route params of `planner.schedule`: the day a link asks for (`ScreenParams`). */
export type PlannerScheduleScreenProps = NonNullable<ScreenParams['planner.schedule']>;

/**
 * `planner.schedule` (site `/teacher/schedule`, redesign of 02.12.2026). From the top: the month with the picked
 * day under it in the same card (as Calendly / Cal.com), then ONE card of the lessons ahead, whole whatever day is picked, the day at
 * the first row of it (owner 23.12.2026, 97-sync-staff §2.5; 102 · 1.9, 6.1): no headings of days, no counts. A lesson is made here in one place
 * alone, under a day that has none and is not over (102 · 4.3, which narrows 99 O4).
 *
 * A row of a lesson the viewer leads — for the developer, of any — opens a sheet with «Перейти к занятию» and the one lesson menu, the
 * same as in «Занятия» (99 §6.3); a row of somebody else's lesson — its facts and one button, «Вести занятие» or «Вести тоже»
 * (`ScheduleLeadSheet`); with nothing to do any more the row is no button.
 *
 * It opens on today, or on the day a link names; the picked day stays while the teacher is elsewhere, and «Сегодня» — or a second press on
 * «расписание» in the dock — brings today back. The day hangs under the grid while it is among the drawn days, the pale ones of the neighbour
 * months too; a tap never turns the month (102 · 4.9). A tablet puts the month and the
 * day on the left and the list on the right. A tap on a day scrolls its lessons into view, in the page of a phone and in the left panel of
 * a tablet: on its side, that one has room for the month and two lessons and a half. ‹ and › of the day keep it where it is.
 * Where the lessons come from differs by role and is hidden in `useStaffSchedule`. Times are in the device zone. `schedule-changed`
 * invalidates the schedule (shell realtime); refetch on focus and pull-to-refresh are the fallbacks.
 */
export function PlannerScheduleScreen({ day: linkedDay }: PlannerScheduleScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const role: StaffRole = useRole() === 'DEVELOPER' ? 'DEVELOPER' : 'TEACHER';
  const t = dict.schedule;

  const calendar = useStaffSchedule(role);
  const { query, now } = calendar;
  useRefetchOnFocus([query]);
  const { refreshing, refresh } = usePullRefresh([query, calendar.older]);
  const numbersOf = useOwnNumbers(role, calendar.all, now);
  const reveal = useDayPanelReveal({ inPanel: theme.tablet });
  const scroll = useDayScroll(reveal);

  // A link is followed once, when the lessons have come and the page is in front; then its param goes, so that the same day can be asked
  // for again.
  const focused = useScreenFocused();
  const [followed, setFollowed] = useState<string | null>(null);
  if (linkedDay === undefined && followed !== null) setFollowed(null);
  if (linkedDay !== undefined && linkedDay !== followed && focused && calendar.ready) {
    setFollowed(linkedDay);
    calendar.jumpTo(linkedDay);
  }
  const showLinked = useRef(scroll.showDay);
  useEffect(() => {
    // The panel of a tablet has just been drawn from its top: there is no way up.
    showLinked.current = theme.tablet ? reveal.reveal : scroll.showDay;
  });
  useEffect(() => {
    if (followed === null || !focused) return;
    showLinked.current();
    navigation.setParams({ day: undefined });
  }, [followed, focused, navigation]);
  // The page itself comes to its top (`Screen`).
  useTabAgain(calendar.goToday);

  /** The lesson whose menu is open (one the viewer leads), and the one he may take (somebody else's). */
  const [menuId, setMenuId] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const menu = useLessonListMenu({ now, testID: 'schedule', listed: (lessonId) => calendar.all && (calendar.all.find((lesson) => lesson.id === lessonId && lesson.manage !== null) ?? null) });

  // A lesson that starts or ends by the clock changes its row (and what its sheet offers): nobody pushes
  // an event at that moment, so the schedule re-reads itself then (93-sync-lessons §2.8).
  useScheduleChangeRefresh(calendar.all, calendar.serverNow, query.refetch);
  // The sheets read their lesson from the latest schedule; the last one stays while they slide away.
  const lessonBy = (id: string | null) => (id ? (calendar.all?.find((lesson) => lesson.id === id) ?? null) : null);
  const ofMenu = lessonBy(menuId);
  const menuLesson = useLatched(ofMenu?.manage ? ofMenu : null);
  // Deleted, or led by others now: a menu with nothing in it closes, and does not come back by itself.
  if (menuId !== null && !ofMenu?.manage) setMenuId(null);
  const ofLead = lessonBy(leadId);
  // He leads it already (it has just been taken, here or from another device): there is nothing left to take, and the sheet slides away
  // as it was, with its button.
  const led = ofLead !== null && staffRowAction(ofLead, role) === 'own';
  const leadLesson = useLatched(led ? null : ofLead);
  if (led) setLeadId(null);
  /** «Вести занятие» has been answered: the row looks like any other once every lesson of the day is his own. */
  const [taken, setTaken] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    if (taken === null) return;
    const timer = setTimeout(() => setTaken(null), TAKEN_MS);
    return () => clearTimeout(timer);
  }, [taken]);

  // The day's lessons stand under the grid, past the edge: a tap that moves nothing looks like a dead one.
  const showDay = (choose: () => void) => {
    choose();
    reveal.reveal();
  };
  const openLesson = (lesson: ScheduleLessonDto) => {
    // He goes on: the next answer, «Занятие перенесено: …», must not wait behind this one.
    setTaken(null);
    if (staffRowAction(lesson, role) === 'own') setMenuId(lesson.id);
    else setLeadId(lesson.id);
  };

  // The schedule knows only how many have signed up for an open lesson. Its own page names them, and it is the most likely next step: it is
  // read while the menu is open, and then opens at once.
  const naming = menuLesson !== null && menuLesson.isOpen && menuLesson.taken > 0 && menuLesson.taken <= TOLD_NAMED;
  const board = useQuery({
    queryKey: qk('planner', 'getLessonBoard', menuLesson?.id ?? ''),
    queryFn: () => api.planner.getLessonBoard(menuLesson?.id ?? ''),
    enabled: naming && menuId !== null,
  });
  const signedUp = naming ? (board.data?.participants.map((participant) => participant.studentName) ?? null) : null;
  // Read before somebody else came or left: only the number is right.
  const names = signedUp !== null && signedUp.length === menuLesson?.taken ? signedUp : null;

  const subject = menuLesson ? menuLessonOfSchedule(menuLesson, names) : null;
  const menuActions: SheetAction[] = subject
    ? [
        // Its page; the whiteboard is another thing (102 · 1.11).
        { key: 'openBoard', label: t.card.goToLesson, icon: 'presentation', onPress: () => navigation.open({ screen: 'planner.lessonBoard', lessonId: subject.id }) },
        ...menu.actionsOf(subject),
      ]
    : [];

  const whenOf = (lesson: ScheduleLessonDto) => keepTogether(formatLessonWhen(lesson.startsAt, now, locale, dict.planner.common.days, zone));
  const aboutOf = useLessonAbout(now);
  const menuAbout = menuLesson
    ? aboutOf({ startsAt: menuLesson.startsAt, count: menuLesson.taken, names: names ?? menuLesson.studentNames, isOpen: menuLesson.isOpen })
    : undefined;

  const header = <ShellAppBar title={screenTitle('planner.schedule', m.shell.tabs)} />;

  const stale = calendar.ready ? calendar.refreshFailure : null;
  const notices = (
    <>
      {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="schedule-refresh-error" /> : null}
      {menu.notices}
    </>
  );

  const month = (bare: boolean) => (
    <StaffCalendar
      bare={bare}
      marks={calendar.marks}
      legend={calendar.legend}
      month={calendar.month}
      todayKey={calendar.todayKey}
      selectedKey={calendar.selectedKey}
      onChangeMonth={calendar.changeMonth}
      onSelectDay={(dayKey) => showDay(() => calendar.selectDay(dayKey))}
      onToday={calendar.viewingToday ? undefined : () => showDay(calendar.goToday)}
      dayPanelRef={reveal.dayPanelRef}
      onDayPanelLayout={reveal.onDayPanelLayout}
      dayPanel={
        calendar.dayDrawn ? (
          <StaffDayPanel
            dayKey={calendar.selectedKey}
            lessons={calendar.dayLessons}
            older={calendar.olderDay}
            loading={calendar.dayLoading}
            failure={calendar.dayFailure}
            onRetry={calendar.retry}
            role={role}
            clashes={calendar.clashes}
            numbersOf={numbersOf}
            ownTime={calendar.ownTime}
            nearestKey={calendar.nearestKey}
            now={now}
            onJump={(dayKey) => showDay(() => calendar.jumpTo(dayKey))}
            onCompose={(dayKey) => navigation.open({ screen: 'planner.lessonNew', day: dayKey })}
            onStep={(delta) => {
              // The month may turn to one with more weeks: the arrow stays under the finger.
              reveal.hold();
              calendar.stepDay(delta);
            }}
            onOpenLesson={openLesson}
            onOpenOlder={(lesson) => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id })}
            onUnfold={theme.tablet ? reveal.reveal : scroll.showRest}
          />
        ) : calendar.dayFailure ? (
          <StaffMonthFailure failure={calendar.dayFailure} onRetry={calendar.retry} />
        ) : bare ? (
          // The soft floor of the panel stays under the grid, empty until a day of this grid is picked.
          <View testID="staff-schedule-no-day" />
        ) : undefined
      }
    />
  );
  const list =
    calendar.upcoming.length === 0 ? (
      <StaffNothingAhead text={calendar.everHeld ? t.empty.staffNoneAhead : t.empty.staff} />
    ) : (
      <StaffLessonList
        lessons={calendar.upcoming}
        role={role}
        clashes={calendar.clashes}
        numbersOf={numbersOf}
        onMore={calendar.showMore}
        loadingMore={calendar.loadingMore}
        moreFailure={calendar.moreFailure}
        onRetry={calendar.retry}
        onOpenLesson={openLesson}
        now={now}
      />
    );

  // A sibling of the page, over the dock: the row it speaks of may be anywhere, and nothing on the page moves. One card at a time.
  const answer = taken ? (
    <UndoToast
      text={taken.text}
      undoLabel={dict.planner.common.open}
      onUndo={() => {
        setTaken(null);
        navigation.open({ screen: 'planner.lessonBoard', lessonId: taken.id });
      }}
      testID="schedule-lead-taken"
    />
  ) : (
    menu.floating
  );

  const page = !calendar.ready ? (
    // As wide as the loaded page: its header must not move when the lessons arrive.
    <Screen testID="planner-schedule-screen" header={header} maxWidth={theme.tablet ? 'full' : undefined}>
      {query.isError || isWaitingForNetwork(query) ? (
        <LoadFailure query={query} testID="schedule-error" />
      ) : (
        <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="schedule-loading" />
      )}
    </Screen>
  ) : theme.tablet ? (
    <Screen testID="planner-schedule-screen" header={header} scroll={false} maxWidth="full">
      {notices}
      <Panels>
        {/* The soft floor of the day runs down to the panel's edge: no strip of the card's own colour under it. */}
        <Panel padded={false} contentStyle={styles.month} floor="soft" scrollRef={reveal.scrollRef} refreshing={refreshing} onRefresh={refresh} testID="schedule-month-panel">
          {month(true)}
        </Panel>
        <Panel testID="schedule-list-panel">{list}</Panel>
      </Panels>
    </Screen>
  ) : (
    <Screen testID="planner-schedule-screen" header={header} scrollRef={reveal.scrollRef} refreshing={refreshing} onRefresh={refresh}>
      {notices}
      {month(false)}
      {list}
    </Screen>
  );

  return (
    <>
      {page}

      {/* Beside the page and not in it: turned or split, a tablet draws another page, and a question open over it was mounted anew. */}
      <ActionSheet
        visible={menuId !== null && Boolean(ofMenu?.manage)}
        title={menuLesson?.nameNearTime ?? ''}
        subtitle={menuAbout}
        actions={menuActions}
        onClose={() => setMenuId(null)}
        testID="schedule-lesson-actions"
      />
      <ScheduleLeadSheet
        visible={leadId !== null && !led}
        lesson={leadLesson}
        gone={leadId !== null && ofLead === null}
        now={now}
        wait={menu.leadWait}
        onClose={() => setLeadId(null)}
        onTaken={(lesson) => setTaken({ id: lesson.id, text: keepDots(format(m.planner.schedule.leadTaken, { title: lesson.nameNearTime, when: whenOf(lesson) })) })}
      />
      {menu.questions}
      {calendar.ready ? answer : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  month: { paddingBottom: 0 },
}));
