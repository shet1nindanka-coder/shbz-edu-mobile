import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { errorText, qk, useApi } from '@/api';
import type { TheoryLibraryResponse } from '@/api/types';
import { useLessonHeaderActions } from '@/components/lesson-call-button';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { lessonOpensAt } from '@/domain/lesson-status';
import { serverClockOffset } from '@/domain/server-clock';
import { studentLessonName } from '@/domain/student-lesson-name';
import { whiteboardPhase } from '@/domain/whiteboard';
import { useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { ShellAppBar, screenTitle } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { useKeepScreenAwake } from '@/services/keep-awake';
import { liveLessonQuery } from '@/services/live-lesson';
import { refreshQueries, usePullRefresh } from '@/services/query';
import { useTheme } from '@/theme';
import { Button, LoadingState, Notice, Screen } from '@/ui';

import { titleBesideSame } from './study/schedule-model';
import { LessonChoiceCard } from './work/lesson-choice-card';
import { LessonLive } from './work/lesson-live';
import { LessonWaiting } from './work/lesson-waiting';
import { LESSON_WAIT_REFETCH_MS, delayUntilLessonEdge, secondsUntil } from './work/logic';
import { OtherLessons } from './work/other-lessons';
import { BOARD_BUTTON_TICK_MS, boardLessonId, lessonHeaderLine } from './work/sync-model';
import { useLessonChoice } from './work/use-lesson-choice';
import { useOnReturn, useScreenLive } from './work/use-screen-live';

/**
 * A response younger than this, and given after the moment it still shows, will not change by asking again
 * (the site's 30 s re-check interval, `LESSON_START_CHECK_INTERVAL_MS`).
 */
const EDGE_RETRY_GUARD_MS = 30_000;

/**
 * Re-reads the lesson when its next schedule edge passes on the SERVER clock: the moment the upcoming
 * lesson opens, 5 minutes before its start (waiting → live), or the moment the active one closes, 20
 * minutes after its end (live → waiting), each with the site's 1 s grace (03 §5.3; 91 §2.2 item 7). The timer is re-armed when the screen becomes live again, which covers a sleeping
 * device; one response triggers at most one re-read, so a wrong device clock cannot loop. The same for the moment the next lesson takes
 * the tab, 17:00 of two that follow one another (102 · 4.14): only a chance event had brought it.
 */
function useLessonEdgeRefresh(options: {
  moment: string | null;
  serverOffsetMs: number;
  live: boolean;
  dataUpdatedAt: number;
  refetch: () => void;
}): void {
  const { moment, serverOffsetMs, live, dataUpdatedAt, refetch } = options;
  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  });
  useEffect(() => {
    if (!live || !moment) return;
    const delay = delayUntilLessonEdge(moment, Date.now() + serverOffsetMs);
    if (delay === null) return;
    if (delay === 0 && Date.parse(moment) <= dataUpdatedAt + serverOffsetMs && Date.now() - dataUpdatedAt < EDGE_RETRY_GUARD_MS) return;
    const timer = setTimeout(() => refetchRef.current(), delay);
    return () => clearTimeout(timer);
  }, [dataUpdatedAt, live, moment, serverOffsetMs]);
}

const NO_TOPICS: TheoryLibraryResponse['topics'] = [];

/** Route params of `student.lesson` (`ScreenParams` in src/navigation/routes.ts). */
export type StudentLessonScreenProps = NonNullable<ScreenParams['student.lesson']>;

/**
 * `student.lesson` (docs/spec/03-student-homework-lesson.md §1 L1 / L2; 93-sync-student §2.9): one tab, two
 * states. While no lesson is in progress it waits (and says when the next one is); during a lesson it is the
 * classwork. The lesson is derived from the schedule, so the tab switches by local timers on the server
 * clock — realtime `lesson-activity` and the `/state` poll only accelerate it.
 *
 * «Доска» (94 R8) is there in every state while the student's board is open (30 minutes before
 * the start to an hour after the end): in the header, mint when it is the screen's main action, outlined next to a lesson
 * that is on (one accent per screen); after the lesson — in a card that names it (`LessonWaiting`). Next to it stands «Видеозвонок» of the lesson that is on (96 R1, R2): the call
 * itself has a page of its own, nothing unfolds here.
 *
 * `number` — the student has come from the page of that number: its card is open. Followed once, the link leaves the address, and
 * the next press on a tile is his.
 *
 * Two of his lessons at one hour (102 · 4.14): the page asks «Какое занятие открыть?» instead of opening the server's pick, and over the lesson he is at
 * stands a row of every other one that is open (`OtherLessons`). Which of them it is — `useLessonChoice`; `lesson` is the one a link leads to.
 */
