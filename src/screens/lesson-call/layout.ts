/**
 * Where everything of a lesson call stands (docs/spec/95-sync-lesson-call.md §3.9): one pure function for the check
 * before the call, the stage and the floating window, so the geometry is tested for every size of a phone and a tablet
 * (`tests/call-layout.test.ts`).
 *
 * The own tile is one persistent layer — its camera must not restart when the call is minimised — so its rectangle is
 * always there (`own`), wherever it stands: the preview, the large place, the corner, the strip, the last cell.
 */
import { gridColumns } from "@/domain/lesson-call-view";

export type Size = { width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };
type Insets = { top: number; right: number; bottom: number; left: number };

/** The one gap between tiles, and between a tile and the edge of a phone. */
export const CALL_GAP = 8;
const ROUND = 44;
/** The bar of the call: round buttons with a gap, inside a capsule. */
export const BAR_BUTTON = 52;
const BAR_PADDING = 8;
export const BAR_HEIGHT = BAR_BUTTON + 2 * BAR_PADDING;
/** The check before the call: two lines of 11 under every round button say what is on now. */
export const BAR_WORDS = 28;
const SETUP_BAR_HEIGHT = BAR_HEIGHT + BAR_WORDS;
/** The home indicator, or this much where there is none. */
const BAR_BOTTOM = 12;

/** The window: a header, the video, sometimes a strip, the bar of 44-pt buttons. */
export const WINDOW_HEADER = 44;
export const WINDOW_BAR = 56;
/** From this width the window of a phone has room for a strip of the others. */
export const WINDOW_STRIP_FROM = 280;
/** Three of them and the gaps fill the window of a tablet from edge to edge. */
const WINDOW_TILE: Size = { width: 82, height: 46 };
export const WINDOW_STRIP = WINDOW_TILE.height + CALL_GAP;

/** The check before the call on a tablet: the preview and the column with the title and the button next to it. */
const SETUP_COLUMN = 320;
const SETUP_COLUMN_GAP = 32;
const SETUP_LONG = 640;
const SETUP_SHORT = 480;

export type CallLayoutInput = {
  mode: "setup" | "stage" | "window";
  /** Of the whole field: the window of the app, or the floating window. */
  width: number;
  height: number;
  insets: Insets;
  tablet: boolean;
  /** Everybody in equal cells; only with more than two tiles. */
  grid: boolean;
  /** All the tiles, the own one included. */
  tiles: number;
  mainIsSelf: boolean;
  ownAspect: number;
  ownCameraOn: boolean;
  /** `setup`: how high the texts and the button under the preview are (a phone). */
  footer?: number;
  /** `window`: the side of the screen it stands at; the own tile goes to the outer corner. */
  side?: "left" | "right";
  /** `window`: the row of the small tiles has its room (`windowHasStrip`; once shown it keeps it until the window is folded). */
  strip?: boolean;
};

export type CallLayout = {
  /** Everything between the edges and the bar. */
  body: Rect;
  /** The large tile; null in a grid. */
  main: Rect | null;
  own: Rect;
  ownAt: "preview" | "main" | "corner" | "strip" | "cell";
  /** The others, scrolling; the own tile stands next to it and does not scroll. */
  strip: { rect: Rect; vertical: boolean; tile: Size } | null;
  /** Grid; the own cell is the last one. */
  cells: Rect[] | null;
  bar: Rect;
  /** The round button and the message line; the header of the window. */
  topRow: Rect;
  /** `setup`: the texts and the main button. */
  footer: Rect | null;
};

/** The largest box of `aspect` (width / height) inside `box`; nothing when there is no room at all (a low split window). */
export function fitInside(box: Size, aspect: number): Size {
  const width = Math.max(0, Math.min(box.width, box.height * aspect));
  return { width, height: width / aspect };
}

/** How wide the bar is with so many round buttons. */
export function barWidth(buttons: number): number {
  return buttons * BAR_BUTTON + (buttons - 1) * CALL_GAP + 2 * BAR_PADDING;
}

/** The own tile in the corner: the same area whichever way the camera looks, and small without a picture. */
export function cornerSize(width: number, aspect: number, cameraOn: boolean): Size {
  if (!cameraOn) return { width, height: Math.round((width * 3) / 4) };
  const area = (width * width * 4) / 3;
  const long = Math.round(Math.sqrt(area * aspect));
  return { width: long, height: Math.round(long / aspect) };
}

