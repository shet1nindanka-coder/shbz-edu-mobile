import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { homeworkDaysLeft } from '@/domain/homework-deadline';
import { LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS } from '@/domain/lesson-status';
import { countdownParts, dayOffset, pickFollowingLesson, pickNextDeadline, pickNextLesson } from '@/domain/schedule-view';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, CardPressArea, Divider, ProgressBar, Text } from '@/ui';

import type { DeadlineItem } from './deadline-model';
import { lessonEnd, teachersLine } from './schedule-model';

export type ScheduleNextUpProps = {
  /** The student's own lessons (enrolled or assigned). */
  lessons: readonly ScheduleLessonDto[];
  /**
   * `full` — «Расписание»: the next lesson and the nearest homework deadline. `lesson` — «Обзор»: the next
   * lesson only, with the one after it when that is within a week; no lesson → nothing at all.
   */
  variant?: 'full' | 'lesson';
  /** The deadline half (`full` only). */
  deadlines?: readonly DeadlineItem[];
  /** The server-corrected clock, ticking every 20 s (site `TICK_MS`). */
  now: number;
  onEnterLesson: () => void;
  onOpenHomework?: (item: DeadlineItem) => void;
};

/**
 * The next lesson and, in «Расписание», the nearest homework deadline (site `components/schedule-next-up.tsx`,
 * after Preply / italki). The lesson card is its title, when it is and its topics; on the right a countdown,
 * replaced by «Перейти к занятию» when the lesson opens (5 minutes before the start, through the 20 minutes
 * after the end). The whole card opens the «Занятие» tab. Leaders and the phase note are in the card's
 * accessible name (design §1a: one fact per line).
 */
