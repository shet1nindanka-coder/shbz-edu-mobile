import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS } from '@/domain/lesson-status';
import { countdownParts, dayOffset, pickNextDeadline, pickNextLesson } from '@/domain/schedule-view';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, ProgressBar, Text } from '@/ui';

import type { DeadlineItem } from './deadline-model';
import { lessonEnd, teachersLine } from './schedule-model';

export type ScheduleNextUpProps = {
  /** The student's own lessons (enrolled or assigned). */
  lessons: readonly ScheduleLessonDto[];
  deadlines: readonly DeadlineItem[];
  /** The server-corrected clock, ticking every 20 s (site `TICK_MS`). */
  now: number;
  onEnterLesson: () => void;
  onOpenHomework: (item: DeadlineItem) => void;
};

/**
 * The top of the schedule (site `components/schedule-next-up.tsx`, after Preply / italki): when the next
 * lesson is and how to get in, and the nearest homework deadline. «Перейти к уроку» appears by itself when
 * the lesson opens (5 minutes before the start) and stays through the 20 minutes after the end; before
 * that a countdown stands in its place. Neither a lesson nor a pending homework → nothing at all.
 */
export function ScheduleNextUp({ lessons, deadlines, now, onEnterLesson, onOpenHomework }: ScheduleNextUpProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.nextUp;

  const next = pickNextLesson(lessons, now);
  const deadline = pickNextDeadline(deadlines, now);
  if (!next && !deadline) return null;

  const time = (value: Date) => formatInZone(value, 'time', locale, zone) ?? '';
  const nowDate = new Date(now);

  const lessonCard = (() => {
    if (!next) {
      return (
        <Card testID="schedule-next-lesson-empty">
          <Text variant="caption" color="textMuted">
            {t.kickerUpcoming}
          </Text>
          <Text variant="cardTitle" style={styles.gapTop}>
            {t.noLessonTitle}
          </Text>
          <Hint>
            <Text variant="small" color="textMuted" style={styles.gapTop}>
              {t.noLessonHint}
            </Text>
          </Hint>
        </Card>
      );
    }

    const { lesson, phase } = next;
    const start = new Date(lesson.startsAt);
    const end = lessonEnd(lesson);
    const range = `${time(start)}–${time(end)}`;
    const offset = dayOffset(start, nowDate, zone);
    const when =
      offset === 0
        ? format(t.whenToday, { time: range })
        : offset === 1
          ? format(t.whenTomorrow, { time: range })
          : format(t.whenDate, { date: formatInZone(start, 'weekdayDayMonth', locale, zone) ?? '', time: range });
    const left = countdownParts(start.getTime() - now);
    const countdown =
      left.days > 0
        ? format(t.inDays, { d: left.days, h: left.hours })
        : left.hours > 0
          ? format(t.inHours, { h: left.hours, m: left.minutes })
          : format(t.inMinutes, { m: left.minutes });
    const open = phase !== 'upcoming';
    const kicker = phase === 'live' ? t.kickerLive : phase === 'entry' ? t.kickerEntry : phase === 'overtime' ? t.kickerOvertime : t.kickerUpcoming;
    // The phase notes carry a time and stay; the note of a lesson that is still ahead only explains.
    const note =
      phase === 'live'
        ? format(t.noteLive, { time: time(end) })
        : phase === 'entry'
          ? format(t.noteEntry, { time: time(start) })
          : phase === 'overtime'
            ? format(t.noteOvertime, { time: time(new Date(end.getTime() + LESSON_OPEN_AFTER_MS)) })
            : null;
    const teachers = teachersLine(lesson, { ...dict.schedule.card, noTeacher: '' }) || null;

    return (
      <Card testID="schedule-next-lesson">
        <View style={styles.kickerRow}>
          {open ? <View style={styles.liveDot} /> : null}
          <Text variant="captionStrong" color={open ? 'greenText' : 'textMuted'} testID="schedule-next-lesson-kicker">
            {kicker}
          </Text>
        </View>
        <Text variant="sectionTitle" style={styles.gapTop}>
          {lesson.title}
        </Text>
        <Text variant="bodyStrong" style={styles.gapTop}>
          {when}
          {teachers ? <Text variant="body" color="textMuted">{` · ${teachers}`}</Text> : null}
        </Text>
        {note ? (
          <Text variant="small" color="textMuted" style={styles.gapTop}>
            {note}
          </Text>
        ) : (
          <Hint>
            <Text variant="small" color="textMuted" style={styles.gapTop}>
              {format(t.noteUpcoming, { minutes: LESSON_OPEN_BEFORE_MS / 60_000 })}
            </Text>
          </Hint>
        )}
        {open ? (
          <Button label={t.enter} rightIcon="forward" fullWidth onPress={onEnterLesson} style={styles.action} testID="schedule-next-enter" />
        ) : (
          <View style={styles.countdown}>
            <Text variant="miniStat" tabular testID="schedule-next-countdown">
              {countdown}
            </Text>
          </View>
        )}
      </Card>
    );
  })();

  const deadlineCard = (() => {
    if (!deadline) {
      return (
        <Card testID="schedule-next-deadline-empty">
          <Text variant="caption" color="textMuted">
            {t.deadlineKicker}
          </Text>
          <Text variant="cardTitle" style={styles.gapTop}>
            {t.noDeadlineTitle}
          </Text>
          <Hint>
            <Text variant="small" color="textMuted" style={styles.gapTop}>
              {t.noDeadlineHint}
            </Text>
          </Hint>
        </Card>
      );
    }

    const { item, overdue } = deadline;
    const daysLeft = dayOffset(new Date(item.deadlineAt), nowDate, zone);
    const leftLabel = overdue
      ? null
      : daysLeft <= 0
        ? t.deadlineToday
        : daysLeft === 1
          ? t.deadlineTomorrow
          : format(plural(locale, daysLeft, t.deadlineLeftForms), { n: daysLeft });
    const due = format(t.deadlineDue, { date: formatInZone(item.deadlineAt, 'dayMonth', locale, zone) ?? '' });
    const percent = item.totalNumbers > 0 ? Math.round((item.solvedNumbers / item.totalNumbers) * 100) : 0;
    const progress = format(t.deadlineProgress, { solved: item.solvedNumbers, total: item.totalNumbers });
    const kicker = overdue ? t.deadlineOverdueKicker : t.deadlineKicker;

    return (
      <Card
        onPress={() => onOpenHomework(item)}
        accessibilityLabel={item.label}
        accessibilityParts={[kicker, due, leftLabel, progress]}
        testID="schedule-next-deadline"
      >
        <Text variant="captionStrong" color={overdue ? 'redText' : 'textMuted'}>
          {kicker}
        </Text>
        <Text variant="cardTitle" numberOfLines={2} style={styles.gapTop}>
          {item.label}
        </Text>
        <Text variant="small" color="textMuted" style={styles.gapTop}>
          {due}
          {leftLabel ? <Text variant="smallStrong" color="textStrong">{` · ${leftLabel}`}</Text> : null}
        </Text>
        <ProgressBar value={percent} accessibilityLabel={progress} style={styles.bar} />
        <Text variant="captionStrong" color="textMuted" style={styles.gapTop}>
          {progress}
        </Text>
      </Card>
    );
  })();

  return (
    <View style={styles.stack} testID="schedule-next-up">
      {lessonCard}
      {deadlineCard}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space.block },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  liveDot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full, backgroundColor: t.colors.accentSolid },
  gapTop: { marginTop: t.space.xxs },
  action: { marginTop: t.space.md },
  countdown: {
    alignSelf: 'flex-start',
    marginTop: t.space.md,
    paddingHorizontal: t.space.lg,
    paddingVertical: t.space.md,
    borderRadius: t.radii.lg,
    backgroundColor: t.colors.softBg,
  },
  bar: { marginTop: t.space.md },
}));
