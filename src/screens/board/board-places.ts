// The app's own rules of where things stand on the A4 sheet [MOBILE] (docs/spec/101-sync-board.md §3.2): what has to be in sight after the tablet is turned,
// and free paper for a picture and a condition, the window of a call counted as taken. The sheet itself — `@/domain/whiteboard-sheet`.
// Pure — `tests/board-places.test.ts`.
import type { Box, ImageData, TextData, WhiteboardItem, WhiteboardView } from '@/domain/whiteboard';
import { boxesIntersect } from '@/domain/whiteboard-select';
import { SHEET, SHEET_BOX, SHEET_CELL, clampSheetView, fitImageOnSheet, placeCardOnSheet, sheetPart, showSheetPart } from '@/domain/whiteboard-sheet';

import { sortByCreated } from './board-logic';
import { windowInSight, type BoardWindow, type SheetPlace } from './board-view';

/** Between a picture and what is drawn round it. */
const AIR = 8;
/** A picture is this much smaller where no band of the sheet is free for the whole of it: «Крупнее» is one press, a photo over a solution is a muddle. */
const PICTURE_STEPS = [1, 0.75, 0.5];

type BoundsOf = (item: WhiteboardItem) => Box;
type Size = { w: number; h: number };

/** The part of the sheet that is seen between the islands; of a sheet that is out of sight — all of it. */
export function partInSight({ view, size }: SheetPlace): Box {
  const { top, bottom } = size.insets;
  const left = -view.x / view.scale;
  return (
    sheetPart({
      minX: left,
      minY: (top - view.y) / view.scale,
      maxX: left + size.width / view.scale,
      maxY: (size.height - bottom - view.y) / view.scale,
    }) ?? SHEET_BOX
  );
}

const isInside = (box: Box, room: Box): boolean => box.minX >= room.minX && box.maxX <= room.maxX && box.minY >= room.minY && box.maxY <= room.maxY;

/**
 * What has to be seen in a window of another size: the frame of «Сдать», else the newest thing, of what lay wholly in sight. At full width an iPad on its
 * side shows half of the lines it showed upright, and a solution in the lower half was «gone» (round 6). Null — there was nothing.
 */
export function newestInSight(items: readonly WhiteboardItem[], seen: SheetPlace, boundsOf: BoundsOf, frame: Box | null = null): Box | null {
  const room = partInSight(seen);
  if (frame && isInside(frame, room)) return frame;
  const newestFirst = [...items].sort((a, b) => sortByCreated(b, a));
  for (const item of newestFirst) {
    const box = sheetPart(boundsOf(item));
    if (box && isInside(box, room)) return box;
  }
  return null;
}

/** The window of a call, or its strip, in board units: nothing that is put on the sheet goes under it. */
export function callBox(rect: Box | null, view: WhiteboardView): Box | null {
  if (!rect) return null;
  const { x, y, scale } = view;
  return { minX: (rect.minX - x) / scale, minY: (rect.minY - y) / scale, maxX: (rect.maxX - x) / scale, maxY: (rect.maxY - y) / scale };
}

/** Free lines are looked for from the first one in sight down, then from the top of the sheet. */
const searchFrom = (topLine: number): number[] => [Math.max(SHEET_CELL, Math.ceil(topLine / SHEET_CELL) * SHEET_CELL), SHEET_CELL];

/**
 * Where a new picture stands: in the middle of what is seen, unless something is drawn there — a photo came to lie on the teacher's drawing (Игорь).
 * Then on the first free band, as a card does (`placeCardOnSheet`), smaller if it has to be: on a phone the whole sheet is in sight and a photo takes most of
 * its height. No free one anywhere — in the middle after all.
 */
