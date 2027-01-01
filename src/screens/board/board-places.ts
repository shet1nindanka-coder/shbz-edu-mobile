// Where the sheet stands in the window and where a new card goes [MOBILE]: the followed view that stays readable on a phone, the first
// picture of a page, the place on a page that is remembered and what of it is seen in a window of another size, clean paper for a
// condition and for a picture. Pure — `tests/board-places.test.ts`.
import { WHITEBOARD_MAX_SCALE, clampScale, fitView, unionBounds, type Box, type WhiteboardView } from '@/domain/whiteboard';
import { boxesIntersect } from '@/domain/whiteboard-select';

type Point = { x: number; y: number };
type Size = { width: number; height: number };

/** The text of a condition card (16) is 11 points at it: what has to be read is not shown smaller on a phone. */
const READABLE_SCALE = 0.7;
/** The site's card (`CONDITION_CARD_WIDTH`), with a little air at both sides. */
const CARD_AND_AIR = 560 + 8;
/**
 * The smallest scale a phone follows somebody at. A tablet's whole view squeezed into 402 points is 0.33, and the text of a condition
 * card is 5 points there; here a card fills the width, and on a phone narrower than 398 it is still seen whole.
 */
export const readableScale = (width: number): number => Math.min(READABLE_SCALE, width / CARD_AND_AIR);
/** Who writes is kept in this middle part of the window; within it the sheet stands still under a reader. */
const CALM_PART = 0.8;
/** The laser is «at» a thing that is no further from it, board units. */
const POINT_REACH = 40;
/** A card at the edge of what somebody sees is not one he shows: so much of its width has to be in his view. */
const CARD_SEEN = 0.9;
/** Between a card and the edge of the window, and between a card and what is drawn. */
const CARD_EDGE = 16;
const CARD_GAP = 8;
const CARD_MIN_WIDTH = 280;
/** A window that has become smaller shows what was seen in it before; smaller than this nobody makes out what it is. */
const MIN_SHOWN_SCALE = 0.25;

type Span = { min: number; max: number };
/** A window's side and a scale: where the world's zero is on the screen, `place`, is what is looked for. */
type Axis = { from: number; to: number; scale: number };

/** The least move that shows all of `span`; what is wider than the window begins at its edge. */
function inSight(place: number, span: Span, { from, to, scale }: Axis): number {
  const start = place + span.min * scale;
  const end = place + span.max * scale;
  if (start >= from && end <= to) return place;
  const size = end - start;
  if (size > to - from) return from + CARD_GAP - span.min * scale;
  if (size > to - from - 2 * CARD_GAP) return (from + to - size) / 2 - span.min * scale;
  return start < from + CARD_GAP ? from + CARD_GAP - span.min * scale : to - CARD_GAP - span.max * scale;
}

/**
 * One axis of a readable view. `content` is shown whole where it fits, and where it does not its edges are never passed: beyond them the
 * paper is empty. Within that the sheet stands where it stood (`now`; at first — at the beginning of the content) and moves only for
 * `show`, no further than it must.
 */
function along(input: { content: Span; axis: Axis; show: Span | null; now: number | null }): number {
  const { content, axis, show, now } = input;
  const { from, to, scale } = axis;
  const start = from + CARD_GAP - content.min * scale;
  const end = to - CARD_GAP - content.max * scale;
  const place = show ? inSight(now ?? start, show, axis) : (now ?? start);
  return Math.min(Math.max(start, end), Math.max(Math.min(start, end), place));
}

/** A thing drawn on the page; `card` — the statement of a problem, which is read as a whole. */
export type Drawn = { box: Box; card: boolean };
/** Where who is followed is busy: he draws a line there, or points at something with the laser. */
export type Focus = Point & { writes: boolean };

const spanX = (box: Box): Span => ({ min: box.minX, max: box.maxX });
const spanY = (box: Box): Span => ({ min: box.minY, max: box.maxY });

