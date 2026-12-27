// The caption of a row in a list of students goes by what the list was asked for. The same for «Ученики» and the developer's «Аккаунты».
// No React — unit-tested in tests/teacher-list-state.test.ts.
import type { AccountStudentRow, TeacherStudentRow } from '@/api/types';
import { guessNameGender } from '@/domain/person-name';
import { describeHomeworkDue, describeLastActive, studentRowDetailParts } from '@/domain/student-row-details';
import type { DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import type { Dictionary, Locale } from '@/lib/i18n';

/** What the filters ask about: when he was at work last, or till when his homework is. */
export type AskedFact = 'activity' | 'homework' | null;

/** «Нет ДЗ в работе» asks nothing a row could answer. */
export function askedOf(filters: { activity: string | null; hw: string | null }): AskedFact {
  if (filters.activity !== null) return 'activity';
  return filters.hw === 'has' ? 'homework' : null;
}

type Row = Pick<TeacherStudentRow & AccountStudentRow, 'name' | 'email' | 'nextLessonAt' | 'homeworkDueAt' | 'redCount' | 'lastActiveAt'>;

/**
 * The caption of a student and the whole line for a screen reader. Usually it is the first of lesson → homework → not solved → activity;
 * under «Не занимались 2+ недели» every row said when his lesson is, and one had to open the cards to see who had left (Игорь). Of
 * two namesakes the login stays, and the answer stands after it.
 */
export function studentRowTexts(
  student: Row,
  { asked, namesake, now, locale, zone }: { asked: AskedFact; namesake: boolean; now: number; locale: Locale; zone: DisplayZone },
  dict: Dictionary,
  m: MobileDictionary,
): { caption: string | undefined; details: string } {
  const t = dict.students.row;
  const parts = studentRowDetailParts(student, student.name, now, locale, t, zone);
  const answer =
    asked === 'activity'
      ? student.lastActiveAt !== null
        ? describeLastActive(student.lastActiveAt, student.name, now, locale, zone, t)
        : m.teacher.card.notStarted[guessNameGender(student.name) ?? 'unknown']
      : asked === 'homework' && student.homeworkDueAt !== null
        ? describeHomeworkDue(student.homeworkDueAt, locale, zone, t)
        : null;
  return {
    caption: namesake ? [student.email, answer].filter(Boolean).join(' · ') : (answer ?? parts[0]),
    details: [...parts, ...(answer !== null && !parts.includes(answer) ? [answer] : [])].join(' · '),
  };
}
