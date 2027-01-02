// Marks the server has not taken. A mark is drawn at once and goes back when it is refused; why — was said in the window of that
// number alone, and a teacher who had closed it («Полине два, Захару один») went home with marks nobody had. Nothing is sent again by
// itself (96 R38), so the app remembers which mark of whom was lost and offers one press: `<LostMarksToast>` (`@/components/lost-marks`).
//
// Why it was refused and how long marks have to wait are kept here too, not in the page that has sent it: a number of a lesson is marked on two pages, and the
// press of one goes with the request of the other, so the page the teacher looked at said neither (101 §10.1).
//
// Memory only: a mark is made with the pupil before the eyes, not a day later. Emptied by a sign-out and by a reset of the demo data
// (`forgetHomeworkMemory`). Pure module (no React): the hook lives in `use-lost-marks.ts`. Every change makes new objects, so a
// snapshot handed to a component is never changed under it (the React Compiler rule of CLAUDE.md).

import { retryAfterOf } from '@/api/errors';

/** What is marked. Each has one allowance of its own at the server, whatever lesson or student it is. */
export type MarksKind = 'lesson' | 'homework';

/** Where the marks belong: the board of a lesson, the homework of a student. */
export type LostMarkScope = `${MarksKind}:${string}`;

export type LostMark = {
  /** What is marked: the item of a lesson, the number of a homework. One lost mark each, the latest. */
  key: string;
  number: string;
  /** Whose number it is, in a class; null — the page is about one student, and his name stands on it. */
  who: { id: string; name: string } | null;
  /** The mark that was pressed; null — it was to be taken off. */
  value: string | null;
  /** When it was lost, epoch ms of the device: a read made after that may show it (`settleLostMarks`). */
  at: number;
  /**
   * Of a homework: what the teacher had before him at the press — the newest photo, the doubts the mark has answered. «Повторить» sends that
   * and not what has come since: a mark closes only the photos he has seen (99 §5.2), and the student read «Проверены учителем» over one
   * nobody had opened.
   */
  pressed?: { photosSeenAt: string | null; answers: readonly string[] };
  /** The error it was refused with: each page says it in its own words (`refusalText` of `@/components/lost-marks`). Absent — they have been read (`forgetRefusals`). */
  refusal?: unknown;
};

/** Marks may be sent again `seconds` after `at` (`useMarksWait` of `@/components/lost-marks`). */
export type MarksWait = { readonly seconds: number; readonly at: number };

const NONE: readonly LostMark[] = [];
let scopes: ReadonlyMap<LostMarkScope, readonly LostMark[]> = new Map();
let waits: ReadonlyMap<MarksKind, MarksWait> = new Map();
/** Grows with every sign-out and every reset of the demo data. */
let session = 0;
const listeners = new Set<() => void>();

function put(scope: LostMarkScope, marks: readonly LostMark[]): void {
  const next = new Map(scopes);
  if (marks.length > 0) next.set(scope, marks);
  else next.delete(scope);
  scopes = next;
  // A copy: a listener may unsubscribe while it is being called.
  for (const listener of [...listeners]) listener();
}

/** In the order they were lost; the same array until something changes. */
export function lostMarksOf(scope: LostMarkScope): readonly LostMark[] {
  return scopes.get(scope) ?? NONE;
}

/** What the last refusal that named a wait has said, of all lessons or of all homeworks; null — none has. The same object until the next one. */
export function marksWaitOf(kind: MarksKind): MarksWait | null {
  return waits.get(kind) ?? null;
}

/** A mark was not saved. An older one of the same number goes: the last press counts. Where the server has named a wait, all marks of this kind wait. */
export function keepLostMark(scope: LostMarkScope, mark: LostMark): void {
  const seconds = retryAfterOf(mark.refusal);
  if (seconds > 0) waits = new Map(waits).set(scope.startsWith('lesson:') ? 'lesson' : 'homework', { seconds, at: mark.at });
  put(scope, [...lostMarksOf(scope).filter(({ key }) => key !== mark.key), mark]);
}

/** The number has been marked after all, or marked anew. */
export function dropLostMark(scope: LostMarkScope, key: string): void {
  const marks = lostMarksOf(scope);
  if (marks.some((mark) => mark.key === key)) put(scope, marks.filter((mark) => mark.key !== key));
}

/** What the server said about the marks of one pupil has been read, or he is at something else: they are lost all the same, and only that is said of them. */
export function forgetRefusals(scope: LostMarkScope, whoId: string): void {
  const marks = lostMarksOf(scope);
  const told = ({ who, refusal }: LostMark) => who?.id === whoId && refusal !== undefined;
  if (marks.some(told)) put(scope, marks.map((mark) => (told(mark) ? { ...mark, refusal: undefined } : mark)));
}

/**
 * The page has been read at `readAt` (`dataUpdatedAt`). A mark lost before that and seen there was not lost: the server had it, only
 * its answer did not come. `valueOf` — the mark of a number on that page, undefined when the number is not there any more: nothing is left to mark, nor a place
 * to say why it was refused (`gone`).
 */
export function settleLostMarks(
  scope: LostMarkScope,
  readAt: number,
  valueOf: (key: string, mark: LostMark) => string | null | undefined,
  gone?: (mark: LostMark) => void,
): void {
  const marks = lostMarksOf(scope);
  const left = marks.filter((mark) => {
    if (readAt <= mark.at) return true;
    const now = valueOf(mark.key, mark);
    if (now === undefined) gone?.(mark);
    return now !== undefined && now !== mark.value;
  });
  if (left.length < marks.length) put(scope, left);
}

/** ✕ on the card of one page; without a scope — everything: the next account must not see the marks of this one. */
export function clearLostMarks(scope?: LostMarkScope): void {
  if (scope !== undefined) {
    if (scopes.has(scope)) put(scope, NONE);
    return;
  }
  session += 1;
  if (scopes.size === 0 && waits.size === 0) return;
  scopes = new Map();
  waits = new Map();
  for (const listener of [...listeners]) listener();
}

/** Whose presses these are (`createLastPress`): a mark that is refused after the sign-out is not put into the memory that has just been emptied. */
export const marksSession = (): number => session;

export function subscribeLostMarks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
