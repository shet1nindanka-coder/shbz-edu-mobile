import { View } from 'react-native';

import type { ActiveLessonDto } from '@/api/types';
import { useCountdown } from '@/components/retry-wait';
import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { leadersLabel, lessonTimeFact } from './sync-model';

export type LessonSummaryBarProps = {
  lesson: Pick<ActiveLessonDto, 'startsAt' | 'endsAt' | 'teacherNames'>;
  /** Server-corrected now. */
  nowMs: number;
  /** `serverClockOffset`: the time left is counted on the device's clock. */
  serverOffsetMs: number;
  /** Closed items of the main part, and how many it has. */
  closedMain: number;
  mainTotal: number;
  /** The lesson has an extra part: «Все номера закрыты» would be wrong while it is there. */
  hasExtra: boolean;
};

/**
 * The line above the numbers of a lesson that is on (93-sync-student §2.9 items 4, 6; §3.8 S2): its time —
 * «Идёт до 11:18 · ещё 52 мин», or «10:30–11:18» before the start and during the late hand-in, when the line of the phase over it
 * names the moment that matters — on the left, «1/3» on the
 * right, and once the main part is closed the site's «Все номера закрыты: 3 из 3.» in its place — «Основные номера…» while
 * there is an extra part; it goes under the time when both do not fit. The header names the lesson, so the leaders are said to
 * a screen reader here. The owner leaves it out when the lesson has no items.
 *
 * The time left stood on the card of the number with a clock and was read as the time for that number (testers, 26.12.2026).
 */
export function LessonSummaryBar({ lesson, nowMs, serverOffsetMs, closedMain, mainTotal, hasExtra }: LessonSummaryBarProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const time = lessonTimeFact(lesson, nowMs, locale, zone, t);
  const endsAt = Date.parse(lesson.endsAt);
  const running = nowMs >= Date.parse(lesson.startsAt) && nowMs < endsAt;
  const minutesLeft = Math.ceil((endsAt - nowMs) / 60_000);
  const leftSpoken = !running
    ? null
    : endsAt - nowMs < 60_000
      ? m.studentWork.lesson.remainingLessThanMinute
      : plural(locale, minutesLeft, m.studentWork.lesson.remainingMinuteForms);
  const leaders = leadersLabel(lesson.teacherNames, t);
  const mainClosed = mainTotal > 0 && closedMain >= mainTotal;
  const progress = mainClosed
    ? format(hasExtra ? dict.student.lessonView.summaryDoneMain : dict.student.lessonView.summaryDone, { closed: closedMain, total: mainTotal })
    : format(m.common.numbers.doneOf, { done: closedMain, total: mainTotal });
  const progressSpoken = mainClosed ? progress : format(m.studentWork.lesson.closedOf, { closed: closedMain, total: mainTotal });
  return (
    <View
      accessible
      accessibilityLabel={[time, leftSpoken, leaders, progressSpoken].filter(Boolean).join('. ')}
      style={styles.bar}
      testID="lesson-summary"
    >
      <Text variant="smallStrong" color="label" tabular testID="lesson-summary-time">
        {time}
        {running ? <LessonTimeLeft endsAtDeviceMs={endsAt - serverOffsetMs} /> : null}
      </Text>
      <Text variant="small" color="textMuted" tabular testID="lesson-summary-progress">
        {progress}
      </Text>
    </View>
  );
}

/** « · ещё 52 мин» of the line: it owns the one-second tick, so the line around it does not re-render every second. */
function LessonTimeLeft({ endsAtDeviceMs }: { endsAtDeviceMs: number }) {
  const { dict, m } = useI18n();
  const t = m.studentWork.lesson;
  const seconds = useCountdown(endsAtDeviceMs);
  const time = seconds >= 60 ? format(dict.planner.common.minutesShort, { n: Math.ceil(seconds / 60) }) : t.lessThanMinuteShort;
  return (
    <Text variant="small" color="textMuted" tabular testID="lesson-time-left">
      {`\u00a0· ${keepTogether(format(t.left, { time }))}`}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.xxs },
}));
