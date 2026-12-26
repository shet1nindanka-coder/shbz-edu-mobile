import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { useScheduleChangeRefresh } from '@/components/schedule-refresh';
import { LoadFailure, isLoadFailed } from '@/components/load-failure';
import { deadlineCaption } from '@/domain/deadline-caption';
import { homeworkDaysLeft } from '@/domain/homework-deadline';
import { correctedNow } from '@/domain/server-clock';
import { showStudentStarter } from '@/domain/student-starter';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation, useRefetchOnFocus } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { ShellAppBar, useNewHomeworkIds, useStreakToday, useStudentStreak } from '@/screens/shell';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { ListCard, ListRow, LoadingState, Notice, Panel, Panels, Screen, Text, TextButton } from '@/ui';

import { moreHomeworks, selectUpcoming, toDeadlineItems, type DeadlineItem } from './study/deadline-model';
import { ProgressCard } from './study/progress-card';
import { RefreshError, staleDataFailure } from './study/refresh-error';
import { countUpcomingOpenLessons, splitStudentSchedule } from './study/schedule-model';
import { ScheduleNextUp } from './study/schedule-next-up';
import { StarterCard } from './study/starter-card';
import { WeekCard } from './study/week-card';
import { HomeworkStateCaption } from './work/homework-state-caption';

/** The clock of the next-up card (site `TICK_MS`): «Перейти к занятию» appears without a refetch. */
const TICK_MS = 20_000;

