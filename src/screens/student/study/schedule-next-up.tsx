import { Fragment } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { deadlineCaption } from '@/domain/deadline-caption';
import { factsOf, keepLead, keepTimes, nameLines } from '@/domain/keep-together';
import { LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS } from '@/domain/lesson-status';
import { isHomeworkOverdue } from '@/domain/statuses';
import { countdownParts, dayOffset, pickFollowingLesson, pickNextDeadline, pickNextLesson } from '@/domain/schedule-view';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, CardPressArea, Divider, FactLine, Icon, PressableScale, ProgressBar, Text, useInsideSurface } from '@/ui';

import type { DeadlineItem } from './deadline-model';
import { clashingLessons, joinFacts, lessonEnd, lessonWhen, oneToOne, teachersLine, topicsLine } from './schedule-model';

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
  /** There are open lessons on the page: a student without a lesson is told to sign up, not promised that some will appear. */
  canSignUp?: boolean;
  /** The server-corrected clock, ticking every 20 s (site `TICK_MS`). */
  now: number;
  onEnterLesson: () => void;
  /** A lesson that cannot be entered yet: its window with everything about it, over this page (`useLessonSheet`). */
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  onOpenHomework?: (item: DeadlineItem) => void;
};

/** Whether anything stands on top of «Расписание»; if not, the page itself says that nothing is ahead. */
export function hasNextUp(lessons: readonly ScheduleLessonDto[], deadlines: readonly DeadlineItem[], now: number): boolean {
  return pickNextLesson(lessons, now) !== null || pickNextDeadline(deadlines, now) !== null;
}

/**
 * The next lesson and, in «Расписание», the nearest homework deadline (site `components/schedule-next-up.tsx`,
 * after Preply / italki). The lesson card is its title on the full width, when it is — in the last day before it with the
 * countdown in the same line, as the card of the deadline under it says «до 16 декабря · сегодня»; further away the day says it
 * already — and its topics, unless the title names them. The countdown gives way to «Перейти к занятию» when the lesson opens
 * (5 minutes before the start, through the 20 minutes after the end). The whole card then opens the «Занятие» tab; before that
 * it opens the window of this very lesson, and so does «Потом: …»: the tab had nothing but the same three lines. Leaders and
 * the phase note are in the card's accessible name (design §1a: one fact per line). A lesson set up for the student alone says
 * «Индивидуальное» in both places: «Потом: Математика» under «Математика» was taken for the same lesson.
 *
 * No word stands over the name (98 §3.7): the day and the countdown say that it is the next one. Only a state does — «Идёт
 * сейчас», «просрочено 3 дня». The name leaves out the day and the time of an auto-title («Математика»): they are under it.
 */