export function placeImageOnSheet(input: { size: Size; part: Box; taken: readonly Box[]; topLine: number }): ImageData {
  const { size, part, taken, topLine } = input;
  const isFree = ({ x, y, w, h }: ImageData) => !taken.some((box) => boxesIntersect(box, { minX: x - AIR, minY: y - AIR, maxX: x + w + AIR, maxY: y + h + AIR }));
  const middle = fitImageOnSheet({ x: Math.round((part.minX + part.maxX - size.w) / 2), y: Math.round((part.minY + part.maxY - size.h) / 2), ...size });
  if (isFree(middle)) return middle;
  for (const step of PICTURE_STEPS) {
    const [w, h] = [middle.w * step, middle.h * step];
    for (const from of searchFrom(topLine)) {
      for (let y = from; y + h <= SHEET.height - SHEET_CELL; y += SHEET_CELL) {
        const place = { x: Math.min(SHEET_CELL * 2, SHEET.width - w), y, w, h };
        if (isFree(place)) return place;
      }
    }
  }
  return middle;
}

/** A card of a condition as it is drawn: wide and high by its size, from its upper left corner. */
const boxOfCard = ({ x, y }: TextData, { w, h }: Size): Box => ({ minX: x, minY: y, maxX: x + w, maxY: y + h });

/** A new card on the first free place; `size` — as it is guessed or measured. Its box comes with it: a long statement is made smaller. */
export function placeCard(input: { card: TextData; size: Size; taken: readonly Box[]; topLine: number }): { card: TextData; box: Box } {
  const { card, size, taken, topLine } = input;
  const placed = placeCardOnSheet(card, boxOfCard(card, size), taken, topLine);
  const ratio = placed.size / card.size;
  return { card: placed, box: boxOfCard(placed, { w: size.w * ratio, h: size.h * ratio }) };
}

/**
 * The height of a card is known once it is laid out. It stays where it was put by the guess if it is free there and on the sheet with its real one — a jump
 * under the eye for nothing —, else it is placed anew. Null — it stays.
 */
export function replaceCard(input: { card: TextData; size: Size; taken: readonly Box[]; topLine: number }): { card: TextData; box: Box } | null {
  const box = boxOfCard(input.card, input.size);
  const half = SHEET_CELL / 2;
  const isFree = !input.taken.some((other) => boxesIntersect(other, { minX: box.minX, minY: box.minY - half, maxX: box.maxX + half, maxY: box.maxY + half }));
  if (isFree && box.maxY <= SHEET.height - SHEET_CELL) return null;
  return placeCard(input);
}

/** The sheet goes as far as it must for all of `part` to be seen: down or up as on the site (`showSheetPart`), and zoomed in also to the side. */
export function bringInSight(view: WhiteboardView, part: Box, size: BoardWindow): WhiteboardView {
  const shown = showSheetPart(view, part, windowInSight(size));
  const { side } = size.insets;
  const [left, right] = [shown.x + part.minX * shown.scale, shown.x + part.maxX * shown.scale];
  const [from, to] = [side, size.width - side];
  if ((left >= from && right <= to) || (left <= from && right >= to)) return shown;
  const x = left < from || right - left > to - from ? shown.x + from - left : shown.x + to - right;
  return clampSheetView({ ...shown, x }, size);
}

/**
 * A bar has come over the very thing it asks about: the sheet goes down until that is seen, but never so far that its end goes out of sight. The first lines of a
 * sheet lie right under the islands, so on a phone this is the usual case.
 */
export function pullOut(view: WhiteboardView, part: Box, size: BoardWindow): WhiteboardView {
  const covered = windowInSight(size).insets.top - (view.y + part.minY * view.scale);
  const room = size.height - size.insets.bottom - (view.y + part.maxY * view.scale);
  const by = Math.min(covered, room);
  return by > 0 ? clampSheetView({ ...view, y: view.y + by }, size) : view;
}

/** Zoomed in so far that a card of this width does not fit between the edges, the sheet goes to its full width before one is put on it. */
export const fitsAcross = (view: WhiteboardView, size: BoardWindow, width: number): boolean => width * view.scale <= size.width - 2 * size.insets.side;
