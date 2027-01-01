/**
 * The floating window of a lesson call (docs/spec/95-sync-lesson-call.md §3.9.3): how large it is, where it may stand,
 * to which side it goes when it is let go, and what of it is remembered. Pure: `tests/call-window.test.ts`.
 */
import { clampFloating } from "@/domain/lesson-call-view";
import type { BoardBar } from "@/services/call";

import { WINDOW_BAR, WINDOW_HEADER, WINDOW_STRIP, type Rect, type Size } from "./layout";

type Insets = { top: number; right: number; bottom: number; left: number };

const EDGE = 8;
/** A round button of the folded window. Here, over the worklets: what one of them names has to be there when it is made. */
const CAPSULE_BUTTON = 44;

export type WindowSide = "left" | "right";
/** Where the window was put; null until it has been moved — then it keeps to the bottom corner of its side (`firstPlace`). */
export type WindowPlace = {
  side: WindowSide;
  /** The edge of the screen it holds on to: folded, opened, or of another height, it stays at that edge. */
  edge: "top" | "bottom";
  /** From that edge of the screen to the same edge of the window. */
  gap: number;
} | null;
/**
 * [MOBILE] The whiteboard and all other screens are two rooms: their tools stand at other places, so the window has a place in
 * each, and in each it is remembered whether it was folded (null — nobody has chosen yet, `opensCollapsed`).
 */
export type WindowRoom = "page" | "board";
export type WindowPrefs = Record<WindowRoom, WindowPlace> & { width: number | null; collapsed: Record<WindowRoom, boolean | null> };

/**
 * Of the one who is signed in, as the memory of the whiteboard: on a tablet of the class Софья got the window where Игорь had left it.
 * The first part alone is the key it had for the whole device; the first who opens a call takes it over.
 */
export const CALL_WINDOW_KEY = "shbz-call-window";
export const callWindowKey = (userId: string): string => `${CALL_WINDOW_KEY}:${userId}`;
export const DEFAULT_WINDOW: WindowPrefs = { page: null, board: null, width: null, collapsed: { page: null, board: null } };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function parsePlace(stored: unknown): WindowPlace {
  if (!isRecord(stored)) return null;
  const { side, edge, gap, bottom } = stored;
  if (side !== "left" && side !== "right") return null;
  if ((edge === "top" || edge === "bottom") && isNumber(gap)) return { side, edge, gap };
  // As it was stored before there was an edge to choose.
  return isNumber(bottom) ? { side, edge: "bottom", gap: bottom } : null;
}

export function parseWindowPrefs(raw: string | null): WindowPrefs {
  let stored: unknown;
  try {
    stored = JSON.parse(raw ?? "null");
  } catch {
    return DEFAULT_WINDOW;
  }
  if (!isRecord(stored)) return DEFAULT_WINDOW;
  const { page, board, place, width, collapsed } = stored;
  const folded = (room: WindowRoom) => (isRecord(collapsed) && typeof collapsed[room] === "boolean" ? collapsed[room] : null);
  return {
    // One place for every screen, as it was stored before: it is a place on a page.
    page: parsePlace(page ?? place),
    board: parsePlace(board),
    width: isNumber(width) ? width : null,
    collapsed: { page: folded("page"), board: folded("board") },
  };
}

/** Lower than this a phone has no room for a window over the page. */
const LOW_PHONE = 700;

/**
 * Folded or open, until the viewer has chosen himself: over the colours of a phone's whiteboard and on a low phone — folded; a
 * leader's tablet — folded over the page (the window lay on his marks), open over the whiteboard, where he reads the notebooks.
 */
export function opensCollapsed(input: { chosen: boolean | null; onBoard: boolean; tablet: boolean; leader: boolean; screen: Size }): boolean {
  if (input.chosen !== null) return input.chosen;
  if (input.tablet) return input.leader && !input.onBoard;
  return input.onBoard || input.screen.height < LOW_PHONE;
}

/** A button pinned under a part of the page: the window stands over it only where the two meet. */
export type FooterBlock = { left: number; right: number; top: number };
/**
 * The edges the window may touch, the gap included. `bottom` — down to the dock; the buttons pinned over it are `blocks`: of two panels
 * of a tablet each may have its own, and the window goes down to the dock where there is none (`floorAt`). `lid` — the same at the top of a
 * whiteboard (`roofAt`).
 */
export type FreeArea = { left: number; top: number; right: number; bottom: number; blocks: readonly FooterBlock[]; lid?: BoardBar };

/** One row of the round buttons at the top of the whiteboard. */
const BOARD_ISLAND = 52;
/**
 * [MOBILE] Under it, in the middle, stands «К учителю» — the one sign that the pupil goes his own way. On a phone the window is as wide
 * as the way past it, so nothing of a call stands in that row; on a tablet it goes to the side.
 */
const BOARD_WAY_BACK = 44;
/** The whiteboard of a phone, by its width. */
const PHONE_BOARD = 640;

