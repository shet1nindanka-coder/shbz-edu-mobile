// `planner.schedule` — the teacher's and the developer's «Расписание» (site `/teacher/schedule`: the shared
// calendar of open lessons plus the viewer's own lessons with a time; docs/spec/92 R9).
import { useEffect, useRef, useState } from 'react';

import { errorText } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { keepNames, keepTogether, keepWhen } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { plural, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { useRole } from '@/providers';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { StaffCalendar } from './schedule/schedule-calendar';
import { StaffDayPanel, StaffLessonList, StaffNothingAhead } from './schedule/schedule-lessons';
import { ScheduleLeadSheet } from './schedule/schedule-lead-sheet';
import { staffRowAction, type StaffRole } from './schedule/schedule-logic';
import { useStaffSchedule } from './schedule/use-staff-schedule';
import { menuLessonOfSchedule } from './shared/lesson-menu';
import { useLatched } from './shared/use-latched';
import { useLessonListMenu } from './shared/use-lesson-list-menu';

/**
 * `planner.schedule` (site `/teacher/schedule`, redesign of 02.12.2026). From the top: the month with the picked
 * day under it in the same card (as Calendly / Cal.com), then ONE card of the lessons ahead with the day in every row
 * (owner 23.12.2026, 97-sync-staff §2.5): no headings of days, no counts. A lesson is not made here but in «Занятия» (owner
 * 24.12.2026, 99 O4).
 *
 * A row of a lesson the viewer leads — for the developer, of any — opens a sheet with «Открыть доску» and the one lesson menu, the
 * same as in «Занятия» (99 §6.3); a row of somebody else's lesson — its facts and one button, «Вести занятие» or «Вести тоже»
 * (`ScheduleLeadSheet`); with nothing to do any more the row is no button.
 *
 * A tablet puts the month and the day on the left and the list on the right; on a phone a tap on a day scrolls its lessons into view.
 * Where the lessons come from differs by role and is hidden in `useStaffSchedule`. Times are in the device zone. `schedule-changed`
 * invalidates the schedule (shell realtime); refetch on focus and pull-to-refresh are the fallbacks.
 */
export function PlannerScheduleScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const role: StaffRole = useRole() === 'DEVELOPER' ? 'DEVELOPER' : 'TEACHER';
  const t = dict.schedule;

  const calendar = useStaffSchedule(role);
  const { query, now } = calendar;
  useRefetchOnFocus([query]);
  const { refreshing, refresh } = usePullRefresh([query]);
  const reveal = useDayPanelReveal();

  /** The lesson whose menu is open (one the viewer leads), and the one he may take (somebody else's). */
  const [menuId, setMenuId] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const menu = useLessonListMenu({ now, testID: 'schedule' });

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
  const leadLesson = useLatched(ofLead);
  // He leads it already (from another device): there is nothing left to take.
  const led = ofLead !== null && staffRowAction(ofLead, role) === 'own';
  if (led) setLeadId(null);

  // The refusal of a menu action stands above the calendar; on a phone the row that caused it is far below. The page comes up once
  // the question has left: a closing dialog gives the focus back to the row, and the page would stay with it.
  const { failure, asking } = menu;
  const { scrollRef } = reveal;
  const told = useRef<object | null>(null);
  useEffect(() => {
    if (!failure || asking || told.current === failure) return;
    told.current = failure;
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [failure, asking, scrollRef]);

  // On a phone the day's lessons stand under the grid, past the edge: a tap that moves nothing looks like a dead one.
  const showDay = (choose: () => void) => {
    choose();
    if (!theme.tablet) reveal.reveal();
  };
  const openLesson = (lesson: ScheduleLessonDto) => (staffRowAction(lesson, role) === 'own' ? setMenuId(lesson.id) : setLeadId(lesson.id));

  const subject = menuLesson ? menuLessonOfSchedule(menuLesson) : null;
  const menuActions: SheetAction[] = subject
    ? [
        { key: 'openBoard', label: t.card.openBoard, icon: 'presentation', onPress: () => navigation.open({ screen: 'planner.lessonBoard', lessonId: subject.id }) },
        ...menu.actionsOf(subject),
      ]
    : [];

  // Under the dimmed page the row with its day, time and student is out of sight, and «Удалить занятие» is in this sheet.
  const menuAbout = menuLesson
    ? [
        keepWhen(formatLessonWhen(menuLesson.startsAt, now, locale, dict.planner.common.days, zone)),
        menuLesson.studentNames.length === 1
          ? keepNames(menuLesson.studentNames.join(''), menuLesson.studentNames)
          : menuLesson.taken > 0
            ? keepTogether(plural(locale, menuLesson.taken, dict.planner.common.studentForms))
            : dict.planner.lessonsList.nobodyEnrolled,
      ].join(' · ')
    : undefined;

  const header = <ShellAppBar title={screenTitle('planner.schedule', m.shell.tabs)} />;

  const stale = calendar.ready ? calendar.refreshFailure : null;
  const retry = () => void query.refetch();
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
      month={calendar.month}
      todayKey={calendar.todayKey}
      selectedKey={calendar.selectedKey}
      onChangeMonth={calendar.changeMonth}
      onSelectDay={(dayKey) => showDay(() => calendar.selectDay(dayKey))}
      onToday={calendar.viewingToday ? undefined : calendar.goToday}
      dayPanelRef={reveal.dayPanelRef}
      onDayPanelLayout={reveal.onDayPanelLayout}
      dayPanel={
        <StaffDayPanel
          dayKey={calendar.selectedKey}
          lessons={calendar.dayLessons}
          loading={calendar.dayLoading}
          failure={calendar.dayFailure}
          onRetry={retry}
          counted={role === 'DEVELOPER'}
          role={role}
          nearestKey={calendar.nearestKey}
          now={now}
          onJump={(dayKey) => showDay(() => calendar.jumpTo(dayKey))}
          onOpenLesson={openLesson}
        />
      }
    />
  );
  // Every lesson ahead is in the picked day: a phone has said it all, the second panel of a tablet says so in a line (98 R29).
  const nothingElse = theme.tablet ? <StaffNothingAhead text={m.planner.schedule.nothingElse} /> : null;
  const list =
    calendar.upcoming.lessons.length === 0 ? (
      calendar.upcoming.hidden > 0 ? (
        nothingElse
      ) : (
        <StaffNothingAhead text={calendar.everHeld ? t.empty.staffNoneAhead : t.empty.staff} />
      )
    ) : (
      <StaffLessonList
        lessons={calendar.upcoming.lessons}
        role={role}
        onMore={calendar.showMore}
        loadingMore={calendar.loadingMore}
        moreFailure={calendar.moreFailure}
        onRetry={retry}
        onOpenLesson={openLesson}
        now={now}
      />
    );

  const overlays = (
    <>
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
      />
      {menu.questions}
    </>
  );

  if (!calendar.ready) {
    return (
      // As wide as the loaded page: its header must not move when the lessons arrive.
      <Screen testID="planner-schedule-screen" header={header} maxWidth={theme.tablet ? 'full' : undefined}>
        {query.isError || isWaitingForNetwork(query) ? (
          <LoadFailure query={query} testID="schedule-error" />
        ) : (
          <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="schedule-loading" />
        )}
        {overlays}
      </Screen>
    );
  }

  if (theme.tablet) {
    return (
      <Screen testID="planner-schedule-screen" header={header} scroll={false} maxWidth="full">
        {notices}
        <Panels>
          {/* The soft floor of the day runs down to the panel's edge: no strip of the card's own colour under it. */}
          <Panel padded={false} contentStyle={styles.month} refreshing={refreshing} onRefresh={refresh} testID="schedule-month-panel">
            {month(true)}
          </Panel>
          <Panel testID="schedule-list-panel">
            {list}
          </Panel>
        </Panels>
        {overlays}
      </Screen>
    );
  }

  return (
    <Screen testID="planner-schedule-screen" header={header} scrollRef={reveal.scrollRef} refreshing={refreshing} onRefresh={refresh}>
      {notices}
      {month(false)}
      {list}
      {overlays}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  month: { paddingBottom: 0 },
}));
