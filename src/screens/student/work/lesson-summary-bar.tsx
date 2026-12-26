import { View } from 'react-native';

import type { ActiveLessonDto } from '@/api/types';
import { useCountdown } from '@/components/retry-wait';
import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { FactLine, Text } from '@/ui';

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
  /** The same of the extra part; `extraTotal` 0 — the lesson has none. */
  closedExtra: number;
  extraTotal: number;
  /** Handed in, and the mark is the teacher's. */
  withTeacher: number;
  /** Numbers whose solution was sent and has not arrived. */
  notSent: number;
  /** For a moment in place of the line: why the lock of the extra part has not opened. */
  note: string | null;
};

/**
 * The line above the numbers of a lesson that is on (93-sync-student §2.9 items 4, 6; §3.8 S2): its time —
 * «Идёт до 11:18 · ещё 52 мин», or «10:30–11:18» before the start and during the late hand-in, when the line of the phase over it
 * names the moment that matters — on the left, «1/3» on the
 * right («1 у учителя · 1/3» when a number waits for him: «0/6» of one who has handed two in said that he had done nothing), and once the
 * main part is closed the site's «Все номера закрыты: 3 из 3.» in its place — «Основные номера…» while something of an extra part is
 * left; on a phone the sentence has a line of its own. The header names the lesson, so the leaders are said to
 * a screen reader here. A lesson without numbers has its time and nothing else: «до скольких это?» was asked of an empty page (Софья).
 *
 * On a phone the lock of the extra part answers a press here (`note`): a line of its own under the tiles pushed the card down.
 *
 * The time left stood on the card of the number with a clock and was read as the time for that number (testers, 26.12.2026).
 */
export function LessonSummaryBar({ lesson, nowMs, serverOffsetMs, closedMain, mainTotal, closedExtra, extraTotal, withTeacher, notSent, note }: LessonSummaryBarProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lesson;
  const time = lessonTimeFact(lesson, nowMs, locale, zone, { timeRange: t.timeRange, liveUntil: m.studentWork.lesson.liveUntil });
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
  const allClosed = mainClosed && closedExtra >= extraTotal;
  const empty = mainTotal + extraTotal === 0;
  const progress = empty
    ? null
    : allClosed
      ? format(dict.student.lessonView.summaryDone, { closed: closedMain + closedExtra, total: mainTotal + extraTotal })
      : mainClosed
        ? format(dict.student.lessonView.summaryDoneMain, { closed: closedMain, total: mainTotal })
        : format(m.common.numbers.doneOf, { done: closedMain, total: mainTotal });
  const progressSpoken = mainClosed || progress === null ? progress : format(m.studentWork.lesson.closedOf, { closed: closedMain, total: mainTotal });
  const waits = withTeacher > 0 ? format(m.studentWork.lesson.withTeacher, { n: withTeacher }) : null;
  const left = notSent > 0 ? format(m.studentWork.lesson.notSent, { n: notSent }) : null;
  return (
    <View
      accessible
      accessibilityLabel={[time, leftSpoken, leaders, left, waits, progressSpoken].filter(Boolean).join('. ')}
      testID="lesson-summary"
    >
      {/* Under the words of the lock the line keeps its place, one row or two: nothing below it moves. */}
      <View style={[styles.bar, note ? styles.behind : null]}>
        <Text variant="smallStrong" color="label" testID="lesson-summary-time">
          {time}
          {running ? <LessonTimeLeft endsAtDeviceMs={endsAt - serverOffsetMs} /> : null}
        </Text>
        {/* On a phone the sentence has a line of its own from the first one on: «Основные номера закрыты: 5 из 5.» did not fit beside the
            time and «Все номера закрыты: 7 из 7.» did, so the last number moved everything up under the finger. */}
        {/* What has not arrived stands in the place of what waits for the teacher: three facts took a second row, and the tiles went down
            under the finger. A screen reader hears both, and a tablet has the room. */}
        {progress === null ? null : <FactLine facts={[left, left && !theme.tablet ? null : waits, progress]} style={mainClosed && !theme.tablet ? styles.ownLine : null} testID="lesson-summary-progress" />}
      </View>
      {note ? (
        <View style={styles.note}>
          <Text variant="smallStrong" color="label" numberOfLines={1} testID="lesson-extra-locked-line">
            {note}
          </Text>
        </View>
      ) : null}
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
    <Text variant="small" color="textMuted" testID="lesson-time-left">
      {`\u00a0· ${keepTogether(format(t.left, { time }))}`}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  behind: { opacity: 0 },
  ownLine: { width: '100%' },
  note: { position: 'absolute', left: 0, right: 0, top: 0 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.xxs },
}));
