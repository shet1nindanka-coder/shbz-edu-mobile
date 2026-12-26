import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { qk, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, type ScreenParams } from '@/navigation';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { ListCard, ListRow, Panel, Panels, Screen, useRowInset } from '@/ui';

import { CalendarSkeleton } from './study/calendar-skeleton';
import { toDeadlineItems, type DeadlineItem } from './study/deadline-model';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { ScheduleCalendar } from './study/schedule-calendar';
import { ScheduleDayPanel } from './study/schedule-day-panel';
import { ScheduleLessonSheet } from './study/schedule-lesson-sheet';
import { ScheduleLessonList } from './study/schedule-lessons';
import {
  bucketByDay,
  monthOf,
  monthOfDayKey,
  nearestEventDay,
  opensFirst,
  shiftScheduleMonth,
  splitStudentSchedule,
  studentScheduleLayout,
  type ScheduleMonth,
} from './study/schedule-model';
import { ScheduleNextUp, hasNextUp } from './study/schedule-next-up';
import { useScheduleAction } from './study/use-schedule-action';
import { useScrollTo } from './work/use-scroll-to';

/** The clock of the next-up card (site `TICK_MS`): the «Перейти к занятию» button appears without a refetch. */
const TICK_MS = 20_000;

/** Route params of `student.deadlines`: the day a link asks for and the lesson of that day (`ScreenParams`). */
export type StudentDeadlinesScreenProps = NonNullable<ScreenParams['student.deadlines']>;

/**
 * `student.deadlines` — «Расписание» (site `/student/deadlines`, redesign of 02.12.2026; 91-sync-student
 * §3.7, 97-sync-student-shell §2.6). From the top: the next lesson with a countdown and the nearest deadline; the month with
 * the picked day under it in the same card (lessons and homework deadlines of that day); then ONE card of the lessons ahead,
 * the day in every row — «Мои занятия» and «Можно записаться» are titled parts of it, when both are there. Nothing stands above
 * a card. A lesson row opens a sheet with its action (sign up, cancel, ask to join, withdraw the request, go to the lesson).
 * Days and times are in the device zone. A link may name a day (`?day=`, a lesson the bell tells of) or a lesson (`?lesson=`, the
 * card of «Обзор»): the day is picked and the lesson's sheet opens; followed once, an unknown lesson is ignored.
 *
 * With no lessons of one's own ahead the open ones stand above the month, whole (owner, 09.12.2026; a tablet has them in the
 * right panel anyway) — and stay there for the visit: signing up for one must not turn the page over under the finger. That nothing is ahead is said once: by the card on top or, without one, by one line under the month.
 *
 * There is deliberately no «Календарь | Занятия» switch: the design allows one segment row per screen and
 * the site shows everything on one page. A tablet puts the month and the day on the left and the rest on
 * the right, both panels down to the dock. On a phone the day lies under the grid, past the edge, so a tap on a day
 * scrolls its panel into view (95-sync-student §2.6 item 5).
 *
 * Reads `getSchedule` + `getHomeworkDeadlines`; `schedule-changed` and the deadline events invalidate them
 * (shell realtime), a refetch on focus and pull-to-refresh are the fallbacks.
 */
