import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { qk, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { jumpDay } from '@/domain/schedule-days';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useTabAgain, type ScreenParams } from '@/navigation';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { ListCard, ListRow, Panel, Panels, Screen, useDockInset, useEventAnnouncement, useRowInset } from '@/ui';

import { CalendarSkeleton } from './study/calendar-skeleton';
import { toDeadlineItems, type DeadlineItem } from './study/deadline-model';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { ScheduleCalendar } from './study/schedule-calendar';
import { ScheduleDayPanel, useDaySpoken } from './study/schedule-day-panel';
import { ScheduleLessonList, SchedulePastLessons } from './study/schedule-lessons';
import {
  asOfNow,
  bucketByDay,
  monthOf,
  monthOfDayKey,
  opensFirst,
  shiftScheduleMonth,
  splitStudentSchedule,
  studentScheduleLayout,
  type ScheduleMonth,
} from './study/schedule-model';
import { ScheduleNextUp, hasNextUp } from './study/schedule-next-up';
import { useHomeworkStates } from './study/use-homework-states';
import { useLessonSheet } from './study/use-lesson-sheet';
import { useScrollTo, useShowUnder } from './work/use-scroll-to';

/** The clock of the next-up card (site `TICK_MS`): the «Перейти к занятию» button appears without a refetch. */
const TICK_MS = 20_000;

/** Route params of `student.deadlines`: the day a link asks for, the lesson of that day, or «Можно записаться» (`ScreenParams`). */
export type StudentDeadlinesScreenProps = NonNullable<ScreenParams['student.deadlines']>;

/**
 * `student.deadlines` — «Расписание» (site `/student/deadlines`, redesign of 02.12.2026; 91-sync-student
 * §3.7, 97-sync-student-shell §2.6). From the top: the next lesson with a countdown and the nearest deadline; the month with
 * the picked day under it in the same card (lessons and homework deadlines of that day); then ONE card of the lessons ahead,
 * the day in every row — «Мои занятия» and «Можно записаться» are titled parts of it, when both are there. Nothing stands above
 * a card. Last of all the student's own lessons that are over, folded (owner 23.12.2026; the calendar has them as dots only). A
 * lesson row opens a sheet with its action (sign up, cancel, ask to join, withdraw the request, go to the lesson).
 * Days and times are in the device zone. A link may name a day (`?day=`) or a lesson (`?lesson=`, the bell's «Назначено занятие»):
 * the day is picked and the lesson's sheet opens; or it leads to «Можно записаться» (`?signUp=1`: a cancelled lesson, «С чего начать»),
 * on today. Followed once, an unknown lesson is ignored.
 *
 * The picked day stands under the grid only while its month is shown: under «Декабрь 2027» hung the 28th of 2026 (Полина). It is not
 * forgotten: back in its month its panel is there again. «Сегодня» brings today and its rows into sight, a second press on the dock
 * today and the top of the page.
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
 * (shell realtime), a refetch on focus and pull-to-refresh are the fallbacks. The list of «дз» is read for what its rows say of a
 * homework; nothing waits for it. The lessons stand as the clock has them, not as the last answer had (`asOfNow`).
 */
