// Where one was on the whiteboard, kept while the app lives [MOBILE]: the sheet, the place and the scale of every sheet seen, how a student
// was led, and which own lines can still be undone. The screen of the board goes with «К занятию», and everything
// it knew went with it. By the user as well: another account on the phone never gets it. Pure — `tests/board-memory.test.ts`.
import type { PhotoUpload } from '@/api/types';
import type { WhiteboardItem, WhiteboardRole, WhiteboardState } from '@/domain/whiteboard';
import { isForeignSheet } from '@/domain/whiteboard-owners';

import type { FollowTarget, UndoEntry } from './board-logic';
import type { SheetPlace } from './board-view';

/** A prepared photo and the sheet it was taken for. `id` — it has been on its way, under this one (`BoardEngine.uploadImage`). */
export type HeldPhoto = { file: PhotoUpload; width: number; height: number; at: number; id?: string };

export type BoardMemory = {
  page: number;
  /** By sheet: the view he had of it, with the window it was made in. */
  places: ReadonlyMap<number, SheetPlace>;
  /** As a student was led: F — with the teacher, or watching somebody; S — he had scrolled; O — at his own sheet (`board-follow`). */
  state: 'F' | 'S' | 'O';
  /** The last of his own sheets he was at. */
  ownSheet: number | null;
  /** Photos that came to a board on which drawing was switched off — from the camera, or refused by the server: they are put once it is allowed again. */
  photos: readonly HeldPhoto[];
  /** The ids of the own additions, one list per press of «Отменить», the last one at the end. */
  added: readonly (readonly string[])[];
};

const kept = new Map<string, BoardMemory>();
const keyOf = (userId: string, lessonId: string) => `${userId} ${lessonId}`;

export const recallBoard = (userId: string, lessonId: string): BoardMemory | null => kept.get(keyOf(userId, lessonId)) ?? null;

export function rememberBoard(userId: string, lessonId: string, memory: BoardMemory): void {
  kept.set(keyOf(userId, lessonId), memory);
}

/** One that was refused after he had left: it waits for his next visit. */
export function keepPhoto(userId: string, lessonId: string, photo: HeldPhoto): void {
  const memory = recallBoard(userId, lessonId);
  if (memory) rememberBoard(userId, lessonId, { ...memory, photos: [...memory.photos, photo] });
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

/** How a board begins: which sheet, whom he follows, and whether he stays there. */
export type BoardOpening = {
  page: number;
  following: FollowTarget;
  stays: boolean;
  ownSheet: number | null;
  /** His sheet is not known to the kept answer of the server yet: it waits for the first state (`BoardFollow`). */
  awaited: number | null;
  /** A leader at the sheet of the teacher, whose newer one of the first state moves him. */
  atTeacher: boolean;
};

/**
 * Where the board opens, first that applies (101-sync-contract §5). A student: the sheet of a frame whose answer came after he had left (`framed`) · the sheet
 * he has chosen in this run of the app, unless it was another student's · the own sheet of this device (`own`) · the teacher's: with the view he had, when he had
 * scrolled, else led by him. So a visit to another's sheet, or the teacher's call, never costs him his own one: the answer is the same as after a restart. A leader:
 * the sheet he has left, else the teacher's.
 */
export function openingSheet(input: {
  role: WhiteboardRole;
  userId: string;
  memory: BoardMemory | null;
  framed: number | null;
  own: number | null;
  state: Pick<WhiteboardState, 'pageCount' | 'teacherPage' | 'owners'>;
}): BoardOpening {
  const { role, userId, memory, framed, own, state } = input;
  const last = Math.max(0, state.pageCount - 1);
  const teacher = Math.min(state.teacherPage, last);
  if (role === 'leader') {
    return { page: memory ? Math.min(memory.page, last) : teacher, following: null, stays: false, ownSheet: null, awaited: null, atTeacher: memory === null };
  }
  const isOwn = (page: number | null): page is number => page !== null && state.owners[page]?.id === userId;
  const ownSheet = [own, memory?.ownSheet ?? null].find(isOwn) ?? null;
  const left = memory?.state === 'O' && !isForeignSheet(role, userId, state, memory.page) ? memory.page : null;
  const chosen = framed ?? left ?? own;
  if (chosen !== null) {
    const isKnown = chosen <= last;
    return { page: isKnown ? chosen : teacher, following: null, stays: true, ownSheet: isOwn(chosen) ? chosen : ownSheet, awaited: isKnown ? null : chosen, atTeacher: false };
  }
  return { page: teacher, following: memory?.state === 'S' ? null : 'leaders', stays: false, ownSheet, awaited: null, atTeacher: false };
}

/** What of the undo stack outlives the screen: «I have added this». A change or a removal may touch what others have done since. */
export const additionsOf = (stack: readonly UndoEntry[]): string[][] => stack.flatMap((entry) => (entry.kind === 'add' ? [[...entry.ids]] : []));

/** The remembered additions that are still on the board and are the viewer's own. */
export function additionsLeft(added: BoardMemory['added'], items: ReadonlyMap<string, WhiteboardItem>, userId: string): UndoEntry[] {
  return added.flatMap((ids): UndoEntry[] => {
    const left = ids.filter((id) => items.get(id)?.authorId === userId);
    const page = items.get(left[0])?.page;
    return page === undefined ? [] : [{ kind: 'add', ids: left, page }];
  });
}