export function ScheduleNextUp({ lessons, variant = 'full', deadlines = [], canSignUp = false, now, onEnterLesson, onOpenLesson, onOpenHomework }: ScheduleNextUpProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.nextUp;
  // Inside a tablet panel the card is a soft panel and pads like one (`Card`): both cards keep one left edge.
  const nested = useInsideSurface();
  const pad = nested ? styles.padNested : styles.pad;

  const next = pickNextLesson(lessons, now);
  const deadline = variant === 'full' ? pickNextDeadline(deadlines, now) : null;
  // Neither a lesson nor a pending homework: empty cards on top would only be in the way (site).
  if (!next && !deadline) return null;

  const time = (value: Date) => formatInZone(value, 'time', locale, zone) ?? '';
  const nowDate = new Date(now);
  const whenOf = (lesson: ScheduleLessonDto) => lessonWhen(lesson, now, locale, zone, t);

  const lessonCard = (() => {
    if (!next) {
      return (
        <Card testID="schedule-next-lesson-empty">
          <Text variant="cardTitle">{t.noLessonTitle}</Text>
          <Hint>
            <Text variant="small" color="textMuted" style={styles.gapTop}>
              {canSignUp ? t.noLessonHint : t.noLessonNoOpenHint}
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
    const open = phase !== 'upcoming';
    const countdown =
      open || left.days > 0
        ? null
        : left.hours > 0
          ? format(t.inHours, { h: left.hours, m: left.minutes })
          : format(t.inMinutes, { m: left.minutes });
    const kicker = phase === 'live' ? t.kickerLive : phase === 'entry' ? t.kickerEntry : phase === 'overtime' ? t.kickerOvertime : null;
    // The phase notes carry a time; the note of a lesson that is still ahead only explains (the Hint).
    const note =
      phase === 'entry'
        ? format(t.noteEntry, { time: time(start) })
        : phase === 'overtime'
          ? format(t.noteOvertime, { time: time(new Date(end.getTime() + LESSON_OPEN_AFTER_MS)) })
          : null;
    const leaders = teachersLine(lesson, { ...dict.schedule.card, noTeacher: '' }) || null;
    const topics = topicsLine(lesson, t);
    const alone = oneToOne(lesson, m.student.schedule.individual);
    const following = variant === 'lesson' ? pickFollowingLesson(lessons, lesson, now) : null;
    // Two lessons at one hour are two lessons: the line names one of them.
    const beside = following ? clashingLessons(following, lessons).filter((other) => other.id !== lesson.id).length : 0;
    const followingWhen = following ? [whenOf(following), beside > 0 ? format(m.student.schedule.followingMore, { n: beside }) : null].filter(Boolean).join(' ') : '';
    const followingName = following ? joinFacts([oneToOne(following, m.student.schedule.individual), following.nameNearTime]) : '';

    return (
      <Card padded={false} testID="schedule-next-lesson">
        <CardPressArea
          onPress={open ? onEnterLesson : () => onOpenLesson(lesson)}
          accessibilityLabel={lesson.nameNearTime}
          accessibilityParts={[kicker, alone, when, countdown, topics, leaders, note]}
          style={[styles.lessonArea, nested ? styles.areaNested : null]}
          testID="schedule-next-lesson-card"
        >
          {kicker ? (
            <View style={styles.kickerRow}>
              <View style={styles.liveDot} />
              <Text variant="captionStrong" color="greenText" testID="schedule-next-lesson-kicker">
                {kicker}
              </Text>
            </View>
          ) : null}
          <Text variant="cardTitle" numberOfLines={3}>
            {nameLines(lesson.nameNearTime)}
          </Text>
          {alone ? (
            <Text variant="small" color="textMuted" testID="schedule-next-lesson-alone">
              {alone}
            </Text>
          ) : null}
          <FactLine
            facts={[
              when,
              countdown === null ? null : (
                <Text key="countdown" variant="smallStrong" color="textStrong" tabular testID="schedule-next-countdown">
                  {countdown}
                </Text>
              ),
            ]}
            testID="schedule-next-lesson-when"
          />
          {topics ? (
            <Text variant="small" color="textMuted" numberOfLines={2} testID="schedule-next-lesson-topics">
              {topics}
            </Text>
          ) : null}
        </CardPressArea>
        {open ? (
          <View style={pad}>
            <Button label={t.enter} rightIcon="forward" fullWidth onPress={onEnterLesson} testID="schedule-next-enter" />
          </View>
        ) : (
          <Hint>
            <Text variant="small" color="textMuted" style={pad}>
              {format(t.noteUpcoming, { minutes: LESSON_OPEN_BEFORE_MS / 60_000 })}
            </Text>
          </Hint>
        )}
        {following ? (
          <>
            <Divider color="rowBorder" style={nested ? styles.hairlineNested : styles.hairline} />
            {/* The lesson after it: its name, then when — short lines instead of one that breaks inside «18:00–19:00». */}
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${t.followingLabel} ${format(t.following, { title: followingName, when: followingWhen })}`}
              onPress={() => onOpenLesson(following)}
              scaleTo={1}
              pressedStyle={styles.pressed}
              style={[styles.following, nested ? styles.areaNested : null]}
              testID="schedule-next-following"
            >
              <View style={styles.followingTexts}>
                <FactLine
                  factLines={2}
                  facts={factsOf(followingName).map((part, index) => (
                    <Fragment key={index}>
                      {index === 0 ? `${t.followingLabel} ` : null}
                      <Text variant="smallStrong" color="label">
                        {part}
                      </Text>
                    </Fragment>
                  ))}
                  testID="schedule-next-following-name"
                />
                <Text variant="small" color="textMuted">
                  {followingWhen}
                </Text>
              </View>
              <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
            </PressableScale>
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
          <Text variant="cardTitle">{neverIssued ? t.noHomeworkYetTitle : t.noDeadlineTitle}</Text>
          <Hint>
            <Text variant="small" color="textMuted" style={styles.gapTop}>
              {t.noDeadlineHint}
            </Text>
          </Hint>
        </Card>
      );
    }

    const { item, overdue } = deadline;
    // The words of the homework's own page: «до среды, 20:00», «завтра до 20:00», «просрочено 3 дня». «Ближайший дедлайн» is seen
    // by them, and said. How many days are left is said from two on: beside «завтра» and «сегодня» it was the same word twice.
    const due = deadlineCaption(item.deadlineAt, item.status === 'DONE', now, locale, m.common.deadline, zone, { withTime: true });
    const daysLeft = dayOffset(new Date(item.deadlineAt), nowDate, zone);
    const leftLabel = overdue || daysLeft < 2 ? null : format(plural(locale, daysLeft, t.deadlineLeftForms), { n: daysLeft });
    // How long ago is seen; the day it was due is said besides.
    const dueDate = overdue ? format(t.deadlineDue, { date: formatInZone(item.deadlineAt, 'dayMonth', locale, zone) ?? '' }) : null;
    const percent = item.totalNumbers > 0 ? Math.round((item.solvedNumbers / item.totalNumbers) * 100) : 0;
    const progress = format(t.deadlineProgress, { solved: item.solvedNumbers, total: item.totalNumbers });
    // One of them is shown: how many there are, when there is more than one.
    const overdueCount = deadlines.filter((other) => isHomeworkOverdue(other.deadlineAt, other.status === 'DONE', now)).length;
    const alsoOverdue = overdue && overdueCount > 1 ? format(dict.student.upcoming.overdueCount, { n: overdueCount }) : null;

    return (
      <Card
        onPress={onOpenHomework ? () => onOpenHomework(item) : undefined}
        accessibilityLabel={item.label}
        accessibilityParts={[overdue ? null : t.deadlineKicker, due.text, dueDate, leftLabel, progress, alsoOverdue]}
        testID="schedule-next-deadline"
      >
        {overdue ? (
          <Text variant="captionStrong" color="redText" testID="schedule-next-deadline-overdue">
            {due.text}
          </Text>
        ) : null}
        <Text variant="cardTitle" numberOfLines={2} style={overdue ? styles.gapTop : undefined}>
          {keepLead(item.label)}
        </Text>
        {overdue ? null : (
          // A day or less left: the owner's warning colour (94 R25, the one sanctioned yellow outside a status).
          <FactLine
            color={due.urgent ? 'yellowText' : 'textMuted'}
            facts={[
              keepTimes(due.text),
              leftLabel ? (
                <Text key="left" variant="smallStrong" color="textStrong" testID="schedule-next-deadline-left">
                  {leftLabel}
                </Text>
              ) : null,
            ]}
            style={styles.gapTop}
            testID="schedule-next-deadline-due"
          />
        )}
        <ProgressBar value={percent} accessibilityLabel={progress} style={styles.bar} />
        <View style={[styles.gapTop, styles.progress]}>
          <Text variant="captionStrong" color="textMuted">
            {progress}
          </Text>
          {alsoOverdue ? (
            <Text variant="captionStrong" color="redText" testID="schedule-next-deadline-more">
              {alsoOverdue}
            </Text>
          ) : null}
        </View>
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
  lessonArea: { gap: t.space.xxs, padding: t.space.card },
  areaNested: { padding: t.space.lg },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  liveDot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full, backgroundColor: t.colors.accentSolid },
  pad: { paddingHorizontal: t.space.card, paddingBottom: t.space.card },
  padNested: { paddingHorizontal: t.space.lg, paddingBottom: t.space.lg },
  hairline: { marginHorizontal: t.space.card },
  hairlineNested: { marginHorizontal: t.space.lg },
  following: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.card },
  followingTexts: { flex: 1, minWidth: 0, gap: t.space.xxs },
  pressed: { opacity: 0.6 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space.md },
  gapTop: { marginTop: t.space.xxs },
  bar: { marginTop: t.space.md },
}));
