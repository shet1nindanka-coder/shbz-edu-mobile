import type { HomeworkPlanNewModel } from '@/api/types';
import type { PickerTopic } from '@/components/lesson-number-picker';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { useI18n } from '@/i18n';

import type { AddedStudent } from '../shared/begun-forms';
import { formPickerTopics, groupPickerTopics } from './drafts-logic';
import { useGroupNumbers } from './use-group-numbers';

export type FormNumbers = {
  /** The topics of the picker for those who are ticked. */
  topics: PickerTopic[];
  /** The cards can be drawn and will not change under the finger. */
  settled: boolean;
  /** The topic the student, or the first of several, works on now; null — not known. */
  openingTopicId: string | null;
  /** Of a student who was added: the AI may not read about him. */
  isByNoteOnly: (studentId: string) => boolean;
  /** Added students who have no account any more. */
  goneIds: readonly string[];
};

/**
 * What «Новое ДЗ» knows of the numbers for whoever is ticked in it: of one student his marks, with what the server does not mark in the form — a lesson that
 * still holds the number, a homework that is overdue (`useStudentNumberFacts`) —, of several by name whom a number does not fit (102 · 2.1). It is asked for
 * as the form opens: chosen by hand, the numbers have it already, and no line comes under a card that is being read.
 *
 * `first` — the only one the form came for, whose marks are in it; null — several of a lesson: nobody's are, and they are read only for a set made `byHand`.
 */
export function useFormNumbers(
  form: HomeworkPlanNewModel,
  first: AddedStudent | null,
  students: readonly AddedStudent[],
  tickedIds: readonly string[],
  byHand: boolean,
): FormNumbers {
  const { dict, m } = useI18n();
  const asks = first !== null || byHand;
  const asked = first === null ? tickedIds : students.flatMap(({ id }) => (id === first.id ? [] : [id]));
  const group = useGroupNumbers(asked, tickedIds, asks);

  const ticked = students.filter(({ id }) => tickedIds.includes(id));
  const alone = ticked.length === 1 ? ticked[0] : undefined;
  // Of several only the topic of the first is taken from it: four reads for each of them would be asked for one line.
  const facts = useStudentNumberFacts((alone ?? students[0])?.id ?? null, asks);

  const ownForm = (id: string) => (id === first?.id ? form : group.formOf(id));
  const own = alone ? ownForm(alone.id) : null;
  const topics = own
    ? formPickerTopics(own.topics, dict.planner.homeworkPlans.board.solvedBlocked, facts.settled ? facts : null)
    : groupPickerTopics(form.topics, ticked.length > 1 ? ticked.map(({ id, name }) => ({ name, topics: ownForm(id)?.topics ?? null })) : [], {
        ...m.planner.draftNew,
        andMore: m.planner.lessonBoard.finish.andMore,
      });

  return { topics, settled: facts.settled && group.settled, openingTopicId: facts.openingTopicId, isByNoteOnly: group.isByNoteOnly, goneIds: group.goneIds };
}
