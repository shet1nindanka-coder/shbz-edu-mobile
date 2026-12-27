import { useQuery } from '@tanstack/react-query';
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
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { ShellAppBar, useHomeworkNews, useStreakToday, useStudentStreak } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { ListCard, ListRow, LoadingState, Notice, Panel, Panels, Screen, Text, TextButton } from '@/ui';

import { upcomingHomeworks } from './study/home-model';
import { ProgressCard } from './study/progress-card';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { asOfNow, countUpcomingOpenLessons, splitStudentSchedule } from './study/schedule-model';
import { ScheduleNextUp } from './study/schedule-next-up';
import { ScheduleRequests } from './study/schedule-requests';
import { StarterCard } from './study/starter-card';
import { useLessonSheet } from './study/use-lesson-sheet';
import { useTopicSheet } from './study/use-topic-sheet';
import { WeekCard } from './study/week-card';
import { HomeworkCard } from './work/homework-card';

/** The clock of the next-up card (site `TICK_MS`): «Перейти к занятию» appears without a refetch. */
const TICK_MS = 20_000;

const NO_TOPICS: readonly StudentProgressTopicDto[] = [];

/**
 * `student.home` — «Обзор» (93-sync-student S1; layout: docs/design/glass-over-paper.md, the text diet of §1a).
 * From the top: the lessons he has asked to be let into, while the teacher has not answered; the next lesson (the one after it
 * within a week under a hairline) — a press on either opens the lesson's window over this page; then either «С чего
 * начать» for a newcomer — no homework, no marks, no streak — or the nearest homeworks, the very rows of «дз» (`HomeworkCard`:
 * «фото не отправлено · до вторника», «Проверяется…», «1/3»; what is to be handed in next stands first, the overdue ones last),
 * «Все ДЗ» with the number of overdue ones when not every homework fits, the week and «Мой прогресс» by topic. Nothing stands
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
  const { dict, m, zone } = useI18n();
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
  const news = useHomeworkNews();
  const streak = useStudentStreak();
  // The same day the streak is counted on everywhere in the shell.
  const streakToday = useStreakToday();
  const { refreshing, refresh } = usePullRefresh([homeworks, deadlines, streak, schedule, progress]);
  useRefetchOnFocus([homeworks, deadlines, streak, schedule, progress]);
  useScheduleChangeRefresh(schedule.data?.lessons, schedule.data?.serverNow, schedule.refetch);

  const assignments = homeworks.data?.assignments ?? [];
  const { upcoming, more } = upcomingHomeworks(assignments, now);
  // As the clock has them: without a connection a lesson that is over went on being «Идёт сейчас».
  const lessons = asOfNow(schedule.data?.lessons ?? [], now);
  const { own } = splitStudentSchedule(lessons);

  const firstName = user.name.trim().split(/\s+/)[0] ?? '';
  const title = firstName ? format(m.student.home.greeting, { name: firstName }) : m.student.home.greetingNoName;
  const header = <ShellAppBar title={title} />;

  // A newcomer — no homework, no marks, no streak — gets the next step instead of zeros (owner, 09.12.2026).
  // Decided once all three reads have answered, so the page does not switch under the eye.
  const starter =
    homeworks.data && progress.data && streak.data
      ? showStudentStarter({
          homeworkCount: assignments.length,
          progressTopicCount: progress.data.topics.length,
          currentStreak: streak.data.currentStreak,
          solvedThisWeek: streak.data.solvedThisWeek,
        })
      : false;
  const settled = Boolean(homeworks.data) && !progress.isPending && !streak.isPending;

  const openLesson = () => navigation.open({ screen: 'student.lesson' });
  const openHomework = (homework: HomeworkSummaryDto) => navigation.open({ screen: 'student.homework', assignmentId: homework.id });

  const showLesson = (lesson: ScheduleLessonDto) => lessonSheet.open(lesson.id);
  const nextUp = (
    <>
      <ScheduleRequests lessons={lessons} now={now} onOpenLesson={showLesson} />
      <ScheduleNextUp variant="lesson" lessons={own} now={now} onEnterLesson={openLesson} onOpenLesson={showLesson} />
    </>
  );
  const openLessonCount = countUpcomingOpenLessons(lessons);
  const hasLesson = pickNextLesson(own, now) !== null;
  const starterCard = (
    <StarterCard
      openLessonCount={openLessonCount}
      hasLesson={hasLesson}
      // Today: the calendar keeps the day that was picked in it, and «Открыть расписание» showed an empty 13 December (Вера).
      onOpenSchedule={() => navigation.open(openLessonCount > 0 && !hasLesson ? { screen: 'student.deadlines', signUp: true } : { screen: 'student.deadlines', day: zonedDayKey(now, zone), top: true })}
      onOpenTheory={() => navigation.open({ screen: 'student.theory' })}
      testID="home-starter"
    />
  );

  const homeworkRows = (inset?: number) =>
    upcoming.length === 0 ? (
      // «Пока нет назначенных ДЗ» is for one who has never had any; who has done them all is told so, as in «дз».
      <ListRow
        title={assignments.length > 0 ? dict.student.submissions.allDone : dict.student.upcoming.empty}
        titleLines={2}
        inset={inset}
        divider={false}
        testID="home-upcoming-empty"
      />
    ) : (
      upcoming.map((homework, index) => (
        <HomeworkCard
          key={homework.id}
          homework={homework}
          nowMs={now}
          news={news.get(homework.id)}
          onOpen={openHomework}
          divider={more !== null || index < upcoming.length - 1}
          inset={inset}
          testID={`home-upcoming-card-${homework.id}`}
        />
      ))
    );
  const overdueText = more && more.overdue > 0 ? format(dict.student.upcoming.overdueCount, { n: more.overdue }) : null;
  const allHomeworks = (inset?: number) =>
    more ? (
      <ListRow
        title={dict.student.upcoming.all}
        right={
          overdueText ? (
            <Text variant="small" color="redText" numberOfLines={1}>
              {overdueText}
            </Text>
          ) : undefined
        }
        divider={false}
        inset={inset}
        onPress={() => navigation.open({ screen: 'student.homeworks' })}
        accessibilityLabel={[dict.student.upcoming.all, overdueText].filter(Boolean).join('. ')}
        testID="home-upcoming-all"
      />
    ) : null;

  const streakFailure = isLoadFailed(streak) ? (
    <Notice
      tone="error"
      text={m.student.home.streakFailed}
      action={<TextButton label={dict.common.retry} tone="danger" onPress={() => void streak.refetch()} testID="home-streak-retry" />}
      testID="home-streak-error"
    />
  ) : null;
  const weekCard = streak.data ? <WeekCard streak={streak.data} today={streakToday} hasHomework={upcoming.length > 0} testID="home-streak" /> : streakFailure;
  const progressCard = progress.data ? (
    <ProgressCard topics={progress.data.topics} onOpenTopic={topicSheet.open} testID="home-progress" />
  ) : isLoadFailed(progress) ? (
    <Notice
      tone="error"
      text={errorText(progress.error, m.common.errors.generic)}
      action={<TextButton label={dict.common.retry} tone="danger" onPress={() => void progress.refetch()} testID="home-progress-retry" />}
      testID="home-progress-error"
    />
  ) : null;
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
              <View accessibilityLabel={dict.student.upcoming.title} testID="home-upcoming">
                {homeworkRows(0)}
                {allHomeworks(0)}
              </View>
            </Panel>
            <Panel contentStyle={styles.panel} testID="home-right-panel">
              {weekCard}
              {progressCard}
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
            <ListCard accessibilityLabel={dict.student.upcoming.title} testID="home-upcoming">
              {homeworkRows()}
              {allHomeworks()}
            </ListCard>
            {weekCard}
            {progressCard}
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