/**
 * `student.home` — «Обзор» (93-sync-student S1; layout: docs/design/glass-over-paper.md, the text diet of §1a).
 * From the top: the next lesson (the one after it within a week under a hairline); then either «С чего
 * начать» for a newcomer — no homework, no marks, no streak — or the nearest homeworks as rows (a title, the
 * deadline, «1/3»; what is to be handed in next stands first, the overdue ones last), «Все ДЗ» with the number of
 * overdue ones when not every homework fits, the week and «Мой прогресс» by topic. Nothing stands above a card (98 §3.7): the
 * lesson and the homeworks explain themselves, the week and the progress have their titles inside.
 *
 * Reads the light deadline list, the shell's streak query, the shared schedule cache and the progress topics.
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
  const newIds = useNewHomeworkIds();
  const streak = useStudentStreak();
  // The same day the streak is counted on everywhere in the shell.
  const streakToday = useStreakToday();
  const { refreshing, refresh } = usePullRefresh([deadlines, streak, schedule, progress]);
  useRefetchOnFocus([deadlines, streak, schedule, progress]);
  useScheduleChangeRefresh(schedule.data?.lessons, schedule.data?.serverNow, schedule.refetch);

  const deviceNow = useNowTick(TICK_MS);
  const now = schedule.data
    ? correctedNow(schedule.data.serverNow, schedule.dataUpdatedAt, deviceNow)
    : correctedNow(deadlines.data?.serverNow, deadlines.dataUpdatedAt, deviceNow);
  const items = useMemo(() => (deadlines.data ? toDeadlineItems(deadlines.data.items, locale) : null), [deadlines.data, locale]);
  const upcoming = items ? selectUpcoming(items, now) : null;
  const more = items ? moreHomeworks(items, now) : null;
  const lessons = useMemo(() => schedule.data?.lessons ?? [], [schedule.data]);
  const own = useMemo(() => splitStudentSchedule(lessons).own, [lessons]);

  const firstName = user.name.trim().split(/\s+/)[0] ?? '';
  const title = firstName ? format(m.student.home.greeting, { name: firstName }) : m.student.home.greetingNoName;
  const header = <ShellAppBar title={title} />;

  // A newcomer — no homework, no marks, no streak — gets the next step instead of zeros (owner, 09.12.2026).
  // Decided once all three reads have answered, so the page does not switch under the eye.
  const starter =
    deadlines.data && progress.data && streak.data
      ? showStudentStarter({
          homeworkCount: deadlines.data.items.length,
          progressTopicCount: progress.data.topics.length,
          currentStreak: streak.data.currentStreak,
          solvedThisWeek: streak.data.solvedThisWeek,
        })
      : false;
  const settled = Boolean(deadlines.data) && !progress.isPending && !streak.isPending;

  const openLesson = () => navigation.open({ screen: 'student.lesson' });
  const openHomework = (item: DeadlineItem) => navigation.open({ screen: 'student.homework', assignmentId: item.assignmentId });

  const nextUp = <ScheduleNextUp variant="lesson" lessons={own} now={now} onEnterLesson={openLesson} onOpenLesson={(lesson) => navigation.open({ screen: 'student.deadlines', lesson: lesson.id })} />;
  const starterCard = (
    <StarterCard
      openLessonCount={countUpcomingOpenLessons(lessons)}
      onOpenSchedule={() => navigation.open({ screen: 'student.deadlines' })}
      onOpenTheory={() => navigation.open({ screen: 'student.theory' })}
      testID="home-starter"
    />
  );

  const homeworkRows = (inset?: number) =>
    !upcoming ? null : upcoming.length === 0 ? (
      // «Пока нет назначенных ДЗ» is for one who has never had any; who has done them all is told so, as in «дз».
      <ListRow
        title={items?.length ? dict.student.submissions.allDone : dict.student.upcoming.empty}
        titleLines={2}
        inset={inset}
        testID="home-upcoming-empty"
      />
    ) : (
      upcoming.map((item, index) => {
        const done = item.status === 'DONE';
        const caption = deadlineCaption(item.deadlineAt, done, now, locale, m.common.deadline, zone);
        const left = homeworkDaysLeft(new Date(item.deadlineAt), new Date(now), zone, done);
        const leftText = !left
          ? null
          : left.days === 0
            ? dict.student.daysLeft.today
            : format(plural(locale, left.days, dict.student.daysLeft.forms), { n: left.days });
        const figure = format(m.common.numbers.doneOf, { done: item.solvedNumbers, total: item.totalNumbers });
        const tone = caption.attention ? 'attention' : caption.urgent ? 'warning' : 'muted';
        const isNew = newIds.has(item.assignmentId);
        const spoken = isNew ? `${m.studentWork.list.isNew}, ${caption.text}` : caption.text;
        const label = [
          format(m.studentWork.list.rowA11y, { title: item.label, caption: spoken, done: figure }),
          leftText,
          item.mistakesNumbers > 0 ? format(dict.student.deadlineList.withMistakes, { n: item.mistakesNumbers }) : null,
        ]
          .filter(Boolean)
          .join('. ');
        return (
          <ListRow
            key={item.id}
            title={item.label}
            titleLines={3}
            subtitle={caption.text}
            // Overdue is red; a day or less left is the owner's warning yellow (94 R25).
            subtitleTone={tone}
            subtitleNode={isNew ? <HomeworkStateCaption state={m.studentWork.list.isNew} deadline={caption.text} tone={tone} /> : undefined}
            meta={figure}
            divider={more !== null || index < upcoming.length - 1}
            inset={inset}
            onPress={() => openHomework(item)}
            accessibilityLabel={label}
            testID={`home-upcoming-card-${item.id}`}
          />
        );
      })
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
  const weekCard = streak.data ? <WeekCard streak={streak.data} today={streakToday} testID="home-streak" /> : streakFailure;
  const progressCard = progress.data ? (
    <ProgressCard
      topics={progress.data.topics}
      onOpenNumber={(number) => navigation.open({ screen: 'student.number', number })}
      testID="home-progress"
    />
  ) : isLoadFailed(progress) ? (
    <Notice
      tone="error"
      text={errorText(progress.error, m.common.errors.generic)}
      action={<TextButton label={dict.common.retry} tone="danger" onPress={() => void progress.refetch()} testID="home-progress-retry" />}
      testID="home-progress-error"
    />
  ) : null;
  const refreshFailure = staleDataFailure([deadlines]);
  const refreshError = refreshFailure ? <RefreshError error={refreshFailure.error} testID="home-refresh-error" /> : null;

  // A tablet keeps one width from the first frame: a header that jumps when the data comes is worse than a wide skeleton.
  if (isLoadFailed(deadlines) && !deadlines.data) {
    return (
      <Screen testID="student-home-screen" header={header} maxWidth={theme.tablet ? 'full' : undefined} refreshing={refreshing} onRefresh={refresh}>
        {/* No «На главную» here: this is the home screen. «Попробовать снова» re-reads everything. */}
        <LoadFailure
          query={{
            isError: deadlines.isError,
            error: deadlines.error,
            failureReason: deadlines.failureReason,
            fetchStatus: deadlines.fetchStatus,
            errorUpdatedAt: deadlines.errorUpdatedAt,
            refetch: refresh,
          }}
          testID="home-error"
        />
      </Screen>
    );
  }

  if (!settled) {
    return (
      <Screen testID="student-home-screen" header={header} maxWidth={theme.tablet ? 'full' : undefined}>
        <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="student-home-skeleton" />
      </Screen>
    );
  }

  // Tablet (design §1 rule 7): the next lesson and the homeworks on the left, the week and the topics on the
  // right, both panels down to the dock. The month of the old tablet home is gone: «Расписание» owns it.
  if (theme.tablet) {
    return (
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
    );
  }

  return (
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
}

const useStyles = makeStyles((t) => ({
  panel: { gap: t.space.block },
}));
