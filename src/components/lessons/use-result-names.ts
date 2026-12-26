import type { LessonItemResult } from '@/api/types';
import { guessNameGender } from '@/domain/person-name';
import { useI18n } from '@/i18n';

export type LessonResultNames = Record<LessonItemResult, string>;

/**
 * The four marks of a lesson in the gender of the student, as the attendance chip over them: «решила», «не решила», «не успела» of a
 * girl. For a boy and for a name that cannot be told — the site's words. The same on the page of the lesson and in «Занятия» of a
 * student's card. Where several people are meant, and in the PDFs and the journal, the words stay the site's.
 */
export function useResultNames(): (studentName: string) => LessonResultNames {
  const { dict, m } = useI18n();
  return (studentName) => (guessNameGender(studentName) === 'female' ? m.planner.lessonBoard.resultsHer : dict.students.lessonResult);
}
