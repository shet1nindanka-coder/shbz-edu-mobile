// `planner.schedule` — the teacher's and the developer's «Расписание» (site `/teacher/schedule`: the shared
// calendar of open lessons plus the viewer's own lessons with a time; docs/spec/92 R9).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { errorText, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { keepWhen } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { useRole } from '@/providers';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, Dialog, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { StaffCalendar } from './schedule/schedule-calendar';
import { StaffDayPanel, StaffLessonList, StaffNothingAhead } from './schedule/schedule-lessons';
import { staffActions, type StaffAction, type StaffRole } from './schedule/schedule-logic';
import { useStaffSchedule } from './schedule/use-staff-schedule';
import { invalidateAroundLesson } from './shared/invalidate';
import { useLatched } from './shared/use-latched';

type ScheduleNotice = { tone: 'success' | 'error'; text: string };

/**
 * `planner.schedule` (site `/teacher/schedule`, redesign of 02.12.2026). From the top: the month with the picked
 * day under it in the same card (as Calendly / Cal.com), then ONE card of the lessons ahead with the day in every row
 * (owner 23.12.2026, 97-sync-staff §2.5): no headings of days, no counts. «Новое занятие» is the header's button and opens `planner.lessonNew` (the one entry for
 * a new lesson, owner 17.12.2026 — no form of its own here, 93-sync-lessons §1.1). A lesson row
 * opens a sheet with its actions: a teacher takes a free open lesson («Вести занятие»), joins a led one as a
 * co-leader («Вести тоже») or gives his up before the start («Отказаться», which asks first); a leader and the developer open
 * the board and, after the lesson, its PDF. A tablet puts the month and the day on the left and the list on the right;
 * on a phone a tap on a day scrolls its lessons into view. Where the lessons come from differs by role and is hidden in
 * `useStaffSchedule`. Times are in the device zone. `schedule-changed` invalidates the schedule (shell realtime);
 * refetch on focus and pull-to-refresh are the fallbacks.
 */
export function PlannerScheduleScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const role: StaffRole = useRole() === 'DEVELOPER' ? 'DEVELOPER' : 'TEACHER';
  const t = dict.schedule;

  const calendar = useStaffSchedule(role);
  const { query, now } = calendar;
  useRefetchOnFocus([query]);
  const { refreshing, refresh } = usePullRefresh([query]);
  const reveal = useDayPanelReveal();

  const [sheetLessonId, setSheetLessonId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ScheduleNotice | null>(null);
  // The lesson the teacher is about to step down from: kept as it was asked about, a re-read must not rewrite the question.
  const [releasing, setReleasing] = useState<ScheduleLessonDto | null>(null);

  // A lesson that starts or ends by the clock changes its row (and what its sheet offers): nobody pushes
  // an event at that moment, so the schedule re-reads itself then (93-sync-lessons §2.8).
  useScheduleChangeRefresh(calendar.all, calendar.serverNow, query.refetch);
  // The sheet reads the lesson from the latest schedule: after a request it shows the new state.
  const sheetLesson = sheetLessonId ? (calendar.all?.find((lesson) => lesson.id === sheetLessonId) ?? null) : null;

  const lead = useMutation({
    mutationFn: (input: { lessonId: string; take: boolean }) =>
      input.take ? api.planner.takeLessonLead(input.lessonId) : api.planner.releaseLessonLead(input.lessonId),
    onMutate: () => setNotice(null),
    onSuccess: () => invalidateAroundLesson(queryClient),
    // `leadClosed`, `leadersFull`, `releaseClosed`, `lessonNotFound`, `leadFailed`, no network — the state moved
    // under the teacher: the schedule is re-read to show what is really there.
    onError: (error) => {
      setNotice({ tone: 'error', text: errorText(error, t.card.actionFailed) });
      invalidateAroundLesson(queryClient);
    },
    onSettled: () => setReleasing(null),
  });

  // On a phone the day's lessons stand under the grid, past the edge: a tap that moves nothing looks like a dead one.
  const showDay = (choose: () => void) => {
    choose();
    if (!theme.tablet) reveal.reveal();
  };
  const openLesson = (lesson: ScheduleLessonDto) => setSheetLessonId(lesson.id);

  const actionOf = (lesson: ScheduleLessonDto, action: StaffAction): SheetAction => {
    switch (action) {
      case 'lead':
        return { key: action, label: t.card.lead, icon: 'userCheck', disabled: lead.isPending, onPress: () => lead.mutate({ lessonId: lesson.id, take: true }) };
      case 'join':
        return { key: action, label: t.card.join, icon: 'userPlus', disabled: lead.isPending, onPress: () => lead.mutate({ lessonId: lesson.id, take: true }) };
      case 'release':
        return {
          key: action,
          label: t.card.release,
          icon: 'logout',
          disabled: lead.isPending,
          onPress: () => setReleasing(lesson),
        };
      case 'openBoard':
        return { key: action, label: t.card.openBoard, icon: 'presentation', onPress: () => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id }) };
      case 'boardPdf':
        return { key: action, label: dict.whiteboard.pdf, icon: 'fileDown', onPress: () => navigation.open({ screen: 'board.pdf', lessonId: lesson.id }) };
    }
  };
  const sheetActions = sheetLesson ? staffActions(sheetLesson, role).map((action) => actionOf(sheetLesson, action)) : [];

  // The question keeps its words while the dialog slides away.
  const asked = useLatched(releasing);
  const releaseText = asked
    ? [
        format(t.card.releaseConfirmText, {
          title: asked.nameNearTime,
          when: keepWhen(formatLessonWhen(asked.startsAt, now, locale, dict.planner.common.days, zone)),
        }),
        asked.taken > 0 ? format(t.card.releaseConfirmSignups, { n: asked.taken }) : null,
        asked.otherTeacherNames.length === 0 ? t.card.releaseConfirmAlone : null,
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const header = (
    <ShellAppBar
      title={screenTitle('planner.schedule', m.shell.tabs)}
      aside={
        <Button
          label={dict.planner.lessonNew.title}
          leftIcon="plus"
          accessibilityHint={t.sections.createHint}
          onPress={() => navigation.open({ screen: 'planner.lessonNew' })}
          testID="schedule-create"
        />
      }
    />
  );

  const stale = calendar.ready ? calendar.refreshFailure : null;
  const retry = () => void query.refetch();
  const notices = (
    <>
      {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="schedule-refresh-error" /> : null}
      {notice ? (
        <Notice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} dismissLabel={m.common.actions.close} testID="schedule-notice" />
      ) : null}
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
          visible={sheetLesson !== null && sheetActions.length > 0}
          title={sheetLesson?.title ?? m.planner.schedule.actions}
          actions={sheetActions}
          onClose={() => setSheetLessonId(null)}
          testID="schedule-lesson-actions"
        />
        <Dialog
          visible={releasing !== null}
          title={t.card.releaseConfirmTitle}
          description={releaseText}
          confirmLabel={t.card.release}
          cancelLabel={dict.topics.widgets.confirm.cancel}
          pending={lead.isPending}
          // Stepping down destroys nothing: the lesson and its students stay (98 R28).
          tone="neutral"
          onConfirm={() => {
            if (releasing) lead.mutate({ lessonId: releasing.id, take: false });
          }}
          onCancel={() => setReleasing(null)}
          testID="schedule-release-dialog"
        />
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
