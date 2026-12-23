import { View } from 'react-native';

import type { ActiveLessonDto } from '@/api/types';
import { useCountdown } from '@/components/retry-wait';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Icon, Text } from '@/ui';

import { leadersLabel, lessonTimeFact } from './sync-model';

export type LessonSummaryBarProps = {
  lesson: Pick<ActiveLessonDto, 'startsAt' | 'endsAt' | 'teacherNames'>;
  /** Server-corrected now. */
  nowMs: number;
  /** Closed items of the main part, and how many it has. */
  closedMain: number;
  mainTotal: number;
  /** The lesson has an extra part: «Все номера закрыты» would be wrong while it is there. */
  hasExtra: boolean;
};

/**
 * The line above the numbers of a lesson that is on (93-sync-student §2.9 items 4, 6; §3.8 S2): its time —
 * «Идёт до 11:18», or «10:30–11:18» before the start and during the late hand-in — on the left, «1/3» on the
 * right, and once the main part is closed the site's «Все номера закрыты: 3 из 3.» in its place — «Основные номера…» while
 * there is an extra part. The header names the lesson, so the leaders are said to a screen reader here. The
 * owner leaves it out when the lesson has no items.
 */
export function LessonSummaryBar({ lesson, nowMs, closedMain, mainTotal, hasExtra }: LessonSummaryBarProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const time = lessonTimeFact(lesson, nowMs, locale, zone, t);
  const leaders = leadersLabel(lesson.teacherNames, t);
  const mainClosed = mainTotal > 0 && closedMain >= mainTotal;
  const progress = mainClosed
    ? format(hasExtra ? dict.student.lessonView.summaryDoneMain : dict.student.lessonView.summaryDone, { closed: closedMain, total: mainTotal })
    : format(m.common.numbers.doneOf, { done: closedMain, total: mainTotal });
  const progressSpoken = mainClosed ? progress : format(m.studentWork.lesson.closedOf, { closed: closedMain, total: mainTotal });
  return (
    <View
      accessible
      accessibilityLabel={[time, leaders, progressSpoken].filter(Boolean).join('. ')}
      style={styles.bar}
      testID="lesson-summary"
    >
      <Text variant="smallStrong" color="label" tabular numberOfLines={1} style={styles.time} testID="lesson-summary-time">
        {time}
      </Text>
      <Text variant="small" color="textMuted" tabular align="right" style={styles.progress} testID="lesson-summary-progress">
        {progress}
      </Text>
    </View>
  );
}

export type LessonTimeLeftProps = {
  /** The end it counts to on the DEVICE clock (epoch ms): `endsAt` (or `closesAt` after the end) − `serverClockOffset`. */
  endsAtDeviceMs: number;
};

/**
 * «52 мин» next to a clock — the time left until the scheduled end of the lesson, beside the number of the
 * current problem (03 §1 L2 "Mobile translation"; the site shows no timer). A screen reader hears the whole
 * phrase, «Осталось 52 минуты». It owns the one-second tick, so the card around it does not re-render
 * every second.
 */
export function LessonTimeLeft({ endsAtDeviceMs }: LessonTimeLeftProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const t = m.studentWork.lesson;
  const seconds = useCountdown(endsAtDeviceMs);
  const minutes = Math.ceil(seconds / 60);
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={seconds >= 60 ? plural(locale, minutes, t.remainingMinuteForms) : t.remainingLessThanMinute}
      style={styles.row}
      testID="lesson-time-left"
    >
      <Icon name="clock" size={16} color="textMuted" />
      <Text variant="small" color="textMuted" tabular numberOfLines={1}>
        {seconds >= 60 ? format(dict.planner.common.minutesShort, { n: minutes }) : t.lessThanMinuteShort}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, flexShrink: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  time: { flexShrink: 0 },
  progress: { flexShrink: 1 },
}));