const around = ({ x, y }: Point, { width, height }: Size): Box => ({ minX: x - width, minY: y - height, maxX: x + width, maxY: y + height });

/**
 * What a pointer asks to be shown: the place where he writes with air around it, or the thing he points at; over empty paper — nothing.
 * `sheet` — the window in board units.
 */
function shownBy(focus: Focus | null, drawn: readonly Drawn[], sheet: Size): Box | null {
  if (!focus) return null;
  const air = { width: (sheet.width * (1 - CALM_PART)) / 2, height: (sheet.height * (1 - CALM_PART)) / 2 };
  if (focus.writes) return around(focus, air);
  const at = drawn.find(({ box }) => boxesIntersect(box, around(focus, { width: POINT_REACH, height: POINT_REACH })))?.box;
  if (!at) return null;
  // A thing larger than the window is not shown whole anyway: the place on it is.
  return at.maxX - at.minX <= sheet.width && at.maxY - at.minY <= sheet.height ? at : around(focus, air);
}

/**
 * A page at a scale that is read (`readableScale`): what is drawn on it, whole where it fits, else the part `focus` asks for. The
 * statement of a problem is never left cut at the edge of the window while both it and what is shown fit: a pupil read «ему:» of it.
 * `now` — the view the sheet stands in: without a reason it does not move.
 */
export function readableView(input: { drawn: readonly Drawn[]; seen: Box | null; room: Box; focus: Focus | null; now: WhiteboardView | null }): WhiteboardView {
  const { drawn, seen, room } = input;
  // Where he was busy before he moved his own sheet away says nothing any more.
  const focus = input.focus && (!seen || boxesIntersect(seen, around(input.focus, { width: 0, height: 0 }))) ? input.focus : null;
  const scale = readableScale(room.maxX - room.minX);
  const now = input.now?.scale === scale ? input.now : null;
  const show = shownBy(focus, drawn, { width: (room.maxX - room.minX) / scale, height: (room.maxY - room.minY) / scale });
  const parts = drawn.map(({ box }) => (seen ? overlap(box, seen) : box));
  const content = unionBounds(show && focus?.writes ? [...parts, show] : parts);
  // Nothing is drawn where he looks: the sheet stays, and at first it stands in the middle of that place.
  if (!content) {
    const middle = middleOf(seen ?? room);
    return now ?? { scale, x: middleOf(room).x - middle.x * scale, y: middleOf(room).y - middle.y * scale };
  }
  const across: Axis = { from: room.minX, to: room.maxX, scale };
  const x = along({ content: spanX(content), axis: across, show: show && spanX(show), now: now?.x ?? null });
  const y = along({ content: spanY(content), axis: { from: room.minY, to: room.maxY, scale }, show: show && spanY(show), now: now?.y ?? null });
  const cards = drawn.flatMap(({ box, card }) => (card && (!seen || widthOf(overlap(box, seen)) >= CARD_SEEN * widthOf(box)) ? [spanX(box)] : []));
  // Of the place where he writes the point itself has to stay in the window, not all the air around it.
  const kept = focus && show ? (focus.writes ? { min: focus.x, max: focus.x } : spanX(show)) : null;
  return { scale, x: wholeCard(x, cards, kept, across), y };
}

/** The sheet moved sideways by the little a card cut at the edge needs; not when what is shown would leave the window for it. */
function wholeCard(place: number, cards: readonly Span[], show: Span | null, axis: Axis): number {
  const { from, to, scale } = axis;
  const isIn = (at: number, span: Span) => at + span.min * scale >= from && at + span.max * scale <= to;
  const cut = cards.filter((card) => place + card.max * scale > from && place + card.min * scale < to);
  const moves = cut.map((card) => inSight(place, card, axis)).sort((a, b) => Math.abs(a - place) - Math.abs(b - place));
  return moves.find((at) => !show || isIn(at, show)) ?? place;
}