export function StudentLessonScreen({ number, lesson: linkedLessonId }: StudentLessonScreenProps = {}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const theme = useTheme();
  const live = useScreenLive();

  const lesson = useQuery({
    ...liveLessonQuery(api),
    // The lesson is derived from the clock and says who checks (`aiMode`): a cached answer, however
    // young, is only a placeholder while the tab asks again.
    refetchOnMount: 'always',
    // An empty set and a request to join that waits for the teacher are asked about every 15 s (91 §2.2 item 6).
    refetchInterval: (query) => {
      const current = query.state.data;
      if (!live || !current) return false;
      if (current.active ? current.active.items.length === 0 : current.pendingJoinRequest !== null) return LESSON_WAIT_REFETCH_MS;
      return false;
    },
  });
  const data = lesson.data;

  // The requests to join other lessons, and whether there is a second one at this hour: read beside the lesson, not after it, or the numbers would
  // move down under the finger when their card comes. One read with «Расписание» and «Обзор».
  const schedule = useQuery({
    queryKey: qk('studentStudy', 'getSchedule'),
    queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }),
  });
  const lessons = schedule.data?.lessons;
  const scheduleStale = schedule.isStale;

  // Back on the tab or back in the foreground: timers do not run reliably while hidden, and a lesson may
  // have started, ended or been rescheduled meanwhile. Server-side changes: a read already on its way is
  // kept (`refreshQueries`), not cancelled.
  useOnReturn(live, () => {
    void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getLiveLesson'), exact: true });
    // The teacher may have answered a request while he was on another page.
    if (scheduleStale) void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getSchedule'), exact: true });
  });

  const serverOffsetMs = data ? serverClockOffset(data.serverNow, lesson.dataUpdatedAt) : 0;
  const nowMs = useServerNow(serverOffsetMs, 15_000);
  // A cached "active" lesson that has closed (20 minutes after its end, or finished early) is not shown as
  // live (offline, a cold start from the persisted cache): the tab waits while the re-read is on its way.
  const current = data?.active && secondsUntil(data.active.closesAt, nowMs) > 0 ? data.active : null;
  const choice = useLessonChoice({
    current,
    readAt: data ? Date.parse(data.serverNow) : 0,
    lessons,
    scheduleReading: schedule.isFetching && schedule.failureCount === 0,
    nowMs,
    live,
    link: linkedLessonId,
  });
  // The lesson of the page. Before he has said which one he comes for there is none, neither here nor in the header.
  const active = choice.shows === 'page' ? current : null;

  // What the waiting card offers meanwhile. Beside the lesson, too: the row of the theory came a second later and the card grew while
  // it was being read.
  const library = useQuery({
    queryKey: qk('studentStudy', 'getTheoryLibrary'),
    queryFn: () => api.studentStudy.getTheoryLibrary(),
    enabled: current === null,
  });

  // A kept lesson may not have the number yet: the link waits for the read that is on its way, and for the lesson he has to choose first.
  const followed =
    number !== undefined && linkedLessonId === undefined && choice.shows === 'page' && data !== undefined && (!lesson.isFetching || active?.items.some((item) => item.number === number) === true);
  useEffect(() => {
    if (!live || !followed) return;
    // A moment later: on arrival the page he has come from may still be the one the router calls the current.
    const timer = setTimeout(() => navigation.setParams({ number: undefined }), 0);
    return () => clearTimeout(timer);
  }, [followed, live, navigation]);

  // During the classwork the phone lies next to the notebook, untouched for minutes: the screen stays on
  // (03 §6 "keep the screen awake", optional). Only while this tab is in front and the app is open.
  useKeepScreenAwake(live && active !== null);

  // The server computes `upcoming` even while a lesson is active (90-addendum-5 A.5.7), so the waiting
  // state of an expired cached lesson still knows what comes next — unless that has opened as well.
  const upcomingOpensAt = data?.upcoming ? lessonOpensAt(data.upcoming.startsAt).toISOString() : null;
  const upcoming =
    data?.upcoming && upcomingOpensAt && (!data.active || secondsUntil(upcomingOpensAt, nowMs) > 0) ? data.upcoming : null;
  // A request to join counts only while no lesson of the student's own is open (the server's rule too).
  const pendingJoinRequest = current ? null : (data?.pendingJoinRequest ?? null);

  // A schedule edge is a server-side change: a read already on its way (a realtime re-read, the return
  // to the tab) is kept and followed by one more instead of being cancelled.
  const refetch = () => void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getLiveLesson'), exact: true });
  const edge = { serverOffsetMs, dataUpdatedAt: lesson.dataUpdatedAt, refetch };
  // Of the lesson of the answer, also once it has closed: by the clock of the page that is a second before the re-read leaves, and it was called off then.
  useLessonEdgeRefresh({ ...edge, live, moment: data?.active ? data.active.closesAt : upcoming ? upcomingOpensAt : null });
  // Not out of his hands: the camera, the crop and «Решение № …» are of the lesson he is at. Closed, they let the next one in.
  const [atWork, setAtWork] = useState(false);
  useLessonEdgeRefresh({ ...edge, live: live && !(active && atWork), moment: choice.turnsAt });

  // The board's window is re-evaluated on the server clock while the tab is in front (94 R8).
  const boardNowMs = useServerNow(serverOffsetMs, BOARD_BUTTON_TICK_MS);
  const boardId = data ? boardLessonId({ active, openBoardLessonId: data.openBoardLessonId }, boardNowMs) : null;
  const boardIsNext = boardId !== null && boardId === upcoming?.lessonId;
  // For an hour after the end it is the board of the lesson that is over: a card of the page says whose it is. Of a lesson the schedule does
  // not know the button stays in the header; until the schedule has been read, the page itself is not there.
  const isPast = boardId !== null && active === null && !boardIsNext;
  const past = isPast ? (lessons?.find((entry) => entry.id === boardId) ?? null) : null;
  const pastIsOpen = past !== null && whiteboardPhase(past, boardNowMs) === 'open';
  const boardButton = boardId && !(isPast && (past || schedule.isLoading)) ? (
    <Button
      label={dict.whiteboard.open}
      leftIcon="pen"
      variant={boardIsNext ? 'primary' : 'outline'}
      size="sm"
      onPress={() => navigation.open({ screen: 'board.main', lessonId: boardId })}
      testID="lesson-board"
    />
  ) : null;
  const headerActions = useLessonHeaderActions({
    board: boardButton,
    // The window of the call floats over other screens: there the full title says which lesson it is.
    call: active ? { lessonId: active.lessonId, title: active.title, call: active.call, serverOffsetMs, leaderName: active.teacherNames[0] } : null,
    size: 'sm',
    testID: 'lesson-header-actions',
  });

  const { refreshing, refresh } = usePullRefresh([lesson, schedule]);
  const refreshFailure = data ? refreshFailureOf(lesson) : null;
  const refreshError = refreshFailure ? errorText(refreshFailure.error, m.studentWork.lesson.refreshFailed) : null;
  const choiceFailed = choice.failed ? (
    <Notice tone="error" text={m.studentWork.lesson.switchFailed} onDismiss={choice.closeFailure} dismissLabel={m.common.actions.close} testID="lesson-choice-failed" />
  ) : null;
  if (data && active) {
    // «Индивидуальное · Математика», as everywhere: after another «Математика» the bare name told nothing apart. What kind it is only
    // the schedule knows.
    const planned = lessons?.find((entry) => entry.id === active.lessonId);
    const name = planned ? studentLessonName({ ...planned, enrolled: true, nameNearTime: active.nameNearTime }, m.student.schedule.individual) : active.nameNearTime;
    // Of two «Математика» that are open at once this one is the one of its teacher.
    const namesake = choice.rows.map((row) => studentLessonName(row.lesson, m.student.schedule.individual)).find((other) => other === name);
    const nameNearTime = namesake === undefined ? name : titleBesideSame(name, namesake, active.teacherNames);
    return (
      <LessonLive
        // Upload state, errors and the "joined" mark belong to one lesson.
        key={active.lessonId}
        // During a lesson the header says which one: its name and the one topic, not the day (it is on right now).
        header={<ShellAppBar title={screenTitle('student.lesson', m.shell.tabs)} subtitle={lessonHeaderLine({ ...active, nameNearTime })} aside={headerActions ?? undefined} />}
        data={data}
        lesson={active}
        lessons={lessons}
        serverOffsetMs={serverOffsetMs}
        live={live}
        top={
          <>
            {choiceFailed}
            <OtherLessons lessons={choice.rows} onOpen={choice.open} />
          </>
        }
        onAtWork={setAtWork}
        asked={number}
        refreshError={refreshError}
        refreshing={refreshing}
        onRefresh={refresh}
      />
    );
  }

  // No «Доска» and no «Видеозвонок» before it is known of which lesson.
  const isSettled = choice.shows === 'page';
  return (
    <Screen
      testID="student-lesson-screen"
      header={<ShellAppBar title={screenTitle('student.lesson', m.shell.tabs)} aside={(isSettled && headerActions) || undefined} />}
      // As wide as the lesson itself: its buttons do not jump when it starts, nor on the way along the dock.
      maxWidth={theme.tablet ? 'full' : undefined}
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {data && choice.shows === 'question' ? (
        <>
          {choiceFailed}
          {refreshError ? <Notice tone="error" text={refreshError} testID="lesson-refresh-error" /> : null}
          <LessonChoiceCard lessons={choice.rows} onOpen={choice.open} />
        </>
      ) : data && isSettled && !schedule.isLoading && !(upcoming && library.isLoading) ? (
        <>
          {choiceFailed}
          {refreshError ? <Notice tone="error" text={refreshError} testID="lesson-refresh-error" /> : null}
          <LessonWaiting upcoming={upcoming} pendingJoinRequest={pendingJoinRequest} lessons={lessons} serverOffsetMs={serverOffsetMs} library={library.data?.topics ?? NO_TOPICS} boardIsOpen={boardIsNext} past={pastIsOpen ? past : null} />
        </>
      ) : isSettled && isLoadFailed(lesson) ? (
        <LoadFailure query={lesson} testID="lesson-error" />
      ) : (
        <LoadingState variant="cards" count={2} accessibilityLabel={m.common.a11y.loading} testID="lesson-loading" />
      )}
    </Screen>
  );
}