export function StudentDeadlinesScreen({ day: linkedDay, lesson: linkedLessonId, signUp: linkedSignUp }: StudentDeadlinesScreenProps = {}) {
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
  const { query: homeworks, states: homeworkStates } = useHomeworkStates();
  const { refreshing, refresh } = usePullRefresh([schedule, deadlines, homeworks]);
  useRefetchOnFocus([schedule, deadlines, homeworks]);
  // At a lesson's start «Записаться» turns into «Попроситься», at its end «Идёт» into «Прошло» (R-RT1).
  useScheduleChangeRefresh(schedule.data?.lessons, schedule.data?.serverNow, schedule.refetch);
  const { open: openLesson, sheet } = useLessonSheet();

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
  const selectedMonth = monthOfDayKey(selectedKey);
  // The day whose panel is under the grid; null — its month is not the shown one.
  const openKey = selectedMonth.year === month.year && selectedMonth.monthIndex === month.monthIndex ? selectedKey : null;
  useDaySpoken(openKey, now);

  const lessons = useMemo(() => asOfNow(schedule.data?.lessons ?? [], now), [schedule.data, now]);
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
    () => studentScheduleLayout(sections, openKey, zone, { nextUpShown, openFirst, texts: dict.schedule.sections }),
    [sections, openKey, zone, nextUpShown, openFirst, dict],
  );
  const lessonsByDay = useMemo(() => bucketByDay(lessons, (lesson) => lesson.startsAt, zone), [lessons, zone]);
  const deadlinesByDay = useMemo(() => bucketByDay(items, (item) => item.deadlineAt, zone), [items, zone]);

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
  const goToday = () => {
    setPickedKey(null);
    setChosenMonth(null);
  };
  // «расписание» pressed once more: the page goes to its top by itself, the month to today.
  useTabAgain(goToday);
  const pressLesson = (lesson: ScheduleLessonDto) => openLesson(lesson.id);
  // The link is followed once, when the schedule has come and the page is in front; then its params go, so the same lesson can be
  // asked for again.
  const link = linkedDay || linkedLessonId || linkedSignUp ? `${linkedDay ?? ''} ${linkedLessonId ?? ''} ${linkedSignUp ? 'signUp' : ''}` : null;
  const [followed, setFollowed] = useState<string | null>(null);
  if (link === null && followed !== null) setFollowed(null);
  if (link !== null && link !== followed && focused && loaded) {
    setFollowed(link);
    const linked = linkedLessonId ? lessons.find((lesson) => lesson.id === linkedLessonId) : undefined;
    const dayKey = linked ? zonedDayKey(linked.startsAt, zone) : linkedDay;
    if (linkedSignUp) {
      goToday();
    } else if (dayKey) {
      setPickedKey(dayKey);
      setChosenMonth(monthOfDayKey(dayKey));
    }
    if (linked) openLesson(linked.id);
  }
  const scrollTo = useScrollTo(scrollRef, { underStatusBar: true });
  const listsRef = useRef<ScrollViewInstance>(null);
  const monthRef = useRef<ScrollViewInstance>(null);
  const openRef = useRef<ViewInstance>(null);
  const scrollListsTo = useScrollTo(listsRef, { underStatusBar: false });
  const announce = useEventAnnouncement();
  const canSignUp = layout.parts.other;
  const showSignUp = () => {
    // Nothing to sign up for, or the page begins with it and with the word that nothing is his yet: the page from its beginning.
    (theme.tablet ? scrollListsTo : scrollTo)(layout.noneOwn ? 'top' : (openRef.current ?? 'top'));
    if (openRef.current && canSignUp) announce(canSignUp);
  };
  const follow = useRef<() => void>(() => undefined);
  useEffect(() => {
    follow.current = () => {
      if (linkedSignUp) showSignUp();
      else if (!theme.tablet) reveal();
    };
  });
  useEffect(() => {
    if (followed === null || !focused) return;
    // The page may have been drawn with this very commit, or got another day: it is measured in the frame after it.
    const frame = requestAnimationFrame(() => {
      follow.current();
      navigation.setParams({ day: undefined, lesson: undefined, signUp: undefined });
    });
    return () => cancelAnimationFrame(frame);
  }, [followed, focused, navigation]);

  // «Прошедшие занятия» is the last row: without this only its arrow turned, and the lessons were under the edge.
  const showPast = useShowUnder(theme.tablet ? listsRef : scrollRef, { underStatusBar: !theme.tablet });
  const showOver = useShowUnder(theme.tablet ? monthRef : scrollRef, { underStatusBar: !theme.tablet });
  const dockInset = useDockInset();
  const openHomework = (item: DeadlineItem) => navigation.open({ screen: 'student.homework', assignmentId: item.assignmentId });

  const title = screenTitle('student.deadlines', m.shell.tabs);
  const failed = isLoadFailed(schedule) ? schedule : isLoadFailed(deadlines) ? deadlines : null;
  const refreshFailure = staleDataFailure([schedule, deadlines]);
  const refreshNotice = refreshFailure ? <RefreshError error={refreshFailure.error} testID="deadlines-refresh-error" /> : null;
  const viewingToday = openKey === todayKey;

  const nextUp = (
    <ScheduleNextUp
      lessons={sections.own}
      deadlines={items}
      homeworkStates={homeworkStates}
      canSignUp={sections.open.length > 0}
      now={now}
      onEnterLesson={() => navigation.open({ screen: 'student.lesson' })}
      onOpenLesson={pressLesson}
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
              goToday();
              // As a tap on that day: at the top of the page nothing seemed to have happened (Илья).
              if (!theme.tablet) reveal();
            }
      }
      dayPanel={
        openKey !== null ? (
          <ScheduleDayPanel
            dayKey={openKey}
            lessons={lessonsByDay.get(openKey) ?? []}
            deadlines={deadlinesByDay.get(openKey) ?? []}
            homeworkStates={homeworkStates}
            jumpKey={jumpDay([...lessonsByDay.keys(), ...deadlinesByDay.keys()], openKey, todayKey)}
            now={now}
            onJump={jumpToDay}
            onOpenLesson={pressLesson}
            onOpenHomework={openHomework}
            onUnfoldOver={(rows, toggle) => showOver(rows, toggle, theme.tablet ? 0 : dockInset)}
          />
        ) : theme.tablet ? (
          // The soft floor under the grid stays, empty.
          <View testID="schedule-day-none" />
        ) : undefined
      }
    />
  );
  const rowsProps = {
    onOpenLesson: pressLesson,
    dayPlace: theme.tablet ? 'beside' : 'above',
    onShowDay: theme.tablet ? undefined : () => scrollTo(dayPanelRef.current),
    now,
  } as const;
  const list = layout.list ? (
    <ScheduleLessonList {...rowsProps} rows={layout.list} parts={layout.parts} noneOwn={layout.noneOwn} otherRef={openRef} testID="schedule-list" />
  ) : layout.empty ? (
    <NothingAhead text={dict.schedule.empty.student} />
  ) : null;
  const past = <SchedulePastLessons {...rowsProps} rows={layout.past} total={sections.past.length} onUnfold={(rows, toggle) => showPast(rows, toggle, theme.tablet ? 0 : dockInset)} />;

  if (theme.tablet && loaded) {
    return (
      <Screen testID="student-deadlines-screen" header={<ShellAppBar title={title} />} scroll={false} maxWidth="full">
        {refreshNotice}
        <Panels>
          {/* Two equal panels, as on the staff's «Расписание»: on an upright iPad each is as wide as a phone, and the title
              of an open lesson keeps its topic. No strip of the card's colour under the soft floor of the day. */}
          <Panel padded={false} contentStyle={styles.month} scrollRef={monthRef} refreshing={refreshing} onRefresh={refresh} testID="schedule-month-panel">
            {calendar(true)}
          </Panel>
          <Panel contentStyle={styles.lists} scrollRef={listsRef} testID="schedule-lists-panel">
            {nextUp}
            {list}
            {past}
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
          {past}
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