const overlap = (box: Box, other: Box): Box => ({
  minX: Math.max(box.minX, other.minX),
  minY: Math.max(box.minY, other.minY),
  maxX: Math.min(box.maxX, other.maxX),
  maxY: Math.min(box.maxY, other.maxY),
});
const widthOf = (box: Box): number => box.maxX - box.minX;
const heightOf = (box: Box): number => box.maxY - box.minY;
const middleOf = (box: Box): Point => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 });

export type SheetWindow = Size & {
  /** The part of the window between the islands. */
  room: Box;
  /** A phone: what is shown by itself is never smaller than `readableScale`. */
  readable: boolean;
};

/** What somebody else sees, in this window. `drawn` — what lies on the page. */
export function followedView(input: { seen: Box; window: SheetWindow; focus: Focus | null; drawn: readonly Drawn[]; now: WhiteboardView | null }): WhiteboardView {
  const { seen, window } = input;
  const whole = fitView(seen, window.width, window.height, 0, WHITEBOARD_MAX_SCALE);
  if (!window.readable || whole.scale >= readableScale(window.width)) return whole;
  return readableView({ drawn: input.drawn.filter(({ box }) => boxesIntersect(box, seen)), seen, room: window.room, focus: input.focus, now: input.now });
}

/**
 * The first picture of a page: everything on it, never above 100 %. On a phone, where that is too small to read — from its beginning, as
 * a sheet is read; the view of who is followed then finds it at its own scale and need not move it.
 */
export function firstView(input: { drawn: readonly Drawn[]; window: SheetWindow }): WhiteboardView | null {
  const { drawn, window } = input;
  const written = unionBounds(drawn.map(({ box }) => box));
  if (!written) return null;
  const whole = fitView(written, window.width, window.height, 32, 1);
  if (!window.readable || whole.scale >= readableScale(window.width)) return whole;
  return readableView({ drawn, seen: null, room: window.room, focus: null, now: null });
}

/* ───────────── the place on a page that is remembered ───────────── */

/** The middle of the window in board units and the scale: the same place in a window of another size. */
export type SheetPlace = {
  x: number;
  y: number;
  scale: number;
  /** What was seen between the islands, board units: in a window of another size it is this that is shown (`viewAfterResize`). */
  box?: Box;
  /** «Показать всё» has brought it: everything is shown in the other window, too. */
  whole?: boolean;
};

export function placeOfView(view: WhiteboardView, { width, height }: Size): SheetPlace {
  return { x: (width / 2 - view.x) / view.scale, y: (height / 2 - view.y) / view.scale, scale: view.scale };
}

export function viewAtPlace(place: SheetPlace, { width, height }: Size): WhiteboardView {
  const scale = clampScale(place.scale);
  return { scale, x: width / 2 - place.x * scale, y: height / 2 - place.y * scale };
}

/** `room` — the part of the window between the islands (`SheetWindow`). */
export function seenPlace(view: WhiteboardView, size: Size, room: Box, whole = false): SheetPlace {
  const from = { x: (room.minX - view.x) / view.scale, y: (room.minY - view.y) / view.scale };
  return {
    ...placeOfView(view, size),
    box: { minX: from.x, minY: from.y, maxX: from.x + widthOf(room) / view.scale, maxY: from.y + heightOf(room) / view.scale },
    whole,
  };
}

/** Everything on a page, between the islands: under the title and «К учителю», over the colours. Null — there is nothing. */
export function wholeView(drawn: readonly Drawn[], room: Box): WhiteboardView | null {
  const written = unionBounds(drawn.map(({ box }) => box));
  if (!written) return null;
  const view = fitView(written, widthOf(room), heightOf(room), CARD_EDGE);
  return { ...view, x: view.x + room.minX, y: view.y + room.minY };
}