export function ScheduleNextUp({ lessons, variant = 'full', deadlines = [], now, onEnterLesson, onOpenHomework }: ScheduleNextUpProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.nextUp;

  const next = pickNextLesson(lessons, now);
  const deadline = variant === 'full' ? pickNextDeadline(deadlines, now) : null;
  // Neither a lesson nor a pending homework: empty cards on top would only be in the way (site).
  if (!next && !deadline) return null;

  const time = (value: Date) => formatInZone(value, 'time', locale, zone) ?? '';
  const nowDate = new Date(now);
  const whenOf = (lesson: ScheduleLessonDto): string => {
    const start = new Date(lesson.startsAt);
    const range = `${time(start)}–${time(lessonEnd(lesson))}`;
    const offset = dayOffset(start, nowDate, zone);
    return offset === 0
      ? format(t.whenToday, { time: range })
      : offset === 1
        ? format(t.whenTomorrow, { time: range })
        : format(t.whenDate, { date: formatInZone(start, 'weekdayDayMonth', locale, zone) ?? '', time: range });
  };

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
    const when = whenOf(lesson);
    const left = countdownParts(start.getTime() - now);
    const countdown =
      left.days > 0
        ? format(t.inDays, { d: left.days, h: left.hours })
        : left.hours > 0
          ? format(t.inHours, { h: left.hours, m: left.minutes })
          : format(t.inMinutes, { m: left.minutes });
    const open = phase !== 'upcoming';
    const kicker = phase === 'live' ? t.kickerLive : phase === 'entry' ? t.kickerEntry : phase === 'overtime' ? t.kickerOvertime : null;
    // The phase notes carry a time; the note of a lesson that is still ahead only explains (the Hint).
    const note =
      phase === 'live'
        ? format(t.noteLive, { time: time(end) })
        : phase === 'entry'
          ? format(t.noteEntry, { time: time(start) })
          : phase === 'overtime'
            ? format(t.noteOvertime, { time: time(new Date(end.getTime() + LESSON_OPEN_AFTER_MS)) })
            : null;
    const leaders = teachersLine(lesson, { ...dict.schedule.card, noTeacher: '' }) || null;
    const topics =
      lesson.topicTitles.length === 0
        ? null
        : format(lesson.topicTitles.length === 1 ? t.topicOne : t.topicsMany, { topics: lesson.topicTitles.join(', ') });
    const following = variant === 'lesson' ? pickFollowingLesson(lessons, lesson, now) : null;

    return (
      <Card padded={false} testID="schedule-next-lesson">
        <CardPressArea
          onPress={onEnterLesson}
          accessibilityLabel={lesson.title}
          accessibilityParts={[kicker, when, topics, leaders, note, open ? null : countdown]}
          style={styles.lessonArea}
          testID="schedule-next-lesson-card"
        >
          <View style={styles.lessonText}>
            {kicker ? (
              <View style={styles.kickerRow}>
                <View style={styles.liveDot} />
                <Text variant="captionStrong" color="greenText" testID="schedule-next-lesson-kicker">
                  {kicker}
                </Text>
              </View>
            ) : null}
            <Text variant="cardTitle" numberOfLines={2}>
              {lesson.title}
            </Text>
            <Text variant="small" color="textMuted" testID="schedule-next-lesson-when">
              {when}
            </Text>
            {topics ? (
              <Text variant="small" color="textMuted" numberOfLines={2} testID="schedule-next-lesson-topics">
                {topics}
              </Text>
            ) : null}
          </View>
          {open ? null : (
            <Text variant="bodyStrong" tabular style={styles.countdown} testID="schedule-next-countdown">
              {countdown}
            </Text>
          )}
        </CardPressArea>
        {open ? (
          <View style={styles.pad}>
            <Button label={t.enter} rightIcon="forward" fullWidth onPress={onEnterLesson} testID="schedule-next-enter" />
          </View>
        ) : (
          <Hint>
            <Text variant="small" color="textMuted" style={styles.pad}>
              {format(t.noteUpcoming, { minutes: LESSON_OPEN_BEFORE_MS / 60_000 })}
            </Text>
          </Hint>
        )}
        {following ? (
          <>
            <Divider color="rowBorder" style={styles.hairline} />
            <Text variant="small" color="textMuted" numberOfLines={2} style={styles.following} testID="schedule-next-following">
              {`${t.followingLabel} ${format(t.following, { title: following.title, when: whenOf(following) })}`}
            </Text>
          </>
        ) : null}
      </Card>
    );
  })();

  if (variant === 'lesson') return lessonCard;

  const deadlineCard = (() => {
    if (!deadline) {
      // No homework was ever issued: «несданных нет» would sound like praise (owner, 09.12.2026).
      const neverIssued = deadlines.length === 0;
      return (
        <Card testID="schedule-next-deadline-empty">
          <Text variant="caption" color="textMuted">
            {t.deadlineKicker}
          </Text>
          <Text variant="cardTitle" style={styles.gapTop}>
            {neverIssued ? t.noHomeworkYetTitle : t.noDeadlineTitle}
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
    const deadlineDate = new Date(item.deadlineAt);
    const daysLeft = dayOffset(deadlineDate, nowDate, zone);
    const leftLabel = overdue
      ? null
      : daysLeft <= 0
        ? t.deadlineToday
        : daysLeft === 1
          ? t.deadlineTomorrow
          : format(plural(locale, daysLeft, t.deadlineLeftForms), { n: daysLeft });
    // A day or less left: the owner's warning colour (94 R25, the one sanctioned yellow outside a status).
    const urgent = homeworkDaysLeft(deadlineDate, nowDate, zone, item.status === 'DONE')?.urgent === true;
    const due = format(t.deadlineDue, { date: formatInZone(item.deadlineAt, 'dayMonth', locale, zone) ?? '' });
    const percent = item.totalNumbers > 0 ? Math.round((item.solvedNumbers / item.totalNumbers) * 100) : 0;
    const progress = format(t.deadlineProgress, { solved: item.solvedNumbers, total: item.totalNumbers });
    const kicker = overdue ? t.deadlineOverdueKicker : t.deadlineKicker;

    return (
      <Card
        onPress={onOpenHomework ? () => onOpenHomework(item) : undefined}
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
          {leftLabel ? (
            <Text variant="smallStrong" color={urgent ? 'yellowText' : 'textStrong'} testID="schedule-next-deadline-left">
              {` · ${leftLabel}`}
            </Text>
          ) : null}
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
  lessonArea: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md, padding: t.space.card },
  lessonText: { flex: 1, minWidth: 0, gap: t.space.xxs },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  liveDot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full, backgroundColor: t.colors.accentSolid },
  countdown: { flexShrink: 0 },
  pad: { paddingHorizontal: t.space.card, paddingBottom: t.space.card },
  hairline: { marginHorizontal: t.space.card },
  following: { paddingHorizontal: t.space.card, paddingTop: t.space.md, paddingBottom: t.space.card },
  gapTop: { marginTop: t.space.xxs },
  bar: { marginTop: t.space.md },
}));
