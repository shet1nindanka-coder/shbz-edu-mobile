// Where one was on the whiteboard, kept while the app lives [MOBILE]: the page, the place and the scale of every page seen, whether a
// student follows the teacher, and which own lines can still be undone. The screen of the board goes with «К занятию», and everything
// it knew went with it. By the user as well: another account on the phone never gets it. Pure — `tests/board-memory.test.ts`.
import type { WhiteboardItem, WhiteboardRole, WhiteboardState } from '@/domain/whiteboard';

import type { UndoEntry } from './board-logic';
import type { SheetPlace } from './board-places';

export type BoardMemory = {
  page: number;
  /** By page: what was seen of it and at which scale. */
  places: ReadonlyMap<number, SheetPlace>;
  /** A student goes with the teacher; false — he had moved the board himself. */
  following: boolean;
  /** The ids of the own additions, one list per press of «Отменить», the last one at the end. */
  added: readonly (readonly string[])[];
};

const kept = new Map<string, BoardMemory>();
const keyOf = (userId: string, lessonId: string) => `${userId} ${lessonId}`;

export const recallBoard = (userId: string, lessonId: string): BoardMemory | null => kept.get(keyOf(userId, lessonId)) ?? null;

export function rememberBoard(userId: string, lessonId: string, memory: BoardMemory): void {
  kept.set(keyOf(userId, lessonId), memory);
}

/**
 * Of which boards it was told on this run of the app that everybody sees them (`m.board.shared`), by the user as well. Told as a board opens,
 * while it matters: to a student who may draw on it, and to a leader who is there before the lesson.
 */
const sharedTold = new Set<string>();

export const isSharedTold = (userId: string, lessonId: string): boolean => sharedTold.has(keyOf(userId, lessonId));

export function markSharedTold(userId: string, lessonId: string): void {
  sharedTold.add(keyOf(userId, lessonId));
}

/** The board has closed: there is nothing to come back to. */
export function forgetBoard(userId: string, lessonId: string): void {
  kept.delete(keyOf(userId, lessonId));
}

/** The page the board opens at: where one was, and for a student who follows — where the teacher is. */
export function openingPage(input: { role: WhiteboardRole; memory: BoardMemory | null; state: Pick<WhiteboardState, 'pageCount' | 'teacherPage'> }): number {
  const { role, memory, state } = input;
  if (role === 'student' && memory?.following !== false) return state.teacherPage;
  return Math.min(memory?.page ?? 0, Math.max(0, state.pageCount - 1));
}

/** What of the undo stack outlives the screen: «I have added this». A change or a removal may touch what others have done since. */
export const additionsOf = (stack: readonly UndoEntry[]): string[][] => stack.flatMap((entry) => (entry.kind === 'add' ? [[...entry.ids]] : []));

/** The remembered additions that are still on the board and are the viewer's own. */
export function additionsLeft(added: BoardMemory['added'], items: ReadonlyMap<string, WhiteboardItem>, userId: string): UndoEntry[] {
  return added.flatMap((ids): UndoEntry[] => {
    const left = ids.filter((id) => items.get(id)?.authorId === userId);
    return left.length > 0 ? [{ kind: 'add', ids: left }] : [];
  });
}
