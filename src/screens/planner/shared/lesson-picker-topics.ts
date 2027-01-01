// The cards of a LESSON's number picker, one rule for a new lesson and for «+ Добавить номер» of its page. A lesson may repeat a number that
// counts as done: it stands folded after the others and can be picked. (A homework takes no such number: `drafts/drafts-logic`.)
// No React — unit-tested in tests/planner-new-lesson.test.ts and tests/planner-board.test.ts.
import type { PickerNumber, PickerTopic } from '@/components/lesson-number-picker/logic';
import type { StudentNumberFacts } from '@/components/student-number-facts';
import { isCountedAsSolved } from '@/domain/homework-solved';

export type LessonPickerFacts = Pick<StudentNumberFacts, 'statusOf' | 'noteOf'> & Partial<Pick<StudentNumberFacts, 'isOnLesson' | 'isOnLessonAhead' | 'isGiven'>>;

/**
 * A number with what is known of the student it is picked for. His mark comes with the number where the server has sent it, else from
 * `facts`; without either the card has no badge.
 */
export function lessonPickerNumber(number: PickerNumber, facts: LessonPickerFacts | undefined): PickerNumber {
  const status = number.status === undefined ? facts?.statusOf(number.id) : number.status;
  const counted = isCountedAsSolved(status);
  const note = counted ? null : (facts?.noteOf(number.id) ?? null);
  // «Уже был на занятии · на занятии вчера, ещё без отметки» says one lesson twice. A note about a homework takes nothing away.
  const isNoted = note !== null && (number.lessonMark === 'past' ? facts?.isOnLesson?.(number.id) : facts?.isOnLessonAhead?.(number.id)) === true;
  return {
    ...number,
    status,
    counted,
    // Known of the lessons and the homeworks that are over as well; not known — the picker tells it by the two marks of the card.
    ...(facts?.isGiven ? { given: facts.isGiven(number.id) } : {}),
    note,
    lessonMark: isNoted ? null : (number.lessonMark ?? null),
    // Done there already: until when it was given is no news.
    inHomeworkUntil: counted ? null : (number.inHomeworkUntil ?? null),
  };
}

/** The topics of a new lesson (`composeTopics` of the form): his marks came with them, his lessons and homeworks with `facts`. */
export function composePickerTopics(topics: readonly PickerTopic[], facts: LessonPickerFacts | undefined): PickerTopic[] {
  return topics.map((topic) => ({ ...topic, numbers: topic.numbers.map((number) => lessonPickerNumber(number, facts)) }));
}
