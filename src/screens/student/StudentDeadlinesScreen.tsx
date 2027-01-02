import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { qk, useApi } from '@/api';
import type { ScheduleLessonDto } from '@/api/types';
import { useDayPanelReveal } from '@/components/day-panel-reveal';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { drawnSpan, foldsWeeks, isDrawn, isOutsideMonth, monthShowing } from '@/domain/calendar-weeks';
import { formatDayKey } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { addDaysToDayKey } from '@/domain/moscow-time';
import { jumpDay, scheduleReach } from '@/domain/schedule-days';
import { correctedNow } from '@/domain/server-clock';
import { zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus, useScreenFocused, useSectionOpened, useTabAgain, type ScreenParams } from '@/navigation';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, ListCard, ListRow, Panel, Panels, Screen, useDockInset, useEventAnnouncement, useRowInset } from '@/ui';

import { CalendarSkeleton } from './study/calendar-skeleton';
import { homeworksToDo, toDeadlineItems, type DeadlineItem } from './study/deadline-model';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { ScheduleCalendar } from './study/schedule-calendar';
import { ScheduleDayPanel, useDaySpoken } from './study/schedule-day-panel';
import { ScheduleHomeworkList, ScheduleLessonList, SchedulePastLessons } from './study/schedule-lessons';
import {
  asOfNow,
  bucketByDay,
  marksIn,
  monthOf,
  opensFirst,
  ownDays,
  shiftScheduleMonth,
  signUpInSight,
  signUpRows,
  splitStudentSchedule,
  studentMonth,
  studentScheduleLayout,
  type ScheduleMonth,
} from './study/schedule-model';
import { ScheduleNextUp, hasNextUp } from './study/schedule-next-up';
import { useDayRoom } from './study/use-day-room';
import { useHomeworkStates } from './study/use-homework-states';
import { useKeptPlace } from './study/use-kept-place';
import { useLessonSheet } from './study/use-lesson-sheet';
import { useScrollTo, useShowUnder } from './work/use-scroll-to';

/** The clock of the next-up card (site `TICK_MS`): the «Перейти к занятию» button appears without a refetch. */
const TICK_MS = 20_000;

/** About as high as a month is without its day. */
const GRID_HEIGHT = 420;

/** Route params of `student.deadlines`: the day a link asks for, the lesson of that day, or «Можно записаться» (`ScreenParams`). */
export type StudentDeadlinesScreenProps = NonNullable<ScreenParams['student.deadlines']>;

/**
 * `student.deadlines` — «Расписание» (site `/student/deadlines`, redesign of 02.12.2026; 91-sync-student
 * §3.7, 97-sync-student-shell §2.6). From the top: the next lesson with a countdown and the nearest deadline; the month with
 * the picked day under it in the same card (lessons and homework deadlines of that day); then ONE card of what is ahead: his own
 * lessons and the homeworks he still has to do, by time, and «Можно записаться» — titled parts of it, when both are there (102 · 4.11). Nothing stands
 * above a card. Last of all the student's own lessons that are over, folded (owner 23.12.2026; the calendar has them as dots only). A
 * lesson row opens a sheet with its action (sign up, cancel, ask to join, withdraw the request, go to the lesson). The lists leave nothing out: a press
 * on a day changes the panel of the day and nothing else on the page (102 · 1.9).
 * Days and times are in the device zone. A link may name a day (`?day=`) or a lesson (`?lesson=`, the bell's «Назначено занятие»):
 * the day is picked and the lesson's sheet opens; or it leads to «Можно записаться» (`?signUp=1`: a cancelled lesson, «С чего начать»),
 * on today. Followed once, an unknown lesson is ignored.
 *
 * The picked day stands under the grid while it is drawn there — the days of the neighbour months are (102 · 4.9), and a tap on one turns no month:
 * under «Декабрь 2027» hung the 28th of 2026 (Полина). It is not forgotten: when the month with it is back, its panel is there again. «Сегодня» brings
 * today and its rows into sight, a second press on the dock today and the top of the page. ‹ and › beside the name of the day lead to its neighbours.
 *
 * On a phone the month of today begins with the week of today (102 · 4.10: that week lay under the dock). ‹ of the month brings the weeks before it, and so
 * does a picked day that lies there; then the month stays whole until «Сегодня», a second press on the dock, or until the section is opened anew.
 *
 * With no lessons of one's own ahead the open ones stand above the month, whole (owner, 09.12.2026; a tablet has them in the
 * right panel anyway) — and stay there for the visit: signing up for one must not turn the page over under the finger. His homeworks then have a card of
 * their own under the month. That nothing is ahead is said once: by the card on top or, without one, by one line under the month.
 *
 * With a lesson of his own the list goes under the month, and a button over it leads there: «Можно записаться · 9» — all there are. On a tablet
 * only where the list begins past the edge of its panel (`signUpInSight`).
 *
 * There is deliberately no «Календарь | Занятия» switch: the design allows one segment row per screen and
 * the site shows everything on one page. A tablet puts the month and the day on the left and the rest on
 * the right, both panels down to the dock. The day lies under the grid, past the edge of a phone and of a panel, so a tap on a day
 * scrolls its panel into view (95-sync-student §2.6 item 5); on a phone the grid stays where it is from the second tap on, and so do the arrows of the
 * month under the finger that turns its pages (`useDayRoom`).
 *
 * Reads `getSchedule` + `getHomeworkDeadlines`; `schedule-changed` and the deadline events invalidate them
 * (shell realtime), a refetch on focus and pull-to-refresh are the fallbacks. The list of «дз» is read for what its rows say of a
 * homework; nothing waits for it. The lessons stand as the clock has them, not as the last answer had (`asOfNow`).
 */
