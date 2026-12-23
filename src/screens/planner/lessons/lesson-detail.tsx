import { View } from 'react-native';

import type { LessonListItem } from '@/api/types';
import { keepTimes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Chip, MetricPill, Text, accessibilityLabelOf } from '@/ui';

import { rowDateTime } from '../shared/row-date';
import { lessonChips, lessonTimeCaption } from './lessons-list-logic';

export type LessonDetailProps = {
  lesson: LessonListItem;
  /** The list's server-corrected clock: the year of the date is left out within the current one. */
  now: number;
};

/**
 * The selected lesson in the panel next to the list (tablet; layout: mockup `T-lessons`): its title, when
 * it is and how long, and what the list knows about its state as figures with a one-word name — students,
 * the AI selection, failed plans (red). Only facts of the list item: the sets themselves
 * live on the board.
 */
export function LessonDetail({ lesson, now }: LessonDetailProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const common = dict.planner.common;
  const names = m.planner.lessonsList;
  const chips = lessonChips(lesson);
  const doneOf = m.common.numbers.doneOf;

  // A lesson without a start says «время не назначено» (the site's list caption, 93-sync-lessons §2.4), never
  // its creation instant as if it were the start.
  const time = lessonTimeCaption(lesson, false);
  const meta = accessibilityLabelOf(
    [time.kind === 'none' ? common.noTimeShort : rowDateTime(time.at, now, locale, zone), format(common.minutesShort, { n: lesson.durationMinutes })],
    ' · ',
  );

  return (
    <View style={styles.block} testID={`lesson-detail-${lesson.id}`}>
      <View style={styles.titles}>
        <Text variant="sectionTitle" accessibilityRole="header">
          {keepTimes(lesson.title)}
        </Text>
        <View style={styles.meta}>
          <Text variant="small" color="textMuted" tabular>
            {meta}
          </Text>
          {lesson.status === 'ACTIVE' ? <Chip tone="accent" label={dict.planner.lessonStatus.ACTIVE} /> : null}
          {!lesson.hasTeacher ? <Chip tone="muted" label={dict.schedule.board.leaderNone} /> : null}
        </View>
      </View>
      <View style={styles.figures}>
        <MetricPill label={dict.planner.homeworkPlans.createForm.studentsLabel} value={lesson.participantsCount} />
        {chips.selecting ? <MetricPill label={names.selecting} value={format(doneOf, { done: chips.selecting.ready, total: chips.selecting.total })} /> : null}
        {chips.errors !== null ? <MetricPill label={names.errors} value={chips.errors} tone="danger" /> : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.lg },
  titles: { gap: t.space.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.xs },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
}));
