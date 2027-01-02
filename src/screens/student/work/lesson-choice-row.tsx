import { keepNames, nameLines } from '@/domain/keep-together';
import { studentLessonName } from '@/domain/student-lesson-name';
import { format, useI18n } from '@/i18n';
import { ListRow, accessibilityLabelOf } from '@/ui';

import { joinFacts } from '../study/schedule-model';
import { openLessonState, type OpenLesson } from './lesson-choice';

export type LessonChoiceRowProps = {
  entry: OpenLesson;
  onOpen: (lessonId: string) => void;
  divider: boolean;
  /** As in `ListRow`: 0 inside a card with a padding of its own. */
  inset?: number;
  testID: string;
};

/**
 * One of his lessons that are open now, in the question and over the page of another one: «Индивидуальное · Математика» / «Идёт до 17:40 · Анна
 * Петрова». Who leads it tells two of one name apart.
 */
export function LessonChoiceRow({ entry, onOpen, divider, inset, testID }: LessonChoiceRowProps) {
  const { m, locale, zone } = useI18n();
  const { lesson } = entry;
  const { teacherNames } = lesson;
  const copy = m.student.schedule;
  const name = studentLessonName(lesson, copy.individual);
  const t = m.studentWork.lesson;
  const state = openLessonState(entry, locale, zone, { liveUntil: t.liveUntil, starts: t.starts, handInUntil: t.handInUntil });
  const leaders = teacherNames.length > 2 ? format(copy.leadersMore, { name: teacherNames[0] ?? '', n: teacherNames.length - 1 }) : teacherNames.join(', ');
  return (
    <ListRow
      title={nameLines(name)}
      titleLines={3}
      subtitle={joinFacts([state, keepNames(leaders, teacherNames)])}
      subtitleLines={2}
      accessibilityLabel={accessibilityLabelOf([name, state, teacherNames.join(', ')])}
      chevron
      divider={divider}
      inset={inset}
      onPress={() => onOpen(lesson.id)}
      testID={testID}
    />
  );
}