/**
 * What was seen, in a window of another size: the tablet has been turned, another app stands beside this one, or the page is opened
 * again in such a window. What was seen before is seen after — the statement lost its beginning and its end, or there was empty paper
 * (Мария, Артём). The middle stays the middle; what does not lie wholly in the room is brought in by the least move, and what does not
 * fit it makes the scale smaller, never larger than it was. A thing larger than what was seen is not shown whole: the seen part of it is.
 * On a phone a pupil has to read it (`readable`): there it is not smaller than `readableScale`, and begins where the things begin.
 * Turned back, the same place gives the very same view.
 *
 * SPEC-GAP: the site keeps the upper left corner and the scale; a browser window is hardly ever turned.
 */
export function viewAfterResize(input: { seen: SheetPlace; drawn: readonly Drawn[]; window: SheetWindow }): WhiteboardView {
  const { seen, drawn, window } = input;
  const { room } = window;
  const { box } = seen;
  if (!box) return viewAtPlace(seen, window);
  if (seen.whole) return wholeView(drawn, room) ?? viewAtPlace(seen, window);
  const kept = clampScale(seen.scale);
  const [width, height] = [widthOf(room), heightOf(room)];
  const middle = middleOf(box);
  const at = (scale: number): WhiteboardView => ({ scale, x: middleOf(room).x - middle.x * scale, y: middleOf(room).y - middle.y * scale });
  if (Math.abs(widthOf(box) * kept - width) < 1 && Math.abs(heightOf(box) * kept - height) < 1) return at(kept);
  const things = unionBounds(
    drawn.filter((thing) => boxesIntersect(thing.box, box)).map((thing) => (widthOf(thing.box) <= widthOf(box) && heightOf(thing.box) <= heightOf(box) ? thing.box : overlap(thing.box, box))),
  );
  if (!things) return at(kept);
  const [across, down] = [widthOf(things), heightOf(things)];
  const fits = across * kept <= width && down * kept <= height;
  const fitting = Math.min((width - 2 * CARD_GAP) / across, (height - 2 * CARD_GAP) / down);
  const least = Math.min(kept, window.readable ? readableScale(width) : MIN_SHOWN_SCALE);
  const scale = fits ? kept : Math.min(kept, Math.max(least, fitting));
  const place = at(scale);
  return {
    scale,
    x: inSight(place.x, spanX(things), { from: room.minX, to: room.maxX, scale }),
    y: inSight(place.y, spanY(things), { from: room.minY, to: room.maxY, scale }),
  };
}

/* ───────────── a condition and a picture on clean paper ───────────── */

/** What lies over the window of the board: the window of a call, or its strip. */
type Over = Box | null;

/**
 * The room without what the window of a call takes, for a thing that stands between `from` and `to` across: over that window when it lies in the lower half,
 * under it when it lies in the upper one — a statement went under the strip, and half of it could not be read (round 10). The window goes down under a bar
 * of the board (`freeArea` of the call), so it is not taken to be higher than the room begins. Nothing of the room left — it stays as it was.
 */
function roomBeside(room: Box, over: Over, from: number, to: number): Box {
  if (!over || over.maxX + CARD_GAP <= from || over.minX - CARD_GAP >= to) return room;
  const isLow = over.minY + over.maxY >= room.minY + room.maxY;
  const next = isLow ? { ...room, maxY: Math.min(room.maxY, over.minY - CARD_GAP) } : { ...room, minY: Math.max(over.minY, room.minY) + heightOf(over) + CARD_GAP };
  return next.maxY - next.minY > 2 * CARD_GAP ? next : room;
}

/** How wide a condition card is, board units: the visible width less the edges, never wider than the site's 560. */
export function conditionCardWidth(view: WhiteboardView, width: number, widest: number): number {
  return Math.round(Math.min(widest, Math.max(CARD_MIN_WIDTH, (width - 2 * CARD_EDGE) / view.scale)));
}

/**
 * Where a new card stands: at the left edge of the window, on the first free band under the upper islands. When nothing in sight is free —
 * right under everything on the page, and the sheet goes there (`view`); its scale never changes.
 */
