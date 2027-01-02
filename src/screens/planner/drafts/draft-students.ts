// [MOBILE] Whom «Новое ДЗ» is for when there is more than one (102 · 2.1): who stands in the form, what a press in «Кому ДЗ» changes, which rows that
// sheet has. The site takes up to thirty students for one draft and lets its form name one. Pure — unit-tested in tests/planner-draft-students.test.ts.
import { LIMITS } from '@/api/types/limits';

import type { AddedStudent, HomeworkDraft } from '../shared/begun-forms';

/** So many students one draft takes (`400 tooManyStudents`). */
export const MAX_DRAFT_STUDENTS = LIMITS.maxStudentsPerLesson;

/** Everybody the form has a row for, ticked or not: of a lesson its participants, else the student it was opened for and whoever was added to him. */
export function studentsOfForm<T extends AddedStudent>(members: readonly T[], others: readonly AddedStudent[] = []): AddedStudent[] {
  const known = new Set(members.map(({ id }) => id));
  return [...members, ...others.filter(({ id }) => !known.has(id))];
}

/** Who is ticked in the sheet. The first one too may be unticked there while nobody else is ticked yet: that is how one student is changed for another. */
export function sheetTicks(draft: Pick<HomeworkDraft, 'choices' | 'others'>, first: AddedStudent): AddedStudent[] {
  return studentsOfForm([first], draft.others).filter(({ id }) => draft.choices[id] !== false);
}

/**
 * A press on a row of the sheet. Its ticks are the list: whoever is not ticked there — also one who was unticked in the form before — leaves it. The
 * student the form was opened for stays as a row: the address names him.
 */
export function withTick(draft: HomeworkDraft, firstId: string, student: AddedStudent, checked: boolean): HomeworkDraft {
  const known = draft.others ?? [];
  const isNew = checked && student.id !== firstId && !known.some(({ id }) => id === student.id);
  const all = isNew ? [...known, { id: student.id, name: student.name, login: student.login }] : known;
  const others = all.filter(({ id }) => (id === student.id ? checked : draft.choices[id] !== false));
  const firstTicked = student.id === firstId ? checked : draft.choices[firstId] !== false;
  return { ...draft, others: orNone(others), choices: firstTicked ? {} : { [firstId]: false } };
}

/** The sheet is closed with nobody added: the homework is for the student the form was opened for, as before it was opened. The same form otherwise. */
export function withSheetClosed(draft: HomeworkDraft): HomeworkDraft {
  return (draft.others ?? []).length > 0 || Object.keys(draft.choices).length === 0 ? draft : { ...draft, choices: {} };
}

/** Students whose accounts are gone (`404` of their form) leave the list. */
export function withoutStudents(draft: HomeworkDraft, goneIds: readonly string[]): HomeworkDraft {
  return withSheetClosed({ ...draft, others: orNone((draft.others ?? []).filter(({ id }) => !goneIds.includes(id))) });
}

/** None is stored as absent: a form nobody was added to stays an untouched one (`sameForm`). */
function orNone(others: readonly AddedStudent[]): readonly AddedStudent[] | undefined {
  return others.length > 0 ? others : undefined;
}

/** Whom a begun form is for, by the id of the student it waits for: «Продолжить: Вера, Кирилл, Саша». With nobody ticked — everybody in it. */
export function begunStudentNames(draft: Pick<HomeworkDraft, 'studentName' | 'choices' | 'others'>, firstId: string): string[] {
  const first = { id: firstId, name: draft.studentName, login: null };
  const ticked = sheetTicks(draft, first);
  return (ticked.length > 0 ? ticked : studentsOfForm([first], draft.others)).map(({ name }) => name);
}

/** Who stands over the list: the ticked ones, in the order they came; whoever stood there stays, or his row would leave the finger that unticks it. */
export function topOfSheet(stood: readonly AddedStudent[], ticked: readonly AddedStudent[]): AddedStudent[] {
  return studentsOfForm(stood, ticked);
}

/**
 * The rows of the sheet: whoever was ticked when this list came stands first — also one the chosen tab does not have —, then the others in the server's
 * order, each once. A search shows only whom it has found.
 */
export function rowsOfSheet(top: readonly AddedStudent[], found: readonly AddedStudent[], searching: boolean): AddedStudent[] {
  const ids = new Set(found.map(({ id }) => id));
  return studentsOfForm(searching ? top.filter(({ id }) => ids.has(id)) : top, found);
}

/** Whom Enter in the search ticks: the only one it has found, and never one who is ticked — it takes nobody away (`recipientOfEnter` of the broadcast). */
export function studentOfEnter(found: readonly AddedStudent[], ticked: readonly AddedStudent[]): AddedStudent | null {
  const [only] = found;
  return only !== undefined && found.length === 1 && ticked.length < MAX_DRAFT_STUDENTS && !ticked.some(({ id }) => id === only.id) ? only : null;
}
