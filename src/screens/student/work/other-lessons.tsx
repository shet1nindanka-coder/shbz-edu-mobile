import { ListCard } from '@/ui';

import type { OpenLesson } from './lesson-choice';
import { LessonChoiceRow } from './lesson-choice-row';

export type OtherLessonsProps = {
  /** The other lessons of his that are open now; none — no card. */
  lessons: readonly OpenLesson[];
  onOpen: (lessonId: string) => void;
};

/**
 * The other lessons of his that are open while one is on the page, first under its header (102 · 4.14): the one at the same hour, the next one five minutes before
 * its start, the last one for the twenty minutes it still takes solutions. A press opens it in the place of this one, which is a row then.
 */
export function OtherLessons({ lessons, onOpen }: OtherLessonsProps) {
  if (lessons.length === 0) return null;
  return (
    <ListCard testID="lesson-others">
      {lessons.map((entry, index) => (
        <LessonChoiceRow key={entry.lesson.id} entry={entry} onOpen={onOpen} divider={index < lessons.length - 1} testID={`lesson-other-${entry.lesson.id}`} />
      ))}
    </ListCard>
  );
}
