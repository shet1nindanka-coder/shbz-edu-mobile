import { View } from 'react-native';

import type { LessonListItem } from '@/api/types';
import { lessonChips } from '@/components/lesson-row';
import { lessonRowName } from '@/domain/auto-title';
import { keepNames, nameLines } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { Chip, MetricPill, Text } from '@/ui';

import { leadersLine } from './board-logic';
import { useLessonWhen } from './use-lesson-when';

/** What a line of the panel's title holds on an upright iPad. */
const PANEL_TITLE = 36;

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
        <Text variant="sectionTitle" accessibilityRole="header">
          {nameLines(name, { fits: PANEL_TITLE })}
        </Text>
        <View style={styles.meta}>
          <Text variant="small" color="textMuted" tabular>
            {/* A lesson without a start never shows its creation instant as if it were the start. */}
            {[student, whenOf(lesson) ?? common.noTimeShort, leaders ? keepNames(leaders, leaderNames) : null].filter(Boolean).join('\u00a0· ')}
          </Text>
          {lesson.status === 'ACTIVE' ? <Chip tone="accent" label={dict.planner.lessonStatus.ACTIVE} /> : null}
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
