import { View } from 'react-native';

import type { LessonListItem } from '@/api/types';
import { MoreButton } from '@/components/action-sheet';
import { lessonRunning } from '@/components/lesson-row';
import { lessonRowName } from '@/domain/auto-title';
import { factsOf, keepNames, keepTogether, titleFacts } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Chip, FactLine, useWideTablet } from '@/ui';

import { leadersLine } from './board-logic';
import { useLessonWhen } from './use-lesson-when';

export type LessonDetailProps = {
  lesson: LessonListItem;
  /** So many of its students have no numbers yet (`useMissingNumbers`), as its row says. */
  missing?: number;
  /** The list's server-corrected clock: «сегодня», «завтра». */
  now: number;
  onOpen: () => void;
  onMenu: () => void;
};

/**
 * The head of the panel next to the list (tablet): the name of the row, from when to when the lesson is and who leads it (nobody is named
 * when the viewer leads alone), and right under it the way in — «Перейти к занятию», the one word for the page of a lesson in the whole app
 * (102 · 1.11), «Назначить время» for a lesson without one — with «⋯» beside it. At the foot of the panel the button was half a screen away
 * from the lesson it opens. Under the head — the class itself (`LessonPreview`).
 */
export function LessonDetail({ lesson, missing = 0, now, onOpen, onMenu }: LessonDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const common = dict.planner.common;
  const whenOf = useLessonWhen(now);
  const viewer = useCurrentUser();
  // On an iPad held upright the button is under 200 pt wide: with an arrow behind them the words would be cut.
  const wide = useWideTablet();
  const { name, student } = lessonRowName(lesson, lesson.soloStudentName);

  // Without a leader the chip says so.
  const leaders = lesson.leaders.length > 0 ? leadersLine(lesson.leaders, viewer.id, dict.planner.lessonDetail) : null;
  const leaderNames = lesson.leaders.map((leader) => leader.name);

  const facts = [
    student,
    // A lesson without a start never shows its creation instant as if it were the start.
    ...factsOf(whenOf(lesson) ?? common.noTimeShort),
    missing > 0 ? keepTogether(format(m.common.lesson.missing, { n: missing })) : null,
    leaders ? keepNames(leaders, leaderNames) : null,
  ].flatMap((fact) => (fact ? [fact] : []));

  return (
    <View style={styles.block} testID={`lesson-detail-${lesson.id}`}>
      <View style={styles.titles}>
        <FactLine facts={titleFacts(name)} variant="sectionTitle" color="textStrong" accessibilityRole="header" accessibilityLabel={name} />
        <View style={styles.meta}>
          <FactLine facts={facts} tabular accessibilityLabel={facts.join(' · ')} style={styles.facts} />
          {/* As the row beside it: by the timetable. The server opens a lesson five minutes earlier, and «Идёт» was not true then. */}
          {lessonRunning(lesson, now) ? <Chip tone="accent" label={dict.planner.lessonStatus.ACTIVE} /> : null}
          {!lesson.hasTeacher ? <Chip tone="muted" label={dict.schedule.board.leaderNone} /> : null}
        </View>
      </View>
      <View style={styles.actions}>
        {/* The time is set on the board too: its field is the first block there. */}
        <Button
          label={lesson.startsAt ? dict.schedule.card.goToLesson : dict.planner.lessonsList.assignTime}
          leftIcon={lesson.startsAt ? undefined : 'calendar'}
          rightIcon={lesson.startsAt && wide ? 'forward' : undefined}
          onPress={onOpen}
          style={styles.open}
          testID="lesson-detail-open"
        />
        <MoreButton name={lesson.title} onPress={onMenu} testID="lesson-detail-menu" />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  titles: { gap: t.space.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.xs },
  // Beside a chip it would keep to one line and run out of the panel of an upright tablet.
  facts: { maxWidth: '100%' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  open: { flex: 1 },
}));
