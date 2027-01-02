import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Text } from '@/ui';

import type { OpenLesson } from './lesson-choice';
import { LessonChoiceRow } from './lesson-choice-row';

export type LessonChoiceCardProps = {
  /** His lessons that are open now: two of them at least. */
  lessons: readonly OpenLesson[];
  onOpen: (lessonId: string) => void;
};

/**
 * «Какое занятие открыть?» in the place of a lesson (102 · 4.14): two of his are at the same hour, and the server opened the one that began first — he was
 * marked present where he had not meant to go, and nothing led to the other one. Until he presses a row he is nowhere.
 */
export function LessonChoiceCard({ lessons, onOpen }: LessonChoiceCardProps) {
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <Card style={styles.card} testID="lesson-choice">
      <Text variant="sectionTitle" accessibilityRole="header" accessibilityLiveRegion="polite">
        {m.studentWork.lesson.chooseTitle}
      </Text>
      <View style={styles.rows}>
        {lessons.map((entry, index) => (
          <LessonChoiceRow key={entry.lesson.id} entry={entry} onOpen={onOpen} divider={index < lessons.length - 1} inset={0} testID={`lesson-choice-${entry.lesson.id}`} />
        ))}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  // The rows have a room of their own over and under their words.
  card: { gap: t.space.xxs },
  rows: { marginBottom: -t.space.sm },
}));
