// The forms of the planner that wait for the teacher when he looks at another page or the app is closed (`useKeptForm`): a lesson for one
// student (`lesson`, by his id), the open lesson (`openLesson`) and a homework (`homework`, by the source of the form). What each of them
// holds, how a begun one is told from an untouched one, and what is no longer true of it when it is opened again. Pure — unit-tested in
// tests/planner-begun-forms.test.ts.
import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';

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
};

export type OpenLessonDraft = { when: LessonWhen; capacity: number; teacherId: string };

export type HomeworkDraft = {
  studentName: string;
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

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string[] => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isMode = (value: unknown): value is ComposeMode | null => value === null || value === 'ai' || value === 'manual';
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
    isWords(value.numberIds)
  );
}

export function isOpenDraft(value: unknown): value is OpenLessonDraft {
  return isRecord(value) && isWhen(value.when) && typeof value.capacity === 'number' && typeof value.teacherId === 'string';
}

export function isHomeworkDraft(value: unknown): value is HomeworkDraft {
  return (
    isRecord(value) &&
    typeof value.studentName === 'string' &&
    isRecord(value.choices) &&
    Object.values(value.choices).every((entry) => typeof entry === 'boolean') &&
    typeof value.deadlineAt === 'string' &&
    isMode(value.mode) &&
    typeof value.dailyMinutes === 'number' &&
    typeof value.teacherNote === 'string' &&
    isWords(value.numberIds)
  );
}

/** The form stands as it opened: whose it is does not count. Every change of it is one, or the field would jump back under the finger. */
export function sameForm<T extends object>(left: T, right: T): boolean {
  const bare = (form: T) => JSON.stringify({ ...form, studentName: undefined }, (_key, value: unknown) => (isRecord(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value));
  return bare(left) === bare(right);
}

/** A day or an hour that has passed since the form was left: it is not offered again, the rest of the form stays. */
export function hasPassed(wallClock: string, now: Date): boolean {
  const value = wallClock.trim();
  return value !== '' && !pickerTimeMissing(value) && pickerValueInPast(value, now);
}

/** Something that would have to be typed or picked again: a mode, a length or the number of places alone is no begun lesson. */
export function isBegunLesson(draft: SoloLessonDraft): boolean {
  return draft.when.startsAt !== '' || draft.when.title.trim() !== '' || draft.note.trim() !== '' || draft.numberIds.length > 0;
}

/** The same of the open lesson. */
export function isBegunOpenLesson(draft: OpenLessonDraft): boolean {
  return draft.when.startsAt !== '' || draft.when.title.trim() !== '';
}

export function isBegunHomework(draft: HomeworkDraft): boolean {
  return draft.deadlineAt !== '' || draft.teacherNote.trim() !== '' || draft.numberIds.length > 0;
}