/** One of the others on a tablet: in the column of one that lies on its side, in the row over the bar of one held upright. */
const TABLET_TILE: Size = { width: 172, height: 97 };

export function callLayout(input: CallLayoutInput): CallLayout {
  if (input.mode === "setup") return setupLayout(input);
  return input.mode === "stage" ? stageLayout(input) : windowLayout(input);
}

function setupLayout({ width, height, insets, tablet, footer: footerHeight = 0 }: CallLayoutInput): CallLayout {
  const edge = tablet ? 24 : 16;
  const top = Math.max(insets.top, CALL_GAP) + CALL_GAP;
  const topRow = { x: insets.left + edge, y: top, width: width - insets.left - insets.right - 2 * edge, height: ROUND };
  const bottom = height - Math.max(insets.bottom, BAR_BOTTOM);
  const wide = width > height;
  const barIn = (own: Rect): Rect => ({ x: own.x, y: own.y + own.height - SETUP_BAR_HEIGHT - CALL_GAP, width: own.width, height: SETUP_BAR_HEIGHT });

  if (tablet) {
    const box = {
      width: Math.min(wide ? SETUP_LONG : SETUP_SHORT, topRow.width - SETUP_COLUMN - SETUP_COLUMN_GAP),
      height: Math.min(wide ? SETUP_SHORT : SETUP_LONG, bottom - top - ROUND - 2 * edge),
    };
    const preview = fitInside(box, wide ? 4 / 3 : 3 / 4);
    const block = preview.width + SETUP_COLUMN_GAP + SETUP_COLUMN;
    const own = {
      x: Math.round((width - block) / 2),
      y: Math.round(top + ROUND + (bottom - top - ROUND - preview.height) / 2),
      ...preview,
    };
    const footer = { x: own.x + own.width + SETUP_COLUMN_GAP, y: own.y, width: SETUP_COLUMN, height: own.height };
    return { body: own, main: null, own, ownAt: "preview", strip: null, cells: null, bar: barIn(own), topRow, footer };
  }

  // A phone: the texts and the button stand at the bottom, under a thumb, and never move; the frame takes the rest, whatever the
  // camera sends: the picture stands in it whole, on the frame's own fill, and neither the frame nor its buttons ever move.
  const footer = { x: topRow.x, y: bottom - footerHeight, width: topRow.width, height: footerHeight };
  const body = {
    x: insets.left + CALL_GAP,
    y: top + ROUND + CALL_GAP,
    width: width - insets.left - insets.right - 2 * CALL_GAP,
    // Nothing when there is no room at all (a low split window).
    height: Math.max(0, footer.y - BAR_BOTTOM - (top + ROUND + CALL_GAP)),
  };
  return { body, main: null, own: body, ownAt: "preview", strip: null, cells: null, bar: barIn(body), topRow, footer };
}

function stageLayout({ width, height, insets, tablet, grid, tiles, mainIsSelf, ownAspect, ownCameraOn }: CallLayoutInput): CallLayout {
  const edge = tablet ? 16 : CALL_GAP;
  const left = insets.left + edge;
  const right = width - insets.right - edge;
  const top = Math.max(insets.top, CALL_GAP);
  const tall = height >= 700;
  const bar = { x: left, y: height - Math.max(insets.bottom, BAR_BOTTOM) - BAR_HEIGHT, width: right - left, height: BAR_HEIGHT };
  const topRow = { x: left + CALL_GAP, y: top + CALL_GAP, width: right - left - 2 * CALL_GAP, height: ROUND };
  const floor = bar.y - CALL_GAP;

  if (grid) {
    const from = topRow.y + ROUND + CALL_GAP;
    const body = { x: left, y: from, width: right - left, height: floor - from };
    const cells = gridCells(tiles, body);
    return { body, main: null, own: cells[cells.length - 1], ownAt: "cell", strip: null, cells, bar, topRow, footer: null };
  }

  const body = { x: left, y: top, width: right - left, height: floor - top };
  const others = tiles - 1 - (mainIsSelf ? 0 : 1);
  // A tablet held upright: the column took a fifth of its width from the notebook (Артём, Софья).
  const lying = width >= height;
  if (others <= 0) {
    if (mainIsSelf) return { body, main: body, own: body, ownAt: "main", strip: null, cells: null, bar, topRow, footer: null };
    const size = cornerSize(tablet ? 132 : tall ? 108 : 96, ownAspect, ownCameraOn);
    const own = { x: right - CALL_GAP - size.width, y: floor - CALL_GAP - size.height, ...size };
    return { body, main: body, own, ownAt: "corner", strip: null, cells: null, bar, topRow, footer: null };
  }

  if (tablet && lying) {
    const tile = TABLET_TILE;
    const column = { x: right - tile.width, y: top, width: tile.width, height: body.height };
    const main = { ...body, width: column.x - CALL_GAP - left };
    if (mainIsSelf) return { body, main, own: main, ownAt: "main", strip: { rect: column, vertical: true, tile }, cells: null, bar, topRow, footer: null };
    // The own tile is the last of the column and stays in sight however many there are.
    const rest = others * (tile.height + CALL_GAP);
    const own = { x: column.x, y: Math.min(column.y + rest, floor - tile.height), ...tile };
    const strip = { ...column, height: own.y - CALL_GAP - column.y };
    return { body, main, own, ownAt: "strip", strip: { rect: strip, vertical: true, tile }, cells: null, bar, topRow, footer: null };
  }

  const tile = tablet ? TABLET_TILE : { width: 112, height: tall ? 84 : 63 };
  const row = floor - tile.height;
  const main = { ...body, height: row - CALL_GAP - top };
  const first = { x: left, y: row, ...tile };
  // The own tile comes first and does not scroll away: whoever holds the phone over a notebook must see what it shows.
  const from = mainIsSelf ? left : left + tile.width + CALL_GAP;
  const strip = { rect: { x: from, y: row, width: width - insets.right - from, height: tile.height }, vertical: false, tile };
  return { body, main, own: mainIsSelf ? main : first, ownAt: mainIsSelf ? "main" : "strip", strip, cells: null, bar, topRow, footer: null };
}

