import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import type { ActiveLessonDto } from '@/api/types';
import { WaitingGlyph } from '@/components/numbers';
import { useCountdown } from '@/components/retry-wait';
import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, Text, useTextScale } from '@/ui';

import { figuresBesideTime, type LessonProgress } from './logic';
import { leadersLabel, lessonTimeFact } from './sync-model';

export type LessonSummaryBarProps = {
  lesson: Pick<ActiveLessonDto, 'startsAt' | 'endsAt' | 'teacherNames'>;
  /** Server-corrected now. */
  nowMs: number;
  /** `serverClockOffset`: the time left is counted on the device's clock. */
  serverOffsetMs: number;
  progress: LessonProgress;
  /** Handed in, and the mark is the teacher's. */
  withTeacher: number;
  /** Numbers whose solution was sent and has not arrived. */
  notSent: number;
  /** … and those with shots that were taken and never handed in. */
  kept: number;
  /** For a moment in place of the line: why the lock of the extra part has not opened. */
  note: string | null;
};

/** The check before «2/7». */
const SMALL_CHECK = 14;

/**
 * The line above the numbers of a lesson that is on (93-sync-student §2.9 items 4, 6; §3.8 S2): its time —
 * «Идёт до 11:18 · ещё 52 мин», or «10:30–11:18» before the start and during the late hand-in, when the line of the phase over it
 * names the moment that matters — on the left, «✓ 1/3» on the
 * right («1 у учителя» before it when a number waits for him: «0/6» of one who has handed two in said that he had done nothing), and once
 * everything is counted «Все номера решены» in its place — «Основные номера засчитаны: 5 из 5» while something of an extra part is
 * left; on a phone the sentence has a line of its own. The header names the lesson, so the leaders are said to
 * a screen reader here. A lesson without numbers has its time and nothing else: «до скольких это?» was asked of an empty page (Софья).
 *
 * The figures say what they count without a word: a check before «2/7», and before «2 у учителя» a small tile with the outline his numbers
 * have below — nothing else on the page said what that outline was (Полина, round 8).
 *
 * On a phone the lock of the extra part answers a press here (`note`): a line of its own under the tiles pushed the card down.
 *
 * The time left stood on the card of the number with a clock and was read as the time for that number (testers, 26.12.2026).
 */
export function LessonSummaryBar({ lesson, nowMs, serverOffsetMs, progress, withTeacher, notSent, kept, note }: LessonSummaryBarProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const { scale } = useTextScale();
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
  const { done, total, said } = progress;
  const sentence = said === null ? null : said === 'mainDone' ? format(m.studentWork.lesson.mainDone, { closed: done, total }) : said === 'done' ? m.common.numbers.allDone : m.common.numbers.allSolved;
  const progressSpoken = sentence ?? (total > 0 ? format(m.studentWork.lesson.closedOf, { closed: done, total }) : null);
  const waits = withTeacher > 0 ? format(m.studentWork.lesson.withTeacher, { n: withTeacher }) : null;
  const longest = {
    time: `${format(m.studentWork.lesson.liveUntil, { time: '18:20' })} · ${format(m.studentWork.lesson.left, { time: format(dict.planner.common.minutesShort, { n: 88 }) })}`,
    waits: format(m.studentWork.lesson.withTeacher, { n: total }),
    figure: format(m.common.numbers.doneOf, { done: total, total }),
  };
  const isBeside = theme.tablet || (sentence === null && figuresBesideTime(longest, window.width - 2 * theme.space.gutter, scale));
  const left = notSent > 0 ? format(m.studentWork.lesson.notSent, { n: notSent }) : kept > 0 ? format(m.studentWork.lesson.kept, { n: kept }) : null;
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
        {/* On a phone the sentence has a line of its own from the first one on: «Основные номера засчитаны: 5 из 5» does not fit beside the
            time and «Все номера решены» does, so the last number would move everything up under the finger. */}
        {/* What has not arrived stands in the place of what waits for the teacher: three facts took a second row, and the tiles went down
            under the finger. A screen reader hears both, and a tablet has the room. */}
        {total === 0 ? null : (
          <View style={[styles.facts, isBeside ? null : styles.ownLine]} testID="lesson-summary-progress">
            {left ? <Fact text={left} /> : null}
            {waits && !(left && !theme.tablet) ? <Fact glyph={<WaitingGlyph />} text={waits} /> : null}
            {sentence ? (
              <Fact text={sentence} />
            ) : (
              // «✓ 0/3» would read as done.
              <Fact glyph={done > 0 ? <Icon name="check" size={SMALL_CHECK} color="textMuted" /> : null} text={format(m.common.numbers.doneOf, { done, total })} />
            )}
          </View>
        )}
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

function Fact({ glyph, text }: { glyph?: ReactNode; text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      {glyph}
      <Text variant="small" color="textMuted" tabular>
        {text}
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
    <Text variant="small" color="textMuted" testID="lesson-time-left">
      {`\u00a0· ${keepTogether(format(t.left, { time }))}`}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  behind: { opacity: 0 },
  ownLine: { width: '100%' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  note: { position: 'absolute', left: 0, right: 0, top: 0 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.xxs },
}));
