// How a lesson ended for one student, in the same words on «Сводка» and on «Занятия» of his card: «не был», «был · не успел 7 из 7»,
// «засчитано 5 из 7». No React, no RN imports — unit-tested in tests/teacher-about-logic.test.ts.
import type { AttendanceStatus, TeacherStudentLesson } from '@/api/types';
import { attendanceLabelFor } from '@/domain/attendance';
import { joinCounts } from '@/domain/join-counts';
import { guessNameGender } from '@/domain/person-name';
import type { MobileDictionary } from '@/i18n';
import { format, type Dictionary } from '@/lib/i18n';

/** The results of the student's numbers of one lesson, counted. */
export type LessonMarks = { total: number; solved: number; partial: number; notSolved: number; skipped: number; unmarked: number };

export function lessonMarks(items: readonly Pick<TeacherStudentLesson['items'][number], 'result'>[]): LessonMarks {
  const count = (result: string | null) => items.filter((item) => item.result === result).length;
  return { total: items.length, solved: count('SOLVED'), partial: count('PARTIAL'), notSolved: count('NOT_SOLVED'), skipped: count('SKIPPED'), unmarked: count(null) };
}

/** He was at work on some number of the lesson: then he was there, and the results speak for themselves. */
export function hasResults(marks: LessonMarks): boolean {
  return marks.solved + marks.partial + marks.notSolved > 0;
}

/**
 * Nothing in the results says whether the student was there: every number was closed as «не успел», or there were none. The clock writes
 * the same for one who did not come, and a parent was told something untrue by it twice (Анна) — so the attendance is asked.
 */
export function asksAttendance(marks: LessonMarks): boolean {
  return marks.skipped === marks.total;
}

type OutcomeTexts = { dict: Dictionary; m: MobileDictionary };

/** «не успел 7» / «не успела 7»; of a name that does not tell — the site's «без попытки 7». */
export function skippedWord(studentName: string, { dict, m }: OutcomeTexts): string {
  const gender = guessNameGender(studentName);
  return gender === 'female' ? m.teacher.card.skippedShe : gender === 'male' ? m.teacher.card.skippedHe : dict.students.about.counts.skipped;
}

export type LessonOutcome = {
  text: string;
  /** The attendance was never marked: that is for the teacher to do. */
  toMark: boolean;
};

/**
 * What the attendance says of a lesson without a result: «не был», «не был, по уважительной», «посещаемость не отмечена», «был, без
 * номеров», «был · не успел 7 из 7».
 */
export function attendanceOutcome(attendance: AttendanceStatus, marks: LessonMarks, studentName: string, texts: OutcomeTexts): LessonOutcome {
  const { dict, m } = texts;
  const { labels } = dict.planner.attendance;
  const word = (status: AttendanceStatus) => attendanceLabelFor(labels[status], studentName);
  if (attendance === 'UNKNOWN') return { text: m.teacher.card.notMarked, toMark: true };
  if (attendance === 'ABSENT') return { text: word('ABSENT'), toMark: false };
  if (attendance === 'EXCUSED') return { text: `${word('ABSENT')}, ${word('EXCUSED')}`, toMark: false };
  if (marks.total === 0) return { text: format(m.teacher.card.presentNothing, { attendance: word(attendance) }), toMark: false };
  const t = dict.students.about;
  const rest = marks.skipped > 0 ? format(t.current.lessonResult, { counts: joinCounts([[marks.skipped, skippedWord(studentName, texts)]]), total: marks.total }) : format(t.current.lessonPartlyMarked, { n: marks.unmarked });
  return { text: `${word(attendance)} · ${rest}`, toMark: false };
}

/**
 * How a lesson that is over ended for him: «засчитано 5 из 7» when he was at work on it, else what the attendance says. Null — that is
 * not known yet.
 */
export function lessonOutcome(marks: LessonMarks, attendance: AttendanceStatus | undefined, studentName: string, texts: OutcomeTexts): LessonOutcome | null {
  if (hasResults(marks)) return { text: format(texts.m.teacher.card.countedOf, { n: marks.solved + marks.partial, total: marks.total }), toMark: false };
  return attendance === undefined ? null : attendanceOutcome(attendance, marks, studentName, texts);
}
