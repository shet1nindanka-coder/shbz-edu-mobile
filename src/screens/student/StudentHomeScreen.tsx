import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkSummaryDto, ScheduleLessonDto, StudentProgressTopicDto } from '@/api/types';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { pickNextLesson } from '@/domain/schedule-view';
import { correctedNow } from '@/domain/server-clock';
import { showStudentStarter } from '@/domain/student-starter';
import { zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useCurrentTab, useRefetchOnFocus } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { ShellAppBar, useHomeworkNews, useStreakToday, useStudentStreak } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, ListCard, ListRow, LoadingState, Notice, Panel, Panels, Screen, TextButton } from '@/ui';

import { HOME_TAB, countedTotal, shownTopics, upcomingHomeworks } from './study/home-model';
import { IgniteCard } from './study/ignite-card';
import { ProgressCard } from './study/progress-card';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { asOfNow, countUpcomingOpenLessons, lessonWhen, splitStudentSchedule, waitingRequests } from './study/schedule-model';
import { ScheduleNextUp } from './study/schedule-next-up';
import { ScheduleRequests } from './study/schedule-requests';
import { StarterCard } from './study/starter-card';
import { flameTexts } from './study/streak-model';
import { useLessonSheet } from './study/use-lesson-sheet';
import { useTopicSheet } from './study/use-topic-sheet';
import { WeekCard } from './study/week-card';
import { HomeworkCard } from './work/homework-card';
import { askForOverdue } from './work/overdue-ask';
import { useHomeworkRowWords, useWaitingHomeworks } from './work/use-homework-row-state';

/** The clock of the next-up card (site `TICK_MS`): «Перейти к занятию» appears without a refetch. */
const TICK_MS = 20_000;

const NO_TOPICS: readonly StudentProgressTopicDto[] = [];

/**
 * `student.home` — «Обзор» (93-sync-student S1; layout: docs/design/glass-over-paper.md, the text diet of §1a).
 * From the top: the lessons he has asked to be let into, while the teacher has not answered; the next lesson (the one after it
 * within a week under a hairline) — a press on either opens the lesson's window over this page; then either «С чего
 * начать» for a newcomer — no homework, no marks, no streak — or the nearest homeworks, the very rows of «дз» (`HomeworkCard`:
 * «фото не сдано · до вторника», «Проверяется…», «1/3»; the overdue ones first, two of them at most while another is ahead, 102 · 1.8), then
 * «Просрочено: 3», while one of those is not among them, and «Все ДЗ» when not every homework fits, the week and «Мой прогресс» by topic, on a phone six of them first
 * (`shownTopics`; `IgniteCard` until there is a mark). Nothing stands
 * above a card (98 §3.7): the lesson and the homeworks explain themselves, the week and the progress have their titles inside.
 *
 * Reads the list of homeworks — one cache entry with «дз», so the two pages cannot disagree —, the shell's streak query, the
 * shared schedule cache and the progress topics.
 * Freshness (00 §2.3): the realtime bridge invalidates them on the student's own events, they are refetched
 * when the tab regains focus with stale data, the schedule re-reads itself when a lesson starts or ends,
 * and pull-to-refresh re-queries everything.
 */