export function StudentDeadlinesScreen({ day: linkedDay, lesson: linkedLessonId }: StudentDeadlinesScreenProps = {}) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m, locale, zone } = useI18n();
  const navigation = useAppNavigation();

  const schedule = useQuery({
    queryKey: qk('studentStudy', 'getSchedule'),
    queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }),
  });
  const deadlines = useQuery({
    queryKey: qk('studentStudy', 'getHomeworkDeadlines'),
    queryFn: () => api.studentStudy.getHomeworkDeadlines(),
  });
  const { refreshing, refresh } = usePullRefresh([schedule, deadlines]);
  useRefetchOnFocus([schedule, deadlines]);
  // At a lesson's start «Записаться» turns into «Попроситься», at its end «Идёт» into «Прошло» (R-RT1).
  useScheduleChangeRefresh(schedule.data?.lessons, schedule.data?.serverNow, schedule.refetch);
  const action = useScheduleAction();

  // The first frame counts from the server's time (site: `serverNow`), then the device clock ticks on.
  const deviceNow = useNowTick(TICK_MS);
  const now = schedule.data
    ? correctedNow(schedule.data.serverNow, schedule.dataUpdatedAt, deviceNow)
    : correctedNow(deadlines.data?.serverNow, deadlines.dataUpdatedAt, deviceNow);
  const todayKey = zonedDayKey(now, zone);
  const todayMonth = monthOf(now, zone);

  // Until the user turns a page or picks a day the calendar follows today.
  const [chosenMonth, setChosenMonth] = useState<ScheduleMonth | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const month = chosenMonth ?? todayMonth;
  const selectedKey = pickedKey ?? todayKey;

  const [sheetLessonId, setSheetLessonId] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);

  const lessons = useMemo(() => schedule.data?.lessons ?? [], [schedule.data]);
  const items = useMemo(() => (deadlines.data ? toDeadlineItems(deadlines.data.items, locale) : []), [deadlines.data, locale]);
  const sections = useMemo(() => splitStudentSchedule(lessons), [lessons]);
  const loaded = Boolean(schedule.data && deadlines.data);

  // Where the list stands is decided when the schedule comes and kept until the screen is left; with it the card on top, which
  // the first sign-up would bring and push the list down by a screen.
  const focused = useScreenFocused();
  const [visit, setVisit] = useState<{ openFirst: boolean; nextUp: boolean } | null>(null);
  const comesUp = hasNextUp(sections.own, items, now);
  if (focused && loaded && visit === null) setVisit({ openFirst: opensFirst(sections), nextUp: comesUp });
  if (!focused && visit !== null) setVisit(null);
  const openFirst = visit?.openFirst ?? opensFirst(sections);
  const nextUpShown = comesUp && !(visit?.openFirst && !visit.nextUp && !theme.tablet);
  const layout = useMemo(
    () => studentScheduleLayout(sections, selectedKey, zone, { nextUpShown, openFirst, texts: dict.schedule.sections }),
    [sections, selectedKey, zone, nextUpShown, openFirst, dict],
  );
  const lessonsByDay = useMemo(() => bucketByDay(lessons, (lesson) => lesson.startsAt, zone), [lessons, zone]);
  const deadlinesByDay = useMemo(() => bucketByDay(items, (item) => item.deadlineAt, zone), [items, zone]);

  // The sheet reads the lesson from the latest schedule: after a request it shows the new state.
  const sheetLesson = sheetLessonId ? (lessons.find((lesson) => lesson.id === sheetLessonId) ?? null) : null;

  const { scrollRef, dayPanelRef, onDayPanelLayout, reveal } = useDayPanelReveal();
  const pickDay = (dayKey: string) => {
    setPickedKey(dayKey);
    // A tablet panel scrolls by itself and shows the day next to the lists.
    if (!theme.tablet) reveal();
  };
  // «Ближайшее — …» may lead to another month.
  const jumpToDay = (dayKey: string) => {
    setChosenMonth(monthOfDayKey(dayKey));
    pickDay(dayKey);
  };
  const openLesson = (lesson: ScheduleLessonDto) => {
    setSheetLessonId(lesson.id);
    setSheetVisible(true);
  };
  // The link is followed once, when the schedule has come and the page is in front; then its params go, so the same lesson can be
  // asked for again.
  const link = linkedDay || linkedLessonId ? `${linkedDay ?? ''} ${linkedLessonId ?? ''}` : null;
  const [followed, setFollowed] = useState<string | null>(null);
  if (link === null && followed !== null) setFollowed(null);
  if (link !== null && link !== followed && focused && loaded) {
    setFollowed(link);
    const linked = linkedLessonId ? lessons.find((lesson) => lesson.id === linkedLessonId) : undefined;
    const dayKey = linked ? zonedDayKey(linked.startsAt, zone) : linkedDay;
    if (dayKey) {
      setPickedKey(dayKey);
      setChosenMonth(monthOfDayKey(dayKey));
    }
    if (linked) openLesson(linked);
  }
  useEffect(() => {
    if (followed === null || !focused) return;
    if (!theme.tablet) reveal();
    navigation.setParams({ day: undefined, lesson: undefined });
  }, [followed, focused, navigation, reveal, theme.tablet]);

  const scrollTo = useScrollTo(scrollRef, { underStatusBar: true });
  const openHomework = (item: DeadlineItem) => navigation.open({ screen: 'student.homework', assignmentId: item.assignmentId });
  const enterLesson = () => {
    setSheetVisible(false);
    navigation.open({ screen: 'student.lesson' });
  };
  const openBoardPdf = (lessonId: string) => {
    setSheetVisible(false);
    navigation.open({ screen: 'board.pdf', lessonId });
  };

  const title = screenTitle('student.deadlines', m.shell.tabs);
  const failed = isLoadFailed(schedule) ? schedule : isLoadFailed(deadlines) ? deadlines : null;
  const refreshFailure = staleDataFailure([schedule, deadlines]);
  const refreshNotice = refreshFailure ? <RefreshError error={refreshFailure.error} testID="deadlines-refresh-error" /> : null;
  const viewingToday = selectedKey === todayKey && month.year === todayMonth.year && month.monthIndex === todayMonth.monthIndex;

  const nextUp = (
    <ScheduleNextUp
      lessons={sections.own}
      deadlines={items}
      canSignUp={sections.open.length > 0}
      now={now}
      onEnterLesson={enterLesson}
      onOpenLesson={openLesson}
      onOpenHomework={openHomework}
    />
  );
  const calendar = (bare: boolean) => (
    <ScheduleCalendar
      bare={bare}
      lessonsByDay={lessonsByDay}
      deadlinesByDay={deadlinesByDay}
      month={month}
      todayKey={todayKey}
      selectedKey={selectedKey}
      onChangeMonth={(delta) => setChosenMonth(shiftScheduleMonth(month, delta))}
      onSelectDay={pickDay}
      dayPanelRef={dayPanelRef}
      onDayPanelLayout={onDayPanelLayout}
      onToday={
        viewingToday
          ? undefined
          : () => {
              setPickedKey(null);
              setChosenMonth(null);
            }
      }
      dayPanel={
        <ScheduleDayPanel
          dayKey={selectedKey}
          lessons={lessonsByDay.get(selectedKey) ?? []}
          deadlines={deadlinesByDay.get(selectedKey) ?? []}
          nearestKey={nearestEventDay(lessonsByDay, deadlinesByDay, todayKey)}
          now={now}
          onJump={jumpToDay}
          onOpenLesson={openLesson}
          onOpenHomework={openHomework}
        />
      }
    />
  );
  const list = layout.list ? (
    <ScheduleLessonList
      rows={layout.list}
      parts={layout.parts}
      onOpenLesson={openLesson}
      dayPlace={theme.tablet ? 'beside' : 'above'}
      onShowDay={theme.tablet ? undefined : () => scrollTo(dayPanelRef.current)}
      now={now}
      testID="schedule-list"
    />
  ) : layout.empty ? (
    <NothingAhead text={dict.schedule.empty.student} />
  ) : null;
  const sheet = (
    <ScheduleLessonSheet
      lesson={sheetLesson}
      lessons={lessons}
      visible={sheetVisible}
      now={now}
      action={action}
      onClose={() => setSheetVisible(false)}
      onClosed={() => setSheetLessonId(null)}
      onEnterLesson={enterLesson}
      onOpenBoardPdf={openBoardPdf}
      onReopen={(lessonId) => {
        setSheetLessonId(lessonId);
        setSheetVisible(true);
      }}
    />
  );

  if (theme.tablet && loaded) {
    return (
      <Screen testID="student-deadlines-screen" header={<ShellAppBar title={title} />} scroll={false} maxWidth="full">
        {refreshNotice}
        <Panels>
          {/* Two equal panels, as on the staff's «Расписание»: on an upright iPad each is as wide as a phone, and the title
              of an open lesson keeps its topic. No strip of the card's colour under the soft floor of the day. */}
          <Panel padded={false} contentStyle={styles.month} refreshing={refreshing} onRefresh={refresh} testID="schedule-month-panel">
            {calendar(true)}
          </Panel>
          <Panel contentStyle={styles.lists} testID="schedule-lists-panel">
            {nextUp}
            {list}
          </Panel>
        </Panels>
        {sheet}
      </Screen>
    );
  }

  return (
    <Screen
      testID="student-deadlines-screen"
      header={<ShellAppBar title={title} />}
      // A tablet gets here while loading and after a failure: the header stands as over the panels.
      maxWidth={theme.tablet ? 'full' : undefined}
      // The skeleton of a tablet is the two panels down to the dock.
      scroll={!theme.tablet || failed !== null}
      scrollRef={scrollRef}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {loaded ? (
        <>
          {refreshNotice}
          {nextUpShown ? nextUp : null}
          {layout.openFirst ? list : null}
          {calendar(false)}
          {layout.openFirst ? null : list}
        </>
      ) : failed ? (
        <LoadFailure query={failed} testID="deadlines-error" />
      ) : (
        <CalendarSkeleton />
      )}
      {sheet}
    </Screen>
  );
}

/** Nothing ahead and no card on top that says it: one line, never a hint (96 R22). */
function NothingAhead({ text }: { text: string }) {
  const inset = useRowInset();
  return (
    <ListCard testID="schedule-list">
      <ListRow title={text} titleLines={4} inset={inset} testID="schedule-list-empty" />
    </ListCard>
  );
}

const useStyles = makeStyles((t) => ({
  month: { paddingBottom: 0 },
  // The cards on top and the flat list under them stand as far apart as the cards themselves.
  lists: { gap: t.space.block },
}));