export function StudentDeadlinesScreen({ day: linkedDay, lesson: linkedLessonId, signUp: linkedSignUp, top: linkedTop }: StudentDeadlinesScreenProps = {}) {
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
  // At a lesson's start «Записаться» turns into «Попроситься», at its end «Идёт» into «Прошло» (R-RT1).
  useScheduleChangeRefresh(schedule.data?.lessons, schedule.data?.serverNow, schedule.refetch);
  const { open: openLesson, sheet } = useLessonSheet();

  // The first frame counts from the server's time (site: `serverNow`), then the device clock ticks on.
  const deviceNow = useNowTick(TICK_MS);
  const now = schedule.data
    ? correctedNow(schedule.data.serverNow, schedule.dataUpdatedAt, deviceNow)
    : correctedNow(deadlines.data?.serverNow, deadlines.dataUpdatedAt, deviceNow);
  const { query: homeworks, states: homeworkStates } = useHomeworkStates(now, deadlines.data);
  const { refreshing, refresh } = usePullRefresh([schedule, deadlines, homeworks]);
  useRefetchOnFocus([schedule, deadlines, homeworks]);
  const todayKey = zonedDayKey(now, zone);
  const todayMonth = monthOf(now, zone);

  // Until the user turns a page or picks a day the calendar follows today.
  const [chosenMonth, setChosenMonth] = useState<ScheduleMonth | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  // The weeks before the one of today stand in the month of a phone: he has asked for them, or he has picked a day there.
  const [unfolded, setUnfolded] = useState(false);
  const month = chosenMonth ?? todayMonth;
  const selectedKey = pickedKey ?? todayKey;
  const { weeks, folded } = studentMonth(month, todayKey, { unfolds: theme.tablet || unfolded });
  // A link, «Ближайшее — …», ‹ of the day, a tablet that is split, the night to Monday: whatever led to a day of a folded week, it is in sight.
  if (folded && !isDrawn(weeks, selectedKey) && isDrawn(studentMonth(month, todayKey, { unfolds: true }).weeks, selectedKey)) setUnfolded(true);
  // The day whose panel is under the grid; null — it is not drawn there.
  const openKey = isDrawn(weeks, selectedKey) ? selectedKey : null;
  useDaySpoken(openKey, now);

  const lessons = useMemo(() => asOfNow(schedule.data?.lessons ?? [], now), [schedule.data, now]);
  const items = useMemo(() => (deadlines.data ? toDeadlineItems(deadlines.data.items, locale) : []), [deadlines.data, locale]);
  const sections = useMemo(() => splitStudentSchedule(lessons), [lessons]);
  const loaded = Boolean(schedule.data && deadlines.data);

  // Where the list stands is decided when the schedule comes and kept until the screen is left; with it the card on top, which
  // the first sign-up would bring and push the list down by a screen. `whole` — every lesson of «Можно записаться» has been asked for.
  const focused = useScreenFocused();
  const [visit, setVisit] = useState<{ openFirst: boolean; nextUp: boolean; whole: boolean } | null>(null);
  const comesUp = hasNextUp(sections.own, items, homeworkStates, now);
  if (focused && loaded && visit === null) setVisit({ openFirst: opensFirst(sections), nextUp: comesUp, whole: false });
  if (!focused && visit !== null) setVisit(null);
  // «Можно записаться · 10» and a link lead to all ten, not to four of them.
  const showWhole = () => setVisit((known) => known && { ...known, whole: true });
  const openFirst = visit?.openFirst ?? opensFirst(sections);
  const nextUpShown = comesUp && !(visit?.openFirst && !visit.nextUp && !theme.tablet);
  const toDo = homeworksToDo(items, homeworkStates, now);
  const copy = m.student.schedule;
  const layout = studentScheduleLayout(sections, toDo, {
    nextUpShown,
    openFirst,
    tablet: theme.tablet,
    texts: { ...dict.schedule.sections, mineAndHomework: copy.mineAndHomework, homeworkOnly: copy.homeworkOnly },
  });
  const lessonsByDay = useMemo(() => bucketByDay(lessons, (lesson) => lesson.startsAt, zone), [lessons, zone]);
  const deadlinesByDay = useMemo(() => bucketByDay(items, (item) => item.deadlineAt, zone), [items, zone]);
  // The way out of an empty day: what is his own first.
  const jumpFrom = (emptyKey: string) => {
    const own = ownDays(sections.mine, items, zone, (item) => homeworkStates.get(item.assignmentId)?.settled === true);
    const mine = jumpDay(own.keys(), emptyKey, todayKey);
    return mine ? { key: mine, kind: own.get(mine) ?? null } : { key: jumpDay([...lessonsByDay.keys(), ...deadlinesByDay.keys()], emptyKey, todayKey), kind: null };
  };
  const jump = openKey === null ? null : jumpFrom(openKey);
  // Before this day the server gives no lessons: of an older one it is said so, and at the end of his past ones, when he was here before it.
  const reach = scheduleReach(lessons, now, zone);
  const reachText = format(m.common.schedule.reach, { date: keepTogether(formatDayKey(reach, 'dayMonth', locale) ?? reach) });
  const hadMore = items.some((item) => zonedDayKey(item.deadlineAt, zone) < reach);

  // On a phone the page scrolls, on a tablet the panel of the month: `scrollRef` is of the one that has the calendar.
  const { scrollRef, dayPanelRef, onDayPanelLayout, reveal, hold } = useDayPanelReveal({ inPanel: theme.tablet });
  const dockInset = useDockInset();
  const windowSize = useWindowDimensions();
  const isWhole = visit?.whole === true || layout.openFirst;
  const listed = layout.openFirst ? layout.homeworks.length : layout.list ? layout.list.own.length + signUpRows(layout.list.other, isWhole).rows.length : 0;
  const under = listed * theme.sizes.row;
  const cardKey = `${month.year}-${month.monthIndex} ${drawnSpan(weeks).from} ${openKey ?? ''}`;
  // The finger is on the arrows of the month or, where a day is open, a grid lower on those of the day: so far down the page may have been scrolled.
  const inSight = windowSize.height - dockInset + (openKey === null ? 0 : GRID_HEIGHT);
  const { room, onHeight, forget } = useDayRoom(cardKey, { off: theme.tablet, inFront: focused, under, inSight });
  // A day has been shown whole on this visit: the grid keeps its place under the finger from then on.
  const settled = useRef(false);
  useEffect(() => {
    if (!focused) settled.current = false;
  }, [focused]);
  // Held here and not in the parts: a tablet that is split draws them anew, as a page in the place of two panels.
  const [overOpen, setOverOpen] = useState(false);
  const [pastShown, setPastShown] = useState(0);
  const pickDay = (dayKey: string) => {
    setPickedKey(dayKey);
    // Another day and today again: folded again.
    if (dayKey !== selectedKey) setOverOpen(false);
    const panel = dayPanelRef.current;
    if (theme.tablet || !settled.current || !panel) {
      settled.current = true;
      reveal();
      return;
    }
    // Pressing one day after another: the page moves only when the name of the day and its first row are out of sight.
    panel.measureInWindow((_x, top) => {
      if (top + 2 * theme.sizes.row > windowSize.height - dockInset) reveal();
    });
  };
  // «Ближайшее — …» may lead to another month.
  const jumpToDay = (dayKey: string) => {
    setChosenMonth(monthShowing(month, weeks, dayKey));
    pickDay(dayKey);
  };
  // ‹ and › of the day: past the last drawn one the month turns. The panel stays where it is, whatever comes over it: the finger goes on through the days.
  const stepDay = (delta: -1 | 1) => {
    hold();
    const dayKey = addDaysToDayKey(selectedKey, delta);
    setPickedKey(dayKey);
    setChosenMonth(monthShowing(month, weeks, dayKey));
    setOverOpen(false);
  };
  const goToday = () => {
    setPickedKey(null);
    setChosenMonth(null);
    setUnfolded(false);
    if (selectedKey !== todayKey) setOverOpen(false);
  };
  // ‹ brings what is folded first, the title and the arrows stay where they are; then it turns to the month before. › from there into the month of today
  // shows it whole: the days after the end of the last week would be skipped.
  const turnMonth = (delta: -1 | 1) => {
    settled.current = false;
    if (delta === -1 && folded) {
      setUnfolded(true);
      return;
    }
    const next = shiftScheduleMonth(month, delta);
    setChosenMonth(next);
    if (delta === 1 && !isOutsideMonth(todayKey, next)) setUnfolded(true);
  };
  // Left and opened anew it begins with this week again; «Назад» from a homework uncovers the page as it was left.
  useSectionOpened('student.deadlines', () => setUnfolded(false));
  // «расписание» pressed once more: the page goes to its top by itself, the month to today.
  useTabAgain(() => {
    goToday();
    settled.current = false;
    forget();
  });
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
      showWhole();
    } else if (dayKey) {
      setPickedKey(dayKey);
      setChosenMonth(monthShowing(month, weeks, dayKey));
    }
    if (linked) openLesson(linked.id);
  }
  const scrollTo = useScrollTo(scrollRef, { underStatusBar: true });
  const listsRef = useRef<ScrollViewInstance>(null);
  const openRef = useRef<ViewInstance>(null);
  const pastRef = useRef<ViewInstance>(null);
  const scrollListsTo = useScrollTo(listsRef, { underStatusBar: false });
  const announce = useEventAnnouncement();
  const canSignUp = layout.parts.other;
  const showSignUp = () => {
    // Nothing to sign up for, or the page begins with it and with the word that nothing is his yet: the page from its beginning.
    (theme.tablet ? scrollListsTo : scrollTo)(layout.noneOwn ? 'top' : (openRef.current ?? 'top'));
    if (openRef.current && canSignUp) announce(canSignUp);
  };
  useKeptPlace({
    scrollers: theme.tablet
      ? [
          { scrollRef: listsRef, parts: { signUp: openRef, past: pastRef } },
          { scrollRef, parts: { day: dayPanelRef } },
        ]
      : [{ scrollRef, parts: { day: dayPanelRef, signUp: openRef, past: pastRef } }],
    dayTouched: pickedKey !== null || overOpen,
    onRestore: (part) => {
      // Beside the lists the month stands at its beginning with the head of the day under it: led to the end of the day, the panel had
      // neither the name of the month nor the picked day in it, and nobody had pressed anything (Даша).
      if (part === 'day') {
        if (!theme.tablet) reveal();
        return;
      }
      if (part === 'signUp') showWhole();
      // In the frame after it: the rest of the list may just have come.
      requestAnimationFrame(() => (theme.tablet ? scrollListsTo : scrollTo)((part === 'signUp' ? openRef : pastRef).current));
    },
  });
  // The list is not at the top of the page: with a lesson of his own it is his next one that stands there (owner 09.12.2026).
  // All there are: without those of the picked day it was 7, 9 and 8 while one pressed the days (six people, round 7).
  const isListLower = theme.tablet ? !signUpInSight(layout.list?.own.length ?? 0, windowSize.height) : !layout.openFirst;
  const openSignUp = () => {
    showWhole();
    // Measured with the whole list: a page that is too short for it stops above it.
    requestAnimationFrame(showSignUp);
  };
  const toSignUp =
    canSignUp && isListLower && sections.open.length > 0 ? (
      <ToSignUp text={format(copy.toSignUp, { title: canSignUp, n: sections.open.length })} inPanel={theme.tablet} onPress={openSignUp} />
    ) : null;
  const follow = useRef<() => void>(() => undefined);
  useEffect(() => {
    follow.current = () => {
      if (linkedSignUp) showSignUp();
      // «Открыть расписание» of a newcomer: today, and the page from its beginning, where the next lesson stands. Not every link to today: the
      // bell leads to the day of a lesson that was cancelled.
      else if (linkedTop && !theme.tablet) scrollTo('top');
      else reveal();
    };
  });
  useEffect(() => {
    if (followed === null || !focused) return;
    // The page may have been drawn with this very commit, or got another day: it is measured in the frame after it.
    const frame = requestAnimationFrame(() => {
      follow.current();
      navigation.setParams({ day: undefined, lesson: undefined, signUp: undefined, top: undefined });
    });
    return () => cancelAnimationFrame(frame);
  }, [followed, focused, navigation]);

  // «Прошедшие занятия» is the last row: without this only its arrow turned, and the lessons were under the edge.
  const showPast = useShowUnder(theme.tablet ? listsRef : scrollRef, { underStatusBar: !theme.tablet });
  const showOver = useShowUnder(scrollRef, { underStatusBar: !theme.tablet });
  const openHomework = (item: DeadlineItem) => navigation.open({ screen: 'student.homework', assignmentId: item.assignmentId });

  const title = screenTitle('student.deadlines', m.shell.tabs);
  const failed = isLoadFailed(schedule) ? schedule : isLoadFailed(deadlines) ? deadlines : null;
  const refreshFailure = staleDataFailure([schedule, deadlines]);
  const refreshNotice = refreshFailure ? <RefreshError error={refreshFailure.error} testID="deadlines-refresh-error" /> : null;
  // «Сегодня» has nothing to bring: today is picked, in its own month — a neighbour may have it in its first or last week, too —, and that month begins
  // with this week.
  const isMonthWhole = !theme.tablet && unfolded && foldsWeeks(month, todayKey);
  const viewingToday = openKey === todayKey && !isOutsideMonth(todayKey, month) && !isMonthWhole;

  const nextUp = (
    <ScheduleNextUp
      lessons={sections.own}
      deadlines={items}
      homeworkStates={homeworkStates}
      canSignUp={sections.open.length > 0}
      now={now}
      onEnterLesson={(lessonId) => navigation.open({ screen: 'student.lesson', lesson: lessonId })}
      onOpenLesson={pressLesson}
      onOpenHomework={openHomework}
    />
  );
  const calendar = (bare: boolean) => (
    <ScheduleCalendar
      bare={bare}
      weeks={weeks}
      folded={folded}
      marks={marksIn(lessons, items)}
      lessonsByDay={lessonsByDay}
      deadlinesByDay={deadlinesByDay}
      homeworkStates={homeworkStates}
      month={month}
      todayKey={todayKey}
      selectedKey={selectedKey}
      onChangeMonth={turnMonth}
      onSelectDay={pickDay}
      dayPanelRef={dayPanelRef}
      onDayPanelLayout={onDayPanelLayout}
      onToday={
        viewingToday
          ? undefined
          : () => {
              goToday();
              forget();
              // As a tap on that day: at the top of the page nothing seemed to have happened (Илья).
              reveal();
            }
      }
      dayPanel={
        openKey !== null ? (
          <ScheduleDayPanel
            dayKey={openKey}
            lessons={lessonsByDay.get(openKey) ?? []}
            deadlines={deadlinesByDay.get(openKey) ?? []}
            homeworkStates={homeworkStates}
            jumpKey={jump?.key ?? null}
            jumpKind={jump?.kind}
            reachNote={openKey < reach ? reachText : null}
            now={now}
            onStep={stepDay}
            onJump={jumpToDay}
            onOpenLesson={pressLesson}
            onOpenHomework={openHomework}
            overOpen={overOpen}
            onToggleOver={() => setOverOpen(!overOpen)}
            onUnfoldOver={(rows, toggle) => showOver(rows, toggle, theme.tablet ? 0 : dockInset)}
          />
        ) : theme.tablet ? (
          // The soft floor under the grid stays, empty.
          <View testID="schedule-day-none" />
        ) : undefined
      }
    />
  );
  const rowsProps = { onOpenLesson: pressLesson, now } as const;
  const homeworkProps = { homeworkStates, onOpenHomework: openHomework, now } as const;
  const list = layout.list ? (
    <ScheduleLessonList
      {...rowsProps}
      {...homeworkProps}
      rows={layout.list}
      parts={layout.parts}
      name={layout.name}
      noneOwn={layout.noneOwn}
      onShowAll={isWhole ? undefined : showWhole}
      otherRef={openRef}
      testID="schedule-list"
    />
  ) : layout.empty ? (
    <NothingAhead text={dict.schedule.empty.student} />
  ) : null;
  const past = (
    <SchedulePastLessons
      {...rowsProps}
      lessons={sections.past}
      shown={pastShown}
      end={hadMore ? reachText : null}
      onShown={setPastShown}
      topRef={pastRef}
      onUnfold={(rows, toggle) => showPast(rows, toggle, theme.tablet ? 0 : dockInset)}
    />
  );

  const page =
    theme.tablet && loaded ? (
      <Screen testID="student-deadlines-screen" header={<ShellAppBar title={title} />} scroll={false} maxWidth="full">
        {refreshNotice}
        <Panels>
          {/* Two equal panels, as on the staff's «Расписание»: on an upright iPad each is as wide as a phone, and the title
              of an open lesson keeps its topic. No strip of the card's colour under the soft floor of the day. */}
          <Panel
            padded={false}
            floor="soft"
            contentStyle={styles.month}
            scrollRef={scrollRef}
            refreshing={refreshing}
            onRefresh={refresh}
            testID="schedule-month-panel"
          >
            {calendar(true)}
          </Panel>
          <Panel contentStyle={styles.lists} scrollRef={listsRef} testID="schedule-lists-panel">
            {nextUp}
            {toSignUp}
            {list}
            {past}
          </Panel>
        </Panels>
      </Screen>
    ) : (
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
            {toSignUp}
            <View>
              {calendar(false)}
              {/* The height of the whole card, told anew for every month and day: one as high as the one before it would say nothing itself. */}
              <View key={cardKey} onLayout={(event) => onHeight(cardKey, event.nativeEvent.layout.height)} style={styles.measure} testID="schedule-calendar-height" />
            </View>
            {layout.openFirst ? <ScheduleHomeworkList {...homeworkProps} rows={layout.homeworks} testID="schedule-homework-list" /> : list}
            {past}
            {room > 0 ? <View style={{ height: room }} testID="schedule-day-room" /> : null}
          </>
        ) : failed ? (
          <LoadFailure query={failed} testID="deadlines-error" />
        ) : (
          <CalendarSkeleton weeks={weeks.length} />
        )}
      </Screen>
    );

  return (
    <>
      {page}
      {/* Beside the page and not in it: with another width there is another page, and the question «Отменить запись?» was gone with the old one. */}
      {sheet}
    </>
  );
}

/**
 * «Можно записаться · 9», over the month: the list stands under it, and nothing said that it is there (Тимур, Софья). A button, as wide as
 * the cards: small bold words with an arrow were read as a caption (Марк, round 8). In a panel it is as wide as its words.
 */
function ToSignUp({ text, inPanel, onPress }: { text: string; inPanel: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Button
      label={text}
      variant="outline"
      size="sm"
      leftIcon="calendarPlus"
      rightIcon="chevronDown"
      fullWidth={!inPanel}
      style={inPanel ? styles.toSignUpInPanel : undefined}
      onPress={onPress}
      testID="schedule-to-sign-up"
    />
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
  measure: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 0, pointerEvents: 'none' },
  // The cards on top and the flat list under them stand as far apart as the cards themselves.
  lists: { gap: t.space.block },
  toSignUpInPanel: { alignSelf: 'flex-start' },
}));
