// `planner.schedule` — the teacher's and the developer's «Расписание» (site `/teacher/schedule`: the shared
// calendar of open lessons plus the viewer's own lessons with a time; docs/spec/92 R9).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { useRole } from '@/providers';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { StaffCalendar } from './schedule/schedule-calendar';
import { StaffDayPanel, StaffLessonList } from './schedule/schedule-lessons';
import {
  lessonsByDay,
  monthOf,
  monthOfDayKey,
  nearestLessonDay,
  shiftMonth,
  staffActions,
  upcomingLessons,
  type ScheduleMonth,
  type StaffAction,
  type StaffRole,
} from './schedule/schedule-logic';
import { invalidateAroundLesson } from './shared/invalidate';

/** «Сегодня», the lesson statuses and the day captions follow the clock. */
const TICK_MS = 60_000;

type ScheduleNotice = { tone: 'success' | 'error'; text: string };

/**
 * `planner.schedule` (site `/teacher/schedule`, redesign of 02.12.2026). From the top: the month with the picked
 * day under it in the same card (as Calendly / Cal.com), then «Ближайшие занятия · N» grouped by day (as
 * ClassPass / Mindbody). «Новое занятие» is the header's button and opens `planner.lessonNew` (the one entry for
 * a new lesson, owner 17.12.2026 — no form of its own here, 93-sync-lessons §1.1). A lesson row
 * opens a sheet with its actions: a teacher takes a free open lesson («Вести занятие»), joins a led one as a
 * co-leader («Вести тоже») or gives his up before the start («Отказаться»); a leader and the developer open
 * the board. A tablet puts the month and the day on the left and the list on the right. Times are in the
 * device zone. `schedule-changed` invalidates the schedule (shell realtime); refetch on focus and
 * pull-to-refresh are the fallbacks.
 */
export function PlannerScheduleScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m, zone } = useI18n();
  const role: StaffRole = useRole() === 'DEVELOPER' ? 'DEVELOPER' : 'TEACHER';
  const t = dict.schedule;

  const schedule = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
  });
  useRefetchOnFocus([schedule]);
  const { refreshing, refresh } = usePullRefresh([schedule]);
  const data = schedule.data;

  // The first frame counts from the server's time, then the device clock ticks on.
  const deviceNow = useNowTick(TICK_MS);
  const now = correctedNow(data?.serverNow, schedule.dataUpdatedAt, deviceNow);
  const todayKey = zonedDayKey(now, zone);
  const todayMonth = monthOf(now, zone);

  // Until the user turns a page or picks a day the calendar follows today.
  const [chosenMonth, setChosenMonth] = useState<ScheduleMonth | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const month = chosenMonth ?? todayMonth;
  const selectedKey = pickedKey ?? todayKey;

  const [sheetLessonId, setSheetLessonId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ScheduleNotice | null>(null);

  const lessons = useMemo(() => data?.lessons ?? [], [data]);
  const byDay = useMemo(() => lessonsByDay(lessons, zone), [lessons, zone]);
  const upcoming = useMemo(() => upcomingLessons(lessons, selectedKey, zone), [lessons, selectedKey, zone]);
  // A lesson that starts or ends by the clock changes its row (and what its sheet offers): nobody pushes
  // an event at that moment, so the schedule re-reads itself then (93-sync-lessons §2.8).
  useScheduleChangeRefresh(data?.lessons, data?.serverNow, schedule.refetch);
  // The sheet reads the lesson from the latest schedule: after a request it shows the new state.
  const sheetLesson = sheetLessonId ? (lessons.find((lesson) => lesson.id === sheetLessonId) ?? null) : null;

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
  });

  const selectDay = (dayKey: string) => {
    setPickedKey(dayKey);
    setChosenMonth(monthOfDayKey(dayKey));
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
          tone: 'danger',
          disabled: lead.isPending,
          onPress: () => lead.mutate({ lessonId: lesson.id, take: false }),
        };
      case 'openBoard':
        return { key: action, label: t.card.openBoard, icon: 'presentation', onPress: () => navigation.open({ screen: 'planner.lessonBoard', lessonId: lesson.id }) };
    }
  };
  const sheetActions = sheetLesson ? staffActions(sheetLesson, role).map((action) => actionOf(sheetLesson, action)) : [];

  const viewingToday = selectedKey === todayKey && month.year === todayMonth.year && month.monthIndex === todayMonth.monthIndex;
  const header = (
    <ShellAppBar
      title={screenTitle('planner.schedule', m.shell.tabs)}
      aside={
        <Button
          label={t.sections.create}
          leftIcon="plus"
          accessibilityHint={t.sections.createHint}
          onPress={() => navigation.open({ screen: 'planner.lessonNew' })}
          testID="schedule-create"
        />
      }
    />
  );

  const notices = (
    <>
      {schedule.isError && data ? <Notice tone="error" text={errorText(schedule.error, m.common.errors.generic)} testID="schedule-refresh-error" /> : null}
      {notice ? (
        <Notice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} dismissLabel={m.common.actions.close} testID="schedule-notice" />
      ) : null}
    </>
  );

  const calendar = (bare: boolean) => (
    <StaffCalendar
      bare={bare}
      byDay={byDay}
      role={role}
      month={month}
      todayKey={todayKey}
      selectedKey={selectedKey}
      onChangeMonth={(delta) => setChosenMonth(shiftMonth(month, delta))}
      onSelectDay={setPickedKey}
      onToday={
        viewingToday
          ? undefined
          : () => {
              setPickedKey(null);
              setChosenMonth(null);
            }
      }
      dayPanel={
        <StaffDayPanel
          dayKey={selectedKey}
          lessons={byDay.get(selectedKey) ?? []}
          role={role}
          nearestKey={nearestLessonDay(byDay, todayKey)}
          now={now}
          onJump={selectDay}
          onOpenLesson={openLesson}
        />
      }
    />
  );
  const list = <StaffLessonList lessons={upcoming.lessons} hidden={upcoming.hidden} role={role} onOpenLesson={openLesson} now={now} />;

  const overlays = (
    <>
      <ActionSheet
        visible={sheetLesson !== null && sheetActions.length > 0}
        title={sheetLesson?.title ?? m.planner.schedule.actions}
        actions={sheetActions}
        onClose={() => setSheetLessonId(null)}
        testID="schedule-lesson-actions"
      />
    </>
  );

  if (!data) {
    return (
      <Screen testID="planner-schedule-screen" header={header}>
        {schedule.isError || isWaitingForNetwork(schedule) ? (
          <LoadFailure query={schedule} testID="schedule-error" />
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
          <Panel padded={false} refreshing={refreshing} onRefresh={refresh} testID="schedule-month-panel">
            {calendar(true)}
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
    <Screen testID="planner-schedule-screen" header={header} refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.stack}>
        {notices}
        {calendar(false)}
        {list}
      </View>
      {overlays}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.lg },
}));
