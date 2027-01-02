import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';

import { BegunCard, useBegunForm, type BegunForm } from '../shared/begun-card';
import { hasPassed, isBegunHomework, isHomeworkDraft, type HomeworkDraft } from '../shared/begun-forms';
import { useWallClockText } from '../shared/use-wall-clock-text';
import { begunStudentNames } from './draft-students';
import { namesInLine } from './drafts-logic';

const BEGUN = 'student-';
const isBegun = (id: string, value: unknown): value is HomeworkDraft => id.startsWith(BEGUN) && isHomeworkDraft(value) && isBegunHomework(value);

/** The homework that was begun last and not made; null — none. One from the results of a lesson waits behind the button of that lesson. */
export function useBegunHomework(): BegunForm<HomeworkDraft> | null {
  return useBegunForm('homework', isBegun);
}

/**
 * «Продолжить: Софья Орлова»: over the students of «Новое ДЗ», and as the first thing on «Черновики ДЗ» — after a restart a teacher looked for
 * the homework he had begun among the ones he has not issued, and read that there are none (Игорь, round 10). Begun for several it names them,
 * «Продолжить: Вера, Кирилл, Саша», and opens the form of the first, where all of them are (102 · 2.1).
 */
export function BegunHomework({ onContinue, testID }: { onContinue: (studentId: string) => void; testID: string }) {
  const { dict, m, locale } = useI18n();
  const begun = useBegunHomework();
  const whenOf = useWallClockText();
  if (!begun) return null;
  const studentId = begun.id.slice(BEGUN.length);
  const names = begunStudentNames(begun.value, studentId);
  const { deadlineAt, numberIds, teacherNote } = begun.value;
  const deadline = hasPassed(deadlineAt, new Date()) ? null : whenOf(deadlineAt);
  const facts = [
    deadline ? keepTogether(format(dict.students.review.deadlineUntil, { date: deadline })) : null,
    numberIds.length > 0 ? plural(locale, numberIds.length, dict.planner.homeworkPlans.list.numberForms) : teacherNote.trim(),
  ];
  return (
    <BegunCard
      studentName={names.length > 1 ? namesInLine(names, m.planner.lessonBoard.finish.andMore) : (names[0] ?? '')}
      several={names.length > 1}
      facts={facts.flatMap((fact) => (fact ? [fact] : []))}
      onContinue={() => onContinue(studentId)}
      onDiscard={begun.discard}
      discardLabel={m.planner.draftNew.discard}
      testID={testID}
    />
  );
}