export function freeCardPlace(input: { view: WhiteboardView; room: Box; taken: readonly Box[]; card: { w: number; h: number }; over?: Over }): { x: number; y: number; view: WhiteboardView | null } {
  const { view, taken, card } = input;
  const left = input.room.minX + CARD_EDGE;
  const room = roomBeside(input.room, input.over ?? null, left, left + card.w * view.scale);
  const x = (room.minX + CARD_EDGE - view.x) / view.scale;
  const top = (room.minY + CARD_GAP - view.y) / view.scale;
  const floor = (room.maxY - view.y) / view.scale;
  const inTheWay = taken.filter((box) => box.minX - CARD_GAP < x + card.w && box.maxX + CARD_GAP > x);
  const free = [top, ...inTheWay.map((box) => box.maxY + CARD_GAP).filter((y) => y > top)]
    .sort((a, b) => a - b)
    .find((y) => y + card.h <= floor && !inTheWay.some((box) => box.minY - CARD_GAP < y + card.h && box.maxY + CARD_GAP > y));
  if (free !== undefined) return { x: Math.round(x), y: Math.ceil(free), view: null };
  const y = Math.ceil(Math.max(top, ...taken.map((box) => box.maxY + CARD_GAP)));
  return { x: Math.round(x), y, view: { ...view, y: room.minY + CARD_GAP - y * view.scale } };
}

/**
 * Where a new picture stands: in the middle of the view, unless something is drawn there — a photo came to lie on the teacher's drawing
 * (Игорь). Then to the right of what is in sight, else on the first free band as a card (`freeCardPlace`).
 */
export function freeImagePlace(input: { view: WhiteboardView; window: Size; room: Box; taken: readonly Box[]; size: { w: number; h: number }; over?: Over }): { x: number; y: number; view: WhiteboardView | null } {
  const { view, window, size, over = null } = input;
  const { x: middleX, y: middleY } = placeOfView(view, window);
  const left = input.room.minX + CARD_EDGE;
  const room = roomBeside(input.room, over, left, left + size.w * view.scale);
  // What lies on the page, and the piece of it that is under the window of a call.
  const taken = over ? [...input.taken, seenPlace(view, window, over).box ?? over] : input.taken;
  const isFree = (x: number, y: number) => !taken.some((box) => boxesIntersect(box, { minX: x - CARD_GAP, minY: y - CARD_GAP, maxX: x + size.w + CARD_GAP, maxY: y + size.h + CARD_GAP }));
  const middle = { x: Math.round(middleX - size.w / 2), y: Math.round(middleY - size.h / 2) };
  if (isFree(middle.x, middle.y)) return { ...middle, view: null };
  if (over) {
    // The window of a call alone may be in the way: the middle of what it leaves.
    const clear = roomBeside(input.room, over, view.x + middle.x * view.scale, view.x + (middle.x + size.w) * view.scale);
    const y = Math.round((middleOf(clear).y - view.y) / view.scale - size.h / 2);
    if (size.h * view.scale <= heightOf(clear) && isFree(middle.x, y)) return { x: middle.x, y, view: null };
  }
  const sheet = seenPlace(view, window, room).box ?? room;
  const drawn = unionBounds(input.taken.filter((box) => boxesIntersect(box, sheet)));
  if (drawn) {
    const x = Math.ceil(drawn.maxX + CARD_EDGE);
    const y = Math.round(Math.max(sheet.minY + CARD_GAP, Math.min(sheet.maxY - CARD_GAP - size.h, middle.y)));
    if (x + size.w + CARD_GAP <= sheet.maxX && y + size.h <= sheet.maxY && isFree(x, y)) return { x, y, view: null };
  }
  const place = freeCardPlace({ view, room: input.room, taken: input.taken, card: size, over });
  // The sheet goes no further than it must: what was drawn over the picture stays in sight as far as there is room.
  const y = inSight(view.y, { min: place.y, max: place.y + size.h }, { from: room.minY, to: room.maxY, scale: view.scale });
  return { ...place, view: place.view && { ...view, y } };
}