export function StudentHomeScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const user = useCurrentUser();
  const { dict, m, locale, zone } = useI18n();
  const navigation = useAppNavigation();

  const homeworks = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
  });
  // Not for this page: the names of the homeworks in the bell and the day of the streak live on this read (`use-shell-data`), and
  // the overview is the page that makes it. Nothing here waits for it.
  const deadlines = useQuery({
    queryKey: qk('studentStudy', 'getHomeworkDeadlines'),
    queryFn: () => api.studentStudy.getHomeworkDeadlines(),
  });
  const schedule = useQuery({
    queryKey: qk('studentStudy', 'getSchedule'),
    queryFn: ({ signal }) => api.studentStudy.getSchedule({ signal }),
  });
  const progress = useQuery({
    queryKey: qk('studentStudy', 'getProgressTopics'),
    queryFn: ({ signal }) => api.studentStudy.getProgressTopics({ signal }),
  });
  const lessonSheet = useLessonSheet();
  const deviceNow = useNowTick(TICK_MS);
  const now = schedule.data
    ? correctedNow(schedule.data.serverNow, schedule.dataUpdatedAt, deviceNow)
    : correctedNow(homeworks.data?.serverNow, homeworks.dataUpdatedAt, deviceNow);
  const topicSheet = useTopicSheet({
    topics: progress.data?.topics ?? NO_TOPICS,
    homeworks: homeworks.data,
    now,
    onOpenNumber: (number) => navigation.open({ screen: 'student.number', number }),
    testID: 'home-progress-sheet',
  });
  // «Показать ещё» of «Мой прогресс» is for the visit: a number opened from a topic lies over the overview, another tab ends it.
  const [allTopics, setAllTopics] = useState(false);
  const tab = useCurrentTab();
  if (allTopics && tab !== null && tab !== HOME_TAB) setAllTopics(false);
  const news = useHomeworkNews();
  const streak = useStudentStreak();
  // The same day the streak is counted on everywhere in the shell.
  const streakToday = useStreakToday();
  const { refreshing, refresh } = usePullRefresh([homeworks, deadlines, streak, schedule, progress]);
  useRefetchOnFocus([homeworks, deadlines, streak, schedule, progress]);
  useScheduleChangeRefresh(schedule.data?.lessons, schedule.data?.serverNow, schedule.refetch);

  const assignments = homeworks.data?.assignments ?? [];
  const aiMode = homeworks.data?.aiMode ?? 'on';
  const waiting = useWaitingHomeworks(assignments, aiMode, now);
  const wordsOf = useHomeworkRowWords(assignments, aiMode);
  const unsent = new Set(assignments.flatMap((homework) => (wordsOf(homework, news.get(homework.id), now)?.unsent ? [homework.id] : [])));
  const { upcoming, more, asks } = upcomingHomeworks(assignments, now, waiting, unsent);
  const flame = flameTexts(
    dict.student.weekly,
    {
      ofNew: { keepAlive: m.student.home.keepAliveNew, igniteToday: m.student.home.igniteNew },
      atLesson: { keepAlive: m.student.home.keepAliveAtLesson, igniteToday: m.student.home.igniteAtLesson },
    },
    { hasHomework: asks, byTeacher: aiMode === 'off' },
  );
  // As the clock has them: without a connection a lesson that is over went on being «Идёт сейчас».
  const lessons = asOfNow(schedule.data?.lessons ?? [], now);
  const { own } = splitStudentSchedule(lessons);

  const firstName = user.name.trim().split(/\s+/)[0] ?? '';
  const title = firstName ? format(m.student.home.greeting, { name: firstName }) : m.student.home.greetingNoName;
  const header = <ShellAppBar title={title} />;

  // A newcomer — no homework, no marks, no streak — gets the next step instead of zeros (owner, 09.12.2026); one who has a homework and no
  // mark gets it in place of the two cards of zeros. Decided once all three reads have answered, so the page does not switch under the eye.
  const unmarked =
    homeworks.data && progress.data && streak.data
      ? showStudentStarter({
          homeworkCount: 0,
          progressTopicCount: progress.data.topics.length,
          currentStreak: streak.data.currentStreak,
          solvedThisWeek: streak.data.solvedThisWeek,
        })
      : false;
  const starter = unmarked && assignments.length === 0;
  // What a page without a homework calls to is in the schedule: its first button would become another one under the finger.
  const settled = Boolean(homeworks.data) && !progress.isPending && !streak.isPending && !(assignments.length === 0 && schedule.isPending);

  const openLesson = (lessonId: string) => navigation.open({ screen: 'student.lesson', lesson: lessonId });
  const openHomeworks = () => navigation.open({ screen: 'student.homeworks' });
  const openHomework = (homework: HomeworkSummaryDto) => navigation.open({ screen: 'student.homework', assignmentId: homework.id });

  const showLesson = (lesson: ScheduleLessonDto) => lessonSheet.open(lesson.id);
  const nextUp = (
    <>
      <ScheduleRequests
        requests={waitingRequests(lessons).map((lesson) => ({ lessonId: lesson.id, name: lesson.nameNearTime, when: lessonWhen(lesson, now, locale, zone, dict.schedule.nextUp), teacherNames: lesson.teacherNames }))}
        onOpenLesson={lessonSheet.open}
        testID="home-requests"
        rowTestID="home-request"
      />
      <ScheduleNextUp variant="lesson" lessons={own} now={now} onEnterLesson={openLesson} onOpenLesson={showLesson} />
    </>
  );
  const openLessonCount = countUpcomingOpenLessons(lessons);
  const hasLesson = pickNextLesson(own, now) !== null;
  const signUp = () => navigation.open({ screen: 'student.deadlines', signUp: true });
  const starterCard = (
    <StarterCard
      openLessonCount={openLessonCount}
      hasLesson={hasLesson}
      onSignUp={signUp}
      // Today: the calendar keeps the day that was picked in it, and «Открыть расписание» showed an empty 13 December (Вера).
      onOpenSchedule={() => navigation.open({ screen: 'student.deadlines', day: zonedDayKey(now, zone), top: true })}
      onOpenTheory={() => navigation.open({ screen: 'student.theory' })}
      testID="home-starter"
    />
  );

  // He has had none yet. With his first mark, got on a lesson, «С чего начать» is over: the step it called to is not, while nothing is ahead
  // (Тимур, round 8).
  const homeworksEmpty = (
    <EmptyState
      title={m.studentWork.list.empty}
      action={!hasLesson && openLessonCount > 0 ? <Button label={m.student.home.starterSignUp} leftIcon="calendarPlus" onPress={signUp} testID="home-sign-up" /> : undefined}
      testID="home-upcoming-none"
    />
  );
  const homeworkRows = (inset?: number) =>
    upcoming.length === 0 ? (
      <ListRow
        title={dict.student.submissions.allDone}
        titleLines={2}
        inset={inset}
        divider={false}
        // It stands where the homework was, and was pressed for it (Вера, round 8).
        chevron
        onPress={openHomeworks}
        testID="home-upcoming-empty"
      />
    ) : (
      upcoming.map((homework, index) => (
        <HomeworkCard
          key={homework.id}
          homework={homework}
          aiMode={aiMode}
          nowMs={now}
          news={news.get(homework.id)}
          onOpen={openHomework}
          divider={more !== null || index < upcoming.length - 1}
          inset={inset}
          testID={`home-upcoming-card-${homework.id}`}
        />
      ))
    );
  const allHomeworks = (inset?: number) =>
    more ? (
      <>
        {/* A row of its own: in one row with «Все ДЗ» the red words did not say which of the two it leads to (Илья, round 10). */}
        {more.overdue > 0 ? (
          <ListRow
            title={format(dict.student.upcoming.overdueCount, { n: more.overdue })}
            titleColor="redText"
            chevron
            inset={inset}
            onPress={() => {
              askForOverdue();
              openHomeworks();
            }}
            testID="home-upcoming-overdue"
          />
        ) : null}
        <ListRow title={dict.student.upcoming.all} chevron divider={false} inset={inset} onPress={openHomeworks} testID="home-upcoming-all" />
      </>
    ) : null;

  const streakFailure = isLoadFailed(streak) ? (
    <Notice
      tone="error"
      text={m.student.home.streakFailed}
      action={<TextButton label={dict.common.retry} tone="danger" onPress={() => void streak.refetch()} testID="home-streak-retry" />}
      testID="home-streak-error"
    />
  ) : null;
  const weekCard = streak.data ? <WeekCard streak={streak.data} today={streakToday} flame={flame} testID="home-streak" /> : streakFailure;
  // A phone alone: the panel of a tablet is high.
  const topics = progress.data?.topics ?? NO_TOPICS;
  const few = theme.tablet || allTopics ? { shown: topics, hidden: 0 } : shownTopics(topics, assignments, now);
  const progressCard = progress.data ? (
    <ProgressCard topics={few.shown} total={countedTotal(topics)} hidden={few.hidden} onShowAll={() => setAllTopics(true)} onOpenTopic={topicSheet.open} testID="home-progress" />
  ) : isLoadFailed(progress) ? (
    <Notice
      tone="error"
      text={errorText(progress.error, m.common.errors.generic)}
      action={<TextButton label={dict.common.retry} tone="danger" onPress={() => void progress.refetch()} testID="home-progress-retry" />}
      testID="home-progress-error"
    />
  ) : null;
  const marks = unmarked ? (
    <IgniteCard text={flame.igniteToday} testID="home-ignite" />
  ) : (
    <>
      {weekCard}
      {progressCard}
    </>
  );
  const refreshFailure = staleDataFailure([homeworks]);
  const refreshError = refreshFailure ? <RefreshError error={refreshFailure.error} testID="home-refresh-error" /> : null;

  // A tablet keeps one width from the first frame: a header that jumps when the data comes is worse than a wide skeleton.
  const wide = theme.tablet ? 'full' : undefined;
  const page =
    isLoadFailed(homeworks) && !homeworks.data ? (
      <Screen testID="student-home-screen" header={header} maxWidth={wide} refreshing={refreshing} onRefresh={refresh}>
        {/* No «На главную» here: this is the home screen. «Попробовать снова» re-reads everything. */}
        <LoadFailure
          query={{
            isError: homeworks.isError,
            error: homeworks.error,
            failureReason: homeworks.failureReason,
            fetchStatus: homeworks.fetchStatus,
            errorUpdatedAt: homeworks.errorUpdatedAt,
            refetch: refresh,
          }}
          testID="home-error"
        />
      </Screen>
    ) : !settled ? (
      <Screen testID="student-home-screen" header={header} maxWidth={wide}>
        <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="student-home-skeleton" />
      </Screen>
    ) : theme.tablet ? (
      // Tablet (design §1 rule 7): the next lesson and the homeworks on the left, the week and the topics on the
      // right, both panels down to the dock. The month of the old tablet home is gone: «Расписание» owns it.
      <Screen testID="student-home-screen" header={header} scroll={false} maxWidth="full">
        {refreshError}
        {starter ? (
          <Panels>
            <Panel refreshing={refreshing} onRefresh={refresh} contentStyle={styles.panel} testID="home-starter-panel">
              {nextUp}
              {starterCard}
            </Panel>
          </Panels>
        ) : (
          <Panels>
            <Panel refreshing={refreshing} onRefresh={refresh} contentStyle={styles.panel} testID="home-left-panel">
              {nextUp}
              {assignments.length === 0 ? (
                homeworksEmpty
              ) : (
                <View accessibilityLabel={dict.student.upcoming.title} testID="home-upcoming">
                  {homeworkRows(0)}
                  {allHomeworks(0)}
                </View>
              )}
            </Panel>
            <Panel contentStyle={styles.panel} testID="home-right-panel">
              {marks}
            </Panel>
          </Panels>
        )}
      </Screen>
    ) : (
      <Screen testID="student-home-screen" header={header} refreshing={refreshing} onRefresh={refresh}>
        {refreshError}
        {nextUp}
        {starter ? (
          starterCard
        ) : (
          <>
            {assignments.length === 0 ? (
              homeworksEmpty
            ) : (
              <ListCard accessibilityLabel={dict.student.upcoming.title} testID="home-upcoming">
                {homeworkRows()}
                {allHomeworks()}
              </ListCard>
            )}
            {marks}
          </>
        )}
      </Screen>
    );

  return (
    <>
      {page}
      {/* Beside the page and not in it: a tablet that is split has another page, and a window open over the old one was gone with it. */}
      {lessonSheet.sheet}
      {topicSheet.sheet}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  panel: { gap: t.space.block },
}));