function windowLayout({ width, height, tablet, tiles, mainIsSelf, ownAspect, ownCameraOn, side = "right", strip: withStrip = windowHasStrip(width, tiles, tablet) }: CallLayoutInput): CallLayout {
  const topRow = { x: 0, y: 0, width, height: WINDOW_HEADER };
  const bar = { x: 0, y: height - WINDOW_BAR, width, height: WINDOW_BAR };
  const others = tiles - 1 - (mainIsSelf ? 0 : 1);
  const main = { x: 0, y: WINDOW_HEADER, width, height: height - WINDOW_HEADER - WINDOW_BAR - (withStrip ? WINDOW_STRIP : 0) };
  const base = { body: main, main, cells: null, bar, topRow, footer: null };
  if (withStrip) {
    const row = main.y + main.height + CALL_GAP;
    const from = mainIsSelf ? CALL_GAP : 2 * CALL_GAP + WINDOW_TILE.width;
    const strip = others > 0 ? { rect: { x: from, y: row, width: width - from, height: WINDOW_TILE.height }, vertical: false, tile: WINDOW_TILE } : null;
    const own = mainIsSelf ? main : { x: CALL_GAP, y: row, ...WINDOW_TILE };
    return { ...base, own, ownAt: mainIsSelf ? "main" : "strip", strip };
  }
  if (mainIsSelf) return { ...base, own: main, ownAt: "main", strip: null };
  const size = cornerSize(Math.round(Math.min(96, Math.max(54, width * 0.27))), ownAspect, ownCameraOn);
  const x = side === "right" ? width - CALL_GAP - size.width : CALL_GAP;
  return { ...base, own: { x, y: main.y + main.height - CALL_GAP - size.height, ...size }, ownAt: "corner", strip: null };
}

/**
 * A phone: from a width on, and one to one there is only the corner tile. A tablet has the row in every call of two and more, however small
 * the window is made: the own face lay on what the teacher showed, and nobody could be picked.
 */
export function windowHasStrip(width: number, tiles: number, tablet: boolean): boolean {
  return tablet ? tiles > 1 : width >= WINDOW_STRIP_FROM && tiles > 2;
}

/** Equal cells; an incomplete last row stands in the middle. */
function gridCells(count: number, body: Rect): Rect[] {
  const columns = gridColumns(count, body.width, body.height);
  const rows = Math.ceil(count / columns);
  const width = (body.width - (columns - 1) * CALL_GAP) / columns;
  const height = (body.height - (rows - 1) * CALL_GAP) / rows;
  const last = count - (rows - 1) * columns;
  const indent = ((columns - last) * (width + CALL_GAP)) / 2;
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    return {
      x: body.x + (index % columns) * (width + CALL_GAP) + (row === rows - 1 ? indent : 0),
      y: body.y + row * (height + CALL_GAP),
      width,
      height,
    };
  });
}
