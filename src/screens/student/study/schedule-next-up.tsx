import { Fragment } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { deadlineCaption } from '@/domain/deadline-caption';
import { factsOf, keepLead, keepTimes, nameLines } from '@/domain/keep-together';
import { LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS } from '@/domain/lesson-status';
import { dayOffset, pickFollowingLesson, pickNextDeadline, pickNextLesson } from '@/domain/schedule-view';
import { studentLessonName } from '@/domain/student-lesson-name';
import { format, plural, useI18n } from '@/i18n';
import { Hint, useLessonMove } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, CardPressArea, Divider, FactLine, Icon, ListRow, PressableScale, Text, accessibilityLabelOf, useInsideSurface } from '@/ui';

import { alsoPending, type DeadlineItem } from './deadline-model';
import { HomeworkTopics } from './homework-topics';
import { clashingLessons, countdownText, lessonEnd, lessonWhen, teachersLine, topicsLine } from './schedule-model';
import type { HomeworkStates } from './use-homework-states';
import { useLessonCardTexts } from './use-lesson-card-texts';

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
  /** «фото не сдано», «новое» of the homeworks (`useHomeworkStates`). */
  homeworkStates?: HomeworkStates;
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
 * it opens the window of this very lesson, and so does «Потом: …»: the tab had nothing but the same three lines. Both have the chevron
 * for it. Leaders and the phase note are in the card's accessible name (design §1a: one fact per line). A lesson set up for the student
 * alone says «Индивидуальное» in both places: «Потом: Математика» under «Математика» was taken for the same lesson. One the teacher has
 * moved says «перенесено» before its time until it begins: here the time is looked at, not in the bell (Саша came an hour late).
 *
 * The homework is a row of «дз», not a card with a bar: 137 pt of it pushed the last week of the month under the dock (Софья). It says
 * what that row says: a photo that was not handed in, a check that runs. How many days are left is only spoken: the date says it. Of one
 * the teacher has named himself the topics are a small line under the name. A student who has never had a homework has no card about it:
 * «обзор» and «дз» have said so, and here it pushed the month down (Тимур).
 *
 * No word stands over the name (98 §3.7): the day and the countdown say that it is the next one. Only a state does — «Идёт
 * сейчас», «просрочено 3 дня». The name leaves out the day and the time of an auto-title («Математика»): they are under it.
 */