export function freeArea(input: {
  screen: Size;
  insets: Insets;
  /** Room the dock takes from the bottom edge; 0 when it is not shown. */
  dock: number;
  /** Top edge of the keyboard; null when it is down. */
  keyboardTop: number | null;
  /** The whiteboard: what is left between its islands. */
  onBoard?: boolean;
  /** The bar or the line at its top: the window stands under it for as long as it is there. */
  boardBar?: BoardBar | null;
  /** The buttons pinned under the page in front, over the dock, with their edges (`usePinnedFooters`). */
  footers?: readonly { height: number; left: number; right: number }[];
}): FreeArea {
  const { screen, insets, dock, keyboardTop, onBoard = false, boardBar = null, footers = [] } = input;
  const over = (footer: number) =>
    Math.min(
      screen.height - insets.bottom - (footer + EDGE),
      // The room of the dock already has a gap over it.
      dock > 0 ? screen.height - dock - (footer > 0 ? footer + EDGE : 0) : Infinity,
    );
  const islands = onBoard ? BOARD_ISLAND + EDGE + (screen.width < PHONE_BOARD ? BOARD_WAY_BACK + EDGE : 0) : 0;
  return {
    left: insets.left + EDGE,
    top: insets.top + EDGE + islands,
    right: screen.width - insets.right - EDGE,
    bottom: Math.min(onBoard ? screen.height - insets.bottom - boardGap(screen.width) : over(0), keyboardTop === null ? Infinity : keyboardTop - EDGE),
    blocks: onBoard ? [] : footers.map(({ height, left, right }) => ({ left, right, top: over(height) })),
    ...(boardBar ? { lid: { ...boardBar, bottom: boardBar.bottom + EDGE } } : null),
  };
}

/** How low a window may stand that begins at `x`: on the dock, or on the pinned button it would lie on. */
export function floorAt(area: FreeArea, x: number, width: number): number {
  "worklet";
  let floor = area.bottom;
  for (const { left, right, top } of area.blocks) {
    if (x < right && x + width > left) floor = Math.min(floor, top);
  }
  return floor;
}

/**
 * How high a window may stand that begins at `x`: under the islands of a whiteboard, or under the bar it would lie on — a strip at the top lay on «Сдать» and
 * «Отмена» (Полина, round 10). Under a long statement there is no room left: then a strip stands at its lowest place, over the tools.
 */
// After `floorAt`: a worklet is made where it stands, with what it calls — before it the whole app did not start.
export function roofAt(area: FreeArea, x: number, width: number): number {
  "worklet";
  const { lid, top } = area;
  if (!lid || x >= lid.right || x + width <= lid.left) return top;
  return Math.max(top, Math.min(lid.bottom, floorAt(area, x, width) - CAPSULE_BUTTON));
}

/** The left edge of a window that stands at a side. */
export function sideX(area: FreeArea, side: WindowSide, width: number): number {
  "worklet";
  return side === "left" ? area.left : Math.max(area.left, area.right - width);
}

/** The free area as it is for a window at that side. */
export function sideArea(area: FreeArea, side: WindowSide, width: number): FreeArea {
  const x = sideX(area, side, width);
  const { left, right } = area;
  return { left, right, top: roofAt(area, x, width), bottom: floorAt(area, x, width), blocks: [] };
}

/**
 * Where a window nobody has moved yet stands: a side, and of what. A leader's tablet: over the half of the class, at the right it lay on
 * the pupil he was marking (Игорь). Held upright there is room under the names; one that lies on its side has none, and there it keeps to
 * the inner edge of that half — over the ends of the scales, and not over the names he picks a pupil by. For a pupil the right is the
 * empty side, under «План занятия»; and over the whiteboard it is that of everybody.
 */
export function firstPlace(area: FreeArea, input: { leader: boolean; tablet: boolean; onBoard: boolean; screen: Size }): { side: WindowSide; area: FreeArea } {
  if (!input.leader || !input.tablet || input.onBoard) return { side: "right", area };
  const { width, height } = input.screen;
  return width > height ? { side: "right", area: { ...area, right: width / 2 - EDGE } } : { side: "left", area };
}

/**
 * The tools and the colours of the whiteboard stand at the bottom: nothing of a call lies on them. On a phone the shapes add a
 * row, and on a narrow one the line widths take a third.
 */
export function boardGap(width: number): number {
  if (width < 375) return 204;
  return width < PHONE_BOARD ? 168 : width < 1100 ? 136 : 68;
}

/**
 * On a phone the smallest one; a tablet has room, a large screen more of it, and so has the whiteboard of a teacher, who reads the notebooks
 * there. On a pupil's one lies what the teacher has drawn.
 */
export function defaultWindowWidth(input: { screen: Size; tablet: boolean; onBoard: boolean; leader: boolean }): number {
  if (!input.tablet) return 200;
  return (input.onBoard && input.leader) || input.screen.width >= 1500 ? 320 : 280;
}

