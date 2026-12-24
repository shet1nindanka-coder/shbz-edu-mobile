import { View } from 'react-native';

import type { GetLessonResponse, UpcomingLessonDto } from '@/api/types';
import { useCountdown, useWaitText } from '@/components/retry-wait';
import { keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { LESSON_OPEN_BEFORE_MS } from '@/domain/lesson-status';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { useServerNow } from '@/services/clock';
import { makeStyles } from '@/theme';
import { Button, Card, Icon, Spinner, Text } from '@/ui';

import { joinFacts, topicsBeyondTitle } from '../study/schedule-model';
import { secondsUntil } from './logic';
import { leadersLabel, nextLessonLine } from './sync-model';

/** The countdown appears in the last hour before the lesson starts. */
const COUNTDOWN_WINDOW_SECONDS = 60 * 60;

export type LessonWaitingProps = {
  upcoming: UpcomingLessonDto | null;
  /** The student asked to join an open lesson that is on; the teacher has not answered yet (91 §2.2 item 4). */
  pendingJoinRequest: GetLessonResponse['pendingJoinRequest'];
  /** `serverClockOffset` of the response that carried `upcoming`. */
  serverOffsetMs: number;
};

/**
 * The «Занятие» tab while no lesson is open (93-sync-student §2.9 items 1 – 3, §3.8 S2; the text diet of
 * docs/design/glass-over-paper.md §1a). Waiting: one card — «Следующее занятие — завтра, 16:00» (device
 * zone), «Математика · ведёт Анна Петрова» (the name without the day above it is one word), its topics unless the name says them,
 * and in the last hour a countdown to its START: under «сегодня, 17:40» a figure is read as the time left until 17:40, and
 * «Обзор» and «Расписание» say the same one. The tab opens the lesson by itself 5 minutes earlier (the Hint says so).
 * No lesson: «Сейчас занятия нет» and one line. Both lead to «Расписание». A request to join a lesson that is
 * on shows «Ждём ответа учителя» with the site's one sentence instead.
 */
export function LessonWaiting({ upcoming, pendingJoinRequest, serverOffsetMs }: LessonWaitingProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const { dict, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const nowMs = useServerNow(serverOffsetMs, 15_000);

  if (pendingJoinRequest) {
    return (
      <Card style={styles.card} testID="lesson-join-pending">
        <View style={styles.row}>
          <Spinner size={14} />
          <Text variant="sectionTitle" accessibilityRole="header" style={styles.grow}>
            {t.joinPendingTitle}
          </Text>
        </View>
        <Text variant="small" color="textMuted" testID="lesson-join-pending-text">
          {format(t.joinPending, { title: pendingJoinRequest.title })}
        </Text>
      </Card>
    );
  }

  const schedule = (
    <Button
      label={t.openSchedule}
      variant="outline"
      size="sm"
      rightIcon="chevronRight"
      onPress={() => navigation.open({ screen: 'student.deadlines' })}
      style={styles.schedule}
      testID="lesson-open-schedule"
    />
  );

  if (!upcoming) {
    return (
      <Card style={styles.card} testID="lesson-waiting">
        <Text variant="sectionTitle" accessibilityRole="header">
          {t.noLessonTitle}
        </Text>
        <Text variant="small" color="textMuted" testID="lesson-no-upcoming">
          {t.noUpcoming}
        </Text>
        {schedule}
      </Card>
    );
  }

  const startsInSeconds = secondsUntil(upcoming.startsAt, nowMs);
  const line = nextLessonLine(upcoming.startsAt, nowMs, locale, zone, t);
  const topicTitles = topicsBeyondTitle(upcoming.nameNearTime, upcoming.topicTitles);
  const topics =
    topicTitles.length > 0
      ? format(topicTitles.length > 1 ? dict.schedule.nextUp.topicsMany : dict.schedule.nextUp.topicOne, { topics: topicTitles.join(', ') })
      : null;
  const leaders = leadersLabel(upcoming.teacherNames, t);
  // «ведёт» does not stay behind without the name.
  const leadersHeld = leaders && (upcoming.teacherNames.length === 1 ? keepTogether(leaders) : keepNames(leaders, upcoming.teacherNames));

  return (
    <Card style={styles.card} testID="lesson-waiting">
      <View accessible accessibilityLabel={[line, upcoming.nameNearTime, leaders, topics].filter(Boolean).join('. ')} style={styles.texts} testID="lesson-upcoming">
        <Text variant="sectionTitle" accessibilityRole="header" testID="lesson-waiting-text">
          {keepTimes(line)}
        </Text>
        <Text variant="small" color="textMuted" numberOfLines={2} testID="lesson-upcoming-title">
          {joinFacts([keepTimes(upcoming.nameNearTime), leadersHeld])}
        </Text>
        {topics ? (
          <Text variant="small" color="label" testID="lesson-upcoming-topics">
            {topics}
          </Text>
        ) : null}
      </View>
      {startsInSeconds <= COUNTDOWN_WINDOW_SECONDS ? <StartCountdown startsAtDeviceMs={Date.parse(upcoming.startsAt) - serverOffsetMs} /> : null}
      <Hint>
        <Text variant="hint">{format(t.opensBefore, { minutes: LESSON_OPEN_BEFORE_MS / 60_000 })}</Text>
      </Hint>
      {schedule}
    </Card>
  );
}

/** «через 2 минуты» — ticks every second, so it lives in its own component. */
function StartCountdown({ startsAtDeviceMs }: { startsAtDeviceMs: number }) {
  const styles = useStyles();
  const { m } = useI18n();
  const waitText = useWaitText();
  const seconds = useCountdown(startsAtDeviceMs);
  const text =
    seconds > 0
      ? format(m.studentWork.lesson.startsIn, { time: waitText.time(seconds) })
      : m.studentWork.lesson.startsSoon;
  return (
    <View style={styles.countdown} accessible accessibilityRole="timer" accessibilityLabel={text} testID="lesson-countdown">
      {seconds > 0 ? <Icon name="clock" size={16} color="accentSolid" /> : <Spinner size={14} />}
      <Text variant="smallStrong" color="accentSolid" tabular numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm },
  texts: { gap: t.space.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  grow: { flex: 1, minWidth: 0 },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  schedule: { alignSelf: 'flex-start', marginTop: t.space.xs },
}));