export function ScheduleNextUp({ lessons, variant = 'full', deadlines = [], homeworkStates, canSignUp = false, now, onEnterLesson, onOpenLesson, onOpenHomework }: ScheduleNextUpProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.nextUp;
  const copy = m.student.schedule;
  const cardTexts = useLessonCardTexts();
  const moveOf = useLessonMove();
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
          {/* The words of the list under it and of «Занятие»: the site's «Занятий впереди нет» stood over a page of lessons. */}
          <Text variant="cardTitle">{m.common.schedule.noneOwn}</Text>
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
    const open = phase !== 'upcoming';
    const countdown = open ? null : countdownText(start.getTime() - now, { ...t, inHoursOnly: dict.planner.lessonBoard.live.inHours });
    const kicker = phase === 'live' ? t.kickerLive : phase === 'entry' ? t.kickerEntry : phase === 'overtime' ? t.kickerOvertime : null;
    // The phase notes carry a time; the note of a lesson that is still ahead only explains (the Hint).
    const note =
      phase === 'entry'
        ? format(t.noteEntry, { time: time(start) })
        : phase === 'overtime'
          ? format(t.noteOvertime, { time: time(new Date(end.getTime() + LESSON_OPEN_AFTER_MS)) })
          : null;
    const leaders = teachersLine(lesson, { ...cardTexts, noTeacher: '' }) || null;
    const topics = topicsLine(lesson, t);
    const name = studentLessonName(lesson, copy.individual);
    const moved = moveOf(lesson) ? copy.moved : null;
    const following = variant === 'lesson' ? pickFollowingLesson(lessons, lesson, now) : null;
    // Two lessons at one hour are two lessons: the line names one of them.
    const beside = following ? clashingLessons(following, lessons).filter((other) => other.id !== lesson.id).length : 0;
    const followingMoved = following && moveOf(following) ? copy.moved : null;
    const followingWhen = following ? [whenOf(following), beside > 0 ? format(copy.followingMore, { n: beside }) : null].filter(Boolean).join(' ') : '';
    const followingName = following ? studentLessonName(following, copy.individual) : '';

    return (
      <Card padded={false} testID="schedule-next-lesson">
        <CardPressArea
          onPress={open ? onEnterLesson : () => onOpenLesson(lesson)}
          accessibilityLabel={name}
          accessibilityParts={[kicker, moved, when, countdown, topics, leaders, note]}
          style={[styles.lessonArea, nested ? styles.areaNested : null]}
          testID="schedule-next-lesson-card"
        >
          <View style={styles.lessonTexts}>
            {kicker ? (
              <View style={styles.kickerRow}>
                <View style={styles.liveDot} />
                <Text variant="captionStrong" color="greenText" testID="schedule-next-lesson-kicker">
                  {kicker}
                </Text>
              </View>
            ) : null}
            <Text variant="cardTitle" numberOfLines={3} testID="schedule-next-lesson-name">
              {nameLines(name)}
            </Text>
            <FactLine
              facts={[
                moved === null ? null : (
                  <Text key="moved" variant="smallStrong" color="label">
                    {moved}
                  </Text>
                ),
                when,
                countdown === null ? null : (
                  <Text key="countdown" variant="smallStrong" color="textStrong" testID="schedule-next-countdown">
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
          </View>
          {/* Of an open lesson the big button says where it leads. */}
          {open ? null : <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />}
        </CardPressArea>
        {open ? (
          <View style={pad}>
            <Button label={t.enter} rightIcon="forward" fullWidth onPress={onEnterLesson} testID="schedule-next-enter" />
          </View>
        ) : (
          <Hint>
            <Text variant="small" color="textMuted" style={pad}>
              {format(copy.noteUpcoming, { minutes: LESSON_OPEN_BEFORE_MS / 60_000 })}
            </Text>
          </Hint>
        )}
        {following ? (
          <>
            <Divider color="rowBorder" style={nested ? styles.hairlineNested : styles.hairline} />
            {/* The lesson after it: its name, then when — short lines instead of one that breaks inside «18:00–19:00». */}
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${t.followingLabel} ${format(t.following, { title: followingName, when: [followingMoved, followingWhen].filter(Boolean).join(', ') })}`}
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
                <FactLine
                  facts={[
                    followingMoved === null ? null : (
                      <Text key="moved" variant="smallStrong" color="label">
                        {followingMoved}
                      </Text>
                    ),
                    followingWhen,
                  ]}
                  testID="schedule-next-following-when"
                />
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
      // No homework was ever issued: «несданных нет» would sound like praise (owner, 09.12.2026), and there is nothing else to say.
      if (deadlines.length === 0) return null;
      return (
        <Card testID="schedule-next-deadline-empty">
          <Text variant="cardTitle">{t.noDeadlineTitle}</Text>
          <Hint>
            <Text variant="small" color="textMuted" style={styles.gapTop}>
              {t.noDeadlineHint}
            </Text>
          </Hint>
        </Card>
      );
    }

    const { item, overdue } = deadline;
    // The words of the homework's own page: «до среды, 20:00», «завтра до 20:00», «просрочено 3 дня». That it is the nearest is seen
    // by its place, and said. How many days are left is spoken from two on: beside «завтра» and «сегодня» it is the same word twice.
    const due = deadlineCaption(item.deadlineAt, false, now, locale, m.common.deadline, zone, { withTime: true });
    const daysLeft = dayOffset(new Date(item.deadlineAt), nowDate, zone);
    const leftLabel = overdue || daysLeft < 2 ? null : format(plural(locale, daysLeft, t.deadlineLeftForms), { n: daysLeft });
    // How long ago is seen; the day it was due is said besides.
    const dueDate = overdue ? format(t.deadlineDue, { date: formatInZone(item.deadlineAt, 'dayMonth', locale, zone) ?? '' }) : null;
    // One of them is shown: how many more there are, of that day or overdue. «Просрочено 3 дня · всего просрочено: 2» had two figures in a
    // row and no word what the second one counts (Кирилл).
    const also = alsoPending(deadlines, item, overdue, now, zone);
    const more = also === 0 ? null : format(copy.deadlineMore, { n: also });
    const state = homeworkStates?.get(item.assignmentId) ?? null;
    const running = state?.running === true;
    const progress = format(t.deadlineProgress, { solved: item.solvedNumbers, total: item.totalNumbers });

    return (
      // One row in a card of its own; in a tablet's panel the card is the soft one, like the lesson over it.
      <Card padded={false} style={nested ? null : styles.row} testID="schedule-next-deadline-card">
        <ListRow
          title={keepLead(item.name)}
          titleLines={2}
          subtitleNode={
            <View style={styles.homeworkLines}>
              <HomeworkTopics topics={item.topics} />
              {/* A day or less left: the owner's warning colour (94 R25, the one sanctioned yellow outside a status). */}
              <FactLine
                color={running ? 'textMuted' : overdue ? 'redText' : due.urgent ? 'yellowText' : 'textMuted'}
                facts={[
                  state === null ? null : running ? (
                    state.text
                  ) : (
                    <Text key="state" variant="smallStrong" color="label">
                      {state.text}
                    </Text>
                  ),
                  running ? null : keepTimes(due.text),
                  more,
                ]}
                testID="schedule-next-deadline-due"
              />
            </View>
          }
          right={
            <Text variant="small" color="textMuted" tabular numberOfLines={1} testID="schedule-next-deadline-done">
              {format(m.common.numbers.doneOf, { done: item.solvedNumbers, total: item.totalNumbers })}
            </Text>
          }
          inset={nested ? theme.space.lg : undefined}
          divider={false}
          onPress={onOpenHomework ? () => onOpenHomework(item) : undefined}
          accessibilityLabel={accessibilityLabelOf([item.label, state?.text, overdue ? null : copy.nextDeadline, due.text, dueDate, leftLabel, progress, more])}
          testID="schedule-next-deadline"
        />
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
  homeworkLines: { gap: t.space.xxxs },
  row: { paddingVertical: t.tablet ? t.space.sm : t.space.xxs },
  lessonArea: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, padding: t.space.card },
  lessonTexts: { flex: 1, minWidth: 0, gap: t.space.xxs },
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
  gapTop: { marginTop: t.space.xxs },
}));
