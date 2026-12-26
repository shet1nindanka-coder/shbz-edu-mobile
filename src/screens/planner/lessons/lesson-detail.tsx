import { View } from 'react-native';

import type { LessonListItem } from '@/api/types';
import { lessonChips, lessonRunning } from '@/components/lesson-row';
import { lessonRowName } from '@/domain/auto-title';
import { factsOf, keepNames, titleFacts } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { Chip, FactLine, MetricPill, Text } from '@/ui';

import { leadersLine } from './board-logic';
import { useLessonWhen } from './use-lesson-when';

export type LessonDetailProps = {
  lesson: LessonListItem;
  /** The list's server-corrected clock: «сегодня», «завтра». */
  now: number;
};

/**
 * The selected lesson in the panel next to the list (tablet): the name of its row, when it is, how long and who leads it
 * (nobody is named when the viewer leads alone), and what the list knows about its state as figures with a one-word name —
 * how many students an open lesson has, the AI selection, failed picks (red). Only facts of the list item: the sets
 * themselves live on the board.
 */
export function LessonDetail({ lesson, now }: LessonDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const common = dict.planner.common;
  const names = m.planner.lessonsList;
  const chips = lessonChips(lesson);
  const doneOf = m.common.numbers.doneOf;
  const whenOf = useLessonWhen(now);
  const viewer = useCurrentUser();
  const { name, student } = lessonRowName(lesson, lesson.soloStudentName);

  // Without a leader the chip says so.
  const leaders = lesson.leaders.length > 0 ? leadersLine(lesson.leaders, viewer.id, dict.planner.lessonDetail) : null;
  const leaderNames = lesson.leaders.map((leader) => leader.name);

  const facts = [
    student,
    // A lesson without a start never shows its creation instant as if it were the start.
    ...factsOf(whenOf(lesson) ?? common.noTimeShort),
    leaders ? keepNames(leaders, leaderNames) : null,
  ].flatMap((fact) => (fact ? [fact] : []));

  const figures = [
    // One student is named; a figure «1» beside his name counts nothing.
    lesson.soloStudentName === null && lesson.participantsCount > 0 ? (
      <MetricPill key="students" label={dict.planner.homeworkPlans.createForm.studentsLabel} value={lesson.participantsCount} />
    ) : null,
    chips.selecting ? <MetricPill key="selecting" label={names.selecting} value={format(doneOf, { done: chips.selecting.ready, total: chips.selecting.total })} /> : null,
    chips.errors !== null ? <MetricPill key="errors" label={names.errors} value={chips.errors} tone="danger" /> : null,
  ].filter((figure) => figure !== null);

  return (
    <View style={styles.block} testID={`lesson-detail-${lesson.id}`}>
      <View style={styles.titles}>
        <FactLine facts={titleFacts(name)} variant="sectionTitle" color="textStrong" accessibilityRole="header" accessibilityLabel={name} />
        <View style={styles.meta}>
          <FactLine facts={facts} tabular accessibilityLabel={facts.join(' · ')} />
          {/* As the row beside it: by the timetable. The server opens a lesson five minutes earlier, and «Идёт» was not true then. */}
          {lessonRunning(lesson, now) ? <Chip tone="accent" label={dict.planner.lessonStatus.ACTIVE} /> : null}
          {!lesson.hasTeacher ? <Chip tone="muted" label={dict.schedule.board.leaderNone} /> : null}
        </View>
      </View>
      {figures.length > 0 ? <View style={styles.figures}>{figures}</View> : null}
      {lesson.isOpen && lesson.participantsCount === 0 ? (
        <Text variant="small" color="textMuted">
          {lesson.status === 'FINISHED' ? dict.planner.lessonsList.nobodyCame : dict.planner.lessonsList.nobodyEnrolled}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.lg },
  titles: { gap: t.space.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.xs },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
}));
