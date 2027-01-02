// The forms of the planner that wait for the teacher when he looks at another page or the app is closed (`useKeptForm`): a lesson for one
// student (`lesson`, by his id), the open lesson (`openLesson`) and a homework (`homework`, by the source of the form). What each of them
// holds, how a begun one is told from an untouched one, and what is no longer true of it when it is opened again. Pure — unit-tested in
// tests/planner-begun-forms.test.ts.
import { isPickerDayBeforeToday, parsePickerValue, pickerValueInPast } from '@/domain/datetime-picker-value';

import { CAPACITY_DEFAULT, EMPTY_LESSON_WHEN, type ComposeMode, type LessonWhen } from '../lessons/new-lesson-logic';

export type SoloLessonDraft = {
  /** «Продолжить: Вера Гришина» of the chooser, which has only the id of the form. */
  studentName: string;
  when: LessonWhen;
  /** null — the mode the form opens with by itself. */
  mode: ComposeMode | null;
  /** Absent — the speed follows the profile of the student. */
  speed?: number | null;
  note: string;
  numberIds: string[];
} & AskedDay;

/**
 * [MOBILE] The day of the schedule under which «Составить» was pressed (102 · 4.3). While it is all that stands in the field of the start, nobody has
 * picked anything: it is no begun lesson.
 */
type AskedDay = { askedDay?: string };

export type OpenLessonDraft = { when: LessonWhen; capacity: number; teacherId: string } & AskedDay;

/** A student «Новое ДЗ» was opened without and who was added to it: what his row says before anything has been read of him. */
export type AddedStudent = { id: string; name: string; login: string | null };

export type HomeworkDraft = {
  studentName: string;
  /**
   * [MOBILE] Who gets the same homework beside the student of the route (102 · 2.1), in the order they were added; never empty, never in a form from a
   * lesson. The address keeps the first one alone, so a turn, another page or a closed app loses nobody.
   */
  others?: readonly AddedStudent[];
  /** Only what the teacher has ticked or unticked himself: who is given homework by default is known when the lesson is read. */
  choices: Readonly<Record<string, boolean>>;
  /** Device wall clock, or "". */
  deadlineAt: string;
  mode: ComposeMode | null;
  dailyMinutes: number;
  teacherNote: string;
  numberIds: readonly string[];
};

export const EMPTY_SOLO: SoloLessonDraft = { studentName: '', when: EMPTY_LESSON_WHEN, mode: null, note: '', numberIds: [] };
export const EMPTY_OPEN: OpenLessonDraft = { when: EMPTY_LESSON_WHEN, capacity: CAPACITY_DEFAULT, teacherId: '' };

/** The untouched form as it opens from a day of the schedule: that day, and no hour — the time is picked by hand (owner 09.12.2026). */
export function emptyFor<T extends { when: LessonWhen } & AskedDay>(empty: T, day: string | undefined): T {
  return day === undefined ? empty : { ...empty, askedDay: day, when: { ...empty.when, startsAt: day } };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isMode = (value: unknown): value is ComposeMode | null => value === null || value === 'ai' || value === 'manual';
const isAdded = (value: unknown): value is AddedStudent =>
  isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' && (value.login === null || typeof value.login === 'string');
const isAskedDay = (value: Record<string, unknown>) => value.askedDay === undefined || typeof value.askedDay === 'string';
const isWhen = (value: unknown): value is LessonWhen =>
  isRecord(value) && typeof value.startsAt === 'string' && typeof value.durationMinutes === 'number' && typeof value.title === 'string';

export function isSoloDraft(value: unknown): value is SoloLessonDraft {
  return (
    isRecord(value) &&
    typeof value.studentName === 'string' &&
    isWhen(value.when) &&
    isMode(value.mode) &&
    (value.speed === undefined || value.speed === null || typeof value.speed === 'number') &&
    typeof value.note === 'string' &&
    isWords(value.numberIds) &&
    isAskedDay(value)
  );
}

export function isOpenDraft(value: unknown): value is OpenLessonDraft {
  return isRecord(value) && isWhen(value.when) && typeof value.capacity === 'number' && typeof value.teacherId === 'string' && isAskedDay(value);
}

export function isHomeworkDraft(value: unknown): value is HomeworkDraft {
  return (
    isRecord(value) &&
    typeof value.studentName === 'string' &&
    // A form of an older build has none.
    (value.others === undefined || (Array.isArray(value.others) && value.others.every(isAdded))) &&
    isRecord(value.choices) &&
    Object.values(value.choices).every((entry) => typeof entry === 'boolean') &&
    typeof value.deadlineAt === 'string' &&
    isMode(value.mode) &&
    typeof value.dailyMinutes === 'number' &&
    typeof value.teacherNote === 'string' &&
    isWords(value.numberIds)
  );
}

/** The form stands as it opened: whose it is and which day it was asked for do not count. Every change of it is one, or the field would jump back under the finger. */
export function sameForm<T extends object>(left: T, right: T): boolean {
  const bare = (form: T) => JSON.stringify({ ...form, studentName: undefined, askedDay: undefined }, (_key, value: unknown) => (isRecord(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value));
  return bare(left) === bare(right);
}

/** A day or an hour that has passed since the form was left: it is not offered again, the rest of the form stays. */
export function hasPassed(wallClock: string, now: Date): boolean {
  const picked = parsePickerValue(wallClock.trim());
  if (picked === null) return false;
  return picked.hasTime ? pickerValueInPast(wallClock.trim(), now) : isPickerDayBeforeToday(picked.date, now);
}

/** A start somebody has picked: not the bare day he came from. */
const hasOwnStart = ({ when, askedDay }: { when: LessonWhen } & AskedDay) => when.startsAt !== '' && when.startsAt !== askedDay;

/** Something that would have to be typed or picked again: a mode, a length or the number of places alone is no begun lesson. */
export function isBegunLesson(draft: SoloLessonDraft): boolean {
  return hasOwnStart(draft) || draft.when.title.trim() !== '' || draft.note.trim() !== '' || draft.numberIds.length > 0;
}

/** The same of the open lesson. */
export function isBegunOpenLesson(draft: OpenLessonDraft): boolean {
  return hasOwnStart(draft) || draft.when.title.trim() !== '';
}

/**
 * A lesson form that was left, as it is opened again. Its start is dropped when it has passed. Asked for a `day` of the schedule (102 · 4.3) the form
 * takes that day in the place of another one; on that very day it keeps its hour. Opened without one, it does not come back with the day of an earlier
 * «Составить» while nothing is begun in it. The same form, the same object: there is nothing to write then.
 */
export function reopened<T extends { when: LessonWhen } & AskedDay>(draft: T, { day, now, isBegun }: { day: string | undefined; now: Date; isBegun: (draft: T) => boolean }): T {
  const { startsAt } = draft.when;
  const own = hasPassed(startsAt, now) ? '' : startsAt;
  const start = day === undefined ? (own === draft.askedDay && !isBegun(draft) ? '' : own) : own.slice(0, 10) === day ? own : day;
  return start === startsAt ? draft : { ...draft, askedDay: day, when: { ...draft.when, startsAt: start } };
}

export function isBegunHomework(draft: HomeworkDraft): boolean {
  return draft.deadlineAt !== '' || draft.teacherNote.trim() !== '' || draft.numberIds.length > 0 || (draft.others ?? []).length > 0;
}