/** 200 … almost the whole width of a phone, … half of a tablet. */
export function clampWindowWidth(width: number, screen: Size): number {
  return clampFloating({ x: 0, y: 0, width }, 0, screen).width;
}

/**
 * [DECISION] How high the picture is depends on the width and the device, never on who is shown: with every speaker the window grew
 * by up to 160 points under the finger. A phone — 4:3, the shape of the site's window, at most a third of the screen: it lies over the
 * page the pupil works on, and a notebook is read with two fingers or on the page of the call. A leader's tablet — a square, at most 60 %
 * of the height: he reads a notebook held upright in the window itself. A pupil's tablet — 4:3 as well: a face in a square stood between two
 * black stripes, and they lay on the photo he was reading (Артём). Every picture is whole inside.
 */
export function floatingVideoHeight(width: number, screen: Size, tablet: boolean, leader: boolean): number {
  if (!tablet) return Math.round(Math.min((width * 3) / 4, screen.height / 3));
  return Math.round(Math.min(leader ? width : (width * 3) / 4, screen.height * 0.6));
}

/** What is left empty at each side of a whole picture, and over and under it. */
export function besidePicture(box: Size, aspect: number, turned: boolean): { x: number; y: number } {
  const seen = turned ? 1 / aspect : aspect;
  const width = Math.min(box.width, box.height * seen);
  return { x: (box.width - width) / 2, y: (box.height - width / seen) / 2 };
}

/** The least of a picture that is still worth a window. */
const LOWEST_VIDEO = 88;

/** Whether the open window has any room between the edges; without it a phone shows the capsule. */
export const windowFits = (area: FreeArea): boolean => area.bottom - area.top >= WINDOW_HEADER + WINDOW_BAR + LOWEST_VIDEO;

/** The whole window; a low place (the keyboard is up) takes it from the video. `strip` — the row of the others has its room. */
export function windowSize(input: { width: number; strip: boolean; screen: Size; tablet: boolean; leader: boolean; area: FreeArea }): Size {
  const { width, area } = input;
  const chrome = WINDOW_HEADER + WINDOW_BAR + (input.strip ? WINDOW_STRIP : 0);
  const video = floatingVideoHeight(width, input.screen, input.tablet, input.leader);
  return { width, height: chrome + Math.min(video, Math.max(LOWEST_VIDEO, area.bottom - area.top - chrome)) };
}

/** The name and the round buttons of the folded window; none of them ever moves. */
export const CAPSULE_NAME = 88;
/** The dot, its gaps and the name, then the microphone, the camera (only when it was on) and the arrow. */
export function capsuleSize(camera: boolean): Size {
  return { width: 16 + 8 + 8 + CAPSULE_NAME + 8 + CAPSULE_BUTTON * (camera ? 3 : 2), height: CAPSULE_BUTTON };
}

/** Where the window stands when nobody holds it; `first` — its side until it has been moved (`firstPlace`). */
export function windowRect(input: { place: WindowPlace; first?: WindowSide; size: Size; area: FreeArea; screen: Size }): Rect {
  const { place, first = "right", size, area, screen } = input;
  const x = sideX(area, place?.side ?? first, size.width);
  const y = place === null ? floorAt(area, x, size.width) - size.height : place.edge === "top" ? place.gap : screen.height - place.gap - size.height;
  return { x, y: clampTop(y, size.height, area, x, size.width), ...size };
}

/** Let go: it holds on to the edge its middle is nearer to, so what was put at the top does not fold into the middle. */
export function placeOf(input: { side: WindowSide; top: number; height: number; area: FreeArea; screen: Size }): NonNullable<WindowPlace> {
  const { side, top, height, area, screen } = input;
  const upper = top + height / 2 < (area.top + area.bottom) / 2;
  return upper ? { side, edge: "top", gap: Math.round(top) } : { side, edge: "bottom", gap: Math.round(screen.height - top - height) };
}

/** Under a finger the window goes no further than the free area; the floor is that of the place it is over. */
export function clampTop(y: number, height: number, area: FreeArea, x: number, width: number): number {
  "worklet";
  return Math.max(roofAt(area, x, width), Math.min(floorAt(area, x, width) - height, y));
}

export function clampLeft(x: number, width: number, area: FreeArea): number {
  "worklet";
  return Math.max(area.left, Math.min(area.right - width, x));
}

/** Let go: the nearer side, or the one it was thrown to. `velocity` in points a second. */
export function snapSide(x: number, width: number, velocity: number, area: FreeArea): WindowSide {
  "worklet";
  const centre = x + width / 2 + velocity * 0.12;
  return centre < (area.left + area.right) / 2 ? "left" : "right";
}

/** A drag of the grip: the window grows away from the side it stands at. */
export function resizedWidth(start: number, translationX: number, side: WindowSide, screen: Size): number {
  return clampWindowWidth(start + (side === "right" ? -translationX : translationX), screen);
}
