// The caption of a row in a list of students goes by what the list was asked for. The same for «Ученики» and the developer's «Аккаунты».
// No React — unit-tested in tests/teacher-list-state.test.ts.
import type { AccountStudentRow, TeacherStudentRow } from '@/api/types';
import { keepTogether } from '@/domain/keep-together';
import { guessNameGender } from '@/domain/person-name';
import { describeHomeworkDue, describeLastActive, studentRowDetailParts } from '@/domain/student-row-details';
import type { DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n';
import { format, type Dictionary, type Locale } from '@/lib/i18n';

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
 *
 * `withOther` — the lesson is with another teacher (`isOtherTeachersLesson`): one phrase with it, «занятие завтра в 16:00, не у вас».
 */
export function studentRowTexts(
  student: Row,
  { asked, namesake, withOther = false, now, locale, zone }: { asked: AskedFact; namesake: boolean; withOther?: boolean; now: number; locale: Locale; zone: DisplayZone },
  dict: Dictionary,
  m: MobileDictionary,
): { caption: string | undefined; details: string } {
  const t = dict.students.row;
  const [first, ...others] = studentRowDetailParts(student, student.name, now, locale, t, zone);
  // The lesson is the first of them, when there is one.
  const notYours = withOther && student.nextLessonAt !== null && first !== undefined;
  const parts = first === undefined ? [] : [notYours ? `${first}, ${m.teacher.card.withOther}` : first, ...others];
  const answer =
    asked === 'activity'
      ? student.lastActiveAt !== null
        ? describeLastActive(student.lastActiveAt, student.name, now, locale, zone, t)
        : m.teacher.card.notStarted[guessNameGender(student.name) ?? 'unknown']
      : asked === 'homework' && student.homeworkDueAt !== null
        ? describeHomeworkDue(student.homeworkDueAt, locale, zone, t)
        : null;
  return {
    caption: namesake ? [student.email, answer].filter(Boolean).join(' · ') : (answer ?? (notYours ? format(m.teacher.students.notYours, { lesson: keepTogether(first) }) : first)),
    details: [...parts, ...(answer !== null && !parts.includes(answer) ? [answer] : [])].join(' · '),
  };
}
