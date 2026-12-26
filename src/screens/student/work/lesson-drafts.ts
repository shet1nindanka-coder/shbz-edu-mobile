/**
 * The shots of a lesson that were taken and not sent yet, by number. Closing the window «Решение № 402» to read the statement
 * once more used to throw them away without a word; now they wait for their number until they are sent, taken off with their ✕
 * or the lesson is left. No React: `tests/student-lesson-drafts.test.ts`.
 */
import type { LessonItemDto, PhotoUpload } from '@/api/types';

export type LessonDrafts = Readonly<Record<string, readonly PhotoUpload[]>>;

export const NO_DRAFTS: LessonDrafts = {};

export function draftOf(drafts: LessonDrafts, itemId: string | null | undefined): readonly PhotoUpload[] {
  return (itemId && drafts[itemId]) || [];
}

/** At most `max` shots, in the order they were taken. */
export function addShots(drafts: LessonDrafts, itemId: string, shots: readonly PhotoUpload[], max: number): LessonDrafts {
  return { ...drafts, [itemId]: [...draftOf(drafts, itemId), ...shots].slice(0, max) };
}

export function removeShot(drafts: LessonDrafts, itemId: string, index: number): LessonDrafts {
  return { ...drafts, [itemId]: draftOf(drafts, itemId).filter((_, position) => position !== index) };
}

export function withoutDraft(drafts: LessonDrafts, itemId: string): LessonDrafts {
  const { [itemId]: _sent, ...rest } = drafts;
  return rest;
}

/** Shots of a number that has been closed meanwhile, or taken out of the set, have nowhere to go. The same object when all may stay. */
export function openDrafts(drafts: LessonDrafts, items: readonly Pick<LessonItemDto, 'id' | 'closed'>[]): LessonDrafts {
  const open = new Set(items.filter((item) => !item.closed).map((item) => item.id));
  const gone = Object.keys(drafts).filter((itemId) => !open.has(itemId));
  return gone.length === 0 ? drafts : Object.fromEntries(Object.entries(drafts).filter(([itemId]) => open.has(itemId)));
}
