import { View } from 'react-native';

import type { GetLessonResponse, UpcomingLessonDto } from '@/api/types';
import { useCountdown, useWaitText } from '@/components/retry-wait';
import { formatInZone } from '@/domain/dates';
import { LESSON_OPEN_BEFORE_MS, lessonOpensAt } from '@/domain/lesson-status';
import { dayOffset } from '@/domain/schedule-view';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { useServerNow } from '@/services/clock';
import { makeStyles } from '@/theme';
import { Card, Icon, Spinner, Text } from '@/ui';

import { secondsUntil } from './logic';

/** The countdown appears in the last hour before the lesson opens. */
const COUNTDOWN_WINDOW_SECONDS = 60 * 60;

export type LessonWaitingProps = {
  upcoming: UpcomingLessonDto | null;
  /** The student asked to join an open lesson that is on; the teacher has not answered yet (91 §2.2 item 4). */
  pendingJoinRequest: GetLessonResponse['pendingJoinRequest'];
  /** `serverClockOffset` of the response that carried `upcoming`. */
  serverOffsetMs: number;
};

/**
 * The «Урок» tab while no lesson is open (docs/spec/03-student-homework-lesson.md §1 L1; 91 §2.2; the text
 * diet of docs/design/glass-over-paper.md §1a): one line — «Сейчас урока нет» — and when the next one
 * starts: «завтра, 16:00» (device zone), a countdown to the moment it opens (5 minutes before the start) in
 * the last hour. The screen switches to the lesson by itself then; the site's sentence about it is kept
 * for screen readers only. A request to join a lesson that is on shows «Ждём ответа учителя» instead.
 */
export function LessonWaiting({ upcoming, pendingJoinRequest, serverOffsetMs }: LessonWaitingProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const nowMs = useServerNow(serverOffsetMs, 15_000);
  const opensAt = upcoming ? lessonOpensAt(upcoming.startsAt) : null;
  const opensInSeconds = opensAt ? secondsUntil(opensAt.toISOString(), nowMs) : null;
  const when = (() => {
    if (!upcoming) return null;
    const time = formatInZone(upcoming.startsAt, 'time', locale, zone) ?? '';
    const offset = dayOffset(new Date(upcoming.startsAt), new Date(nowMs), zone);
    if (offset <= 0) return format(m.common.deadline.today, { time });
    if (offset === 1) return format(m.common.deadline.tomorrow, { time });
    return format(dict.student.notifications.dateTime, { date: formatInZone(upcoming.startsAt, 'dayMonth', locale, zone) ?? '', time });
  })();

  if (pendingJoinRequest) {
    return (
      <View style={styles.wrap} testID="lesson-join-pending">
        <Card style={styles.card}>
          <View style={styles.when}>
            <Spinner size={14} />
            <Text variant="sectionTitle" accessibilityRole="header" style={styles.whenText}>
              {t.joinPendingTitle}
            </Text>
          </View>
          <Text variant="small" color="textMuted" testID="lesson-join-pending-text">
            {format(t.joinPending, { title: pendingJoinRequest.title })}
          </Text>
          <Hint>
            <Text variant="small" color="textMuted">
              {t.autoRefresh}
            </Text>
          </Hint>
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.wrap} testID="lesson-waiting">
      <Card style={styles.card}>
        <Text variant="sectionTitle" accessibilityRole="header" accessibilityHint={upcoming ? undefined : t.noUpcoming}>
          {t.noLessonTitle}
        </Text>

        {upcoming && when ? (
          opensAt && opensInSeconds !== null && opensInSeconds <= COUNTDOWN_WINDOW_SECONDS ? (
            <StartCountdown startsAtDeviceMs={opensAt.getTime() - serverOffsetMs} />
          ) : (
            <View
              accessible
              // SYNC-TODO(student): «сегодня / завтра, {time}» (`nextLessonToday` / `nextLessonTomorrow`, 93-sync-student §2.9).
              accessibilityLabel={[
                format(t.nextLesson, { date: formatInZone(upcoming.startsAt, 'dateTime', locale, zone) ?? '' }),
                format(t.opensBefore, { minutes: LESSON_OPEN_BEFORE_MS / 60_000 }),
              ].join(' ')}
              style={styles.when}
              testID="lesson-upcoming"
            >
              <Icon name="calendarDays" size={16} color="textMuted" />
              <Text variant="small" color="textMuted" tabular style={styles.whenText} testID="lesson-waiting-text">
                {when}
              </Text>
            </View>
          )
        ) : null}
      </Card>
    </View>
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
    <View style={styles.when} accessible accessibilityRole="timer" accessibilityLabel={text} testID="lesson-countdown">
      {seconds > 0 ? <Icon name="clock" size={16} color="accentSolid" /> : <Spinner size={14} />}
      <Text variant="smallStrong" color="accentSolid" tabular style={styles.whenText}>
        {text}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space.lg },
  card: { gap: t.space.sm },
  when: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  whenText: { flexShrink: 1, minWidth: 0 },
}));
