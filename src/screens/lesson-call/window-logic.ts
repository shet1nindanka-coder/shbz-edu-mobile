/**
 * The floating window of a lesson call (docs/spec/95-sync-lesson-call.md §3.9.3): how large it is, where it may stand,
 * to which side it goes when it is let go, and what of it is remembered. Pure: `tests/call-window.test.ts`.
 */
import { clampFloating } from "@/domain/lesson-call-view";

import { WINDOW_BAR, WINDOW_HEADER, WINDOW_STRIP, type Rect, type Size } from "./layout";

type Insets = { top: number; right: number; bottom: number; left: number };

const EDGE = 8;

export type WindowSide = "left" | "right";
/** Where the window was put; null until it has been moved — then it keeps to the bottom right corner. */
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

export const CALL_WINDOW_KEY = "shbz-call-window";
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

/** The edges the window may touch, the gap included. */
export type FreeArea = { left: number; top: number; right: number; bottom: number };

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
  /** Room of the button pinned under the page in front, over the dock (`usePinnedFooterInset`); 0 without one. */
  footer?: number;
}): FreeArea {
  const { screen, insets, dock, keyboardTop, onBoard = false, footer = 0 } = input;
  const tools = onBoard ? boardGap(screen.width) : footer + EDGE;
  const floor = Math.min(
    screen.height - insets.bottom - tools,
    // The room of the dock already has a gap over it.
    dock > 0 ? screen.height - dock - (footer > 0 ? footer + EDGE : 0) : Infinity,
    keyboardTop === null ? Infinity : keyboardTop - EDGE,
  );
  const islands = onBoard ? BOARD_ISLAND + EDGE + (screen.width < PHONE_BOARD ? BOARD_WAY_BACK + EDGE : 0) : 0;
  return { left: insets.left + EDGE, top: insets.top + EDGE + islands, right: screen.width - insets.right - EDGE, bottom: floor };
}

/**
 * The tools and the colours of the whiteboard stand at the bottom: nothing of a call lies on them. On a phone the shapes add a
 * row, and on a narrow one the line widths take a third.
 */
export function boardGap(width: number): number {
  if (width < 375) return 204;
  return width < PHONE_BOARD ? 168 : width < 1100 ? 136 : 68;
}

/** On a phone the smallest one; a tablet has room, the whiteboard and a large screen more of it. */
export function defaultWindowWidth(input: { screen: Size; tablet: boolean; onBoard: boolean }): number {
  if (!input.tablet) return 200;
  return input.onBoard || input.screen.width >= 1500 ? 320 : 280;
}

/** 200 … almost the whole width of a phone, … half of a tablet. */
export function clampWindowWidth(width: number, screen: Size): number {
  return clampFloating({ x: 0, y: 0, width }, 0, screen).width;
}

/**
 * [DECISION] How high the picture is depends on the width and the device, never on who is shown: with every speaker the window grew
 * by up to 160 points under the finger. A phone — 4:3, the shape of the site's window, at most a third of the screen: it lies over the
 * page the pupil works on, and a notebook is read with two fingers or on the page of the call. A tablet — a square, at most 60 % of the
 * height: the teacher reads a notebook held upright in the window itself. Every picture is whole inside.
 */
export function floatingVideoHeight(width: number, screen: Size, tablet: boolean): number {
  return Math.round(tablet ? Math.min(width, screen.height * 0.6) : Math.min((width * 3) / 4, screen.height / 3));
}

/** The least of a picture that is still worth a window. */
const LOWEST_VIDEO = 88;

/** Whether the open window has any room between the edges; without it a phone shows the capsule. */
export const windowFits = (area: FreeArea): boolean => area.bottom - area.top >= WINDOW_HEADER + WINDOW_BAR + LOWEST_VIDEO;

/** The whole window; a low place (the keyboard is up) takes it from the video. `strip` — the row of the others has its room. */
export function windowSize(input: { width: number; strip: boolean; screen: Size; tablet: boolean; area: FreeArea }): Size {
  const { width, area } = input;
  const chrome = WINDOW_HEADER + WINDOW_BAR + (input.strip ? WINDOW_STRIP : 0);
  const video = floatingVideoHeight(width, input.screen, input.tablet);
  return { width, height: chrome + Math.min(video, Math.max(LOWEST_VIDEO, area.bottom - area.top - chrome)) };
}

/** The name and the round buttons of the folded window; none of them ever moves. */
export const CAPSULE_NAME = 88;
const CAPSULE_BUTTON = 44;
/** The dot, its gaps and the name, then the microphone, the camera (only when it was on) and the arrow. */
export function capsuleSize(camera: boolean): Size {
  return { width: 16 + 8 + 8 + CAPSULE_NAME + 8 + CAPSULE_BUTTON * (camera ? 3 : 2), height: CAPSULE_BUTTON };
}

/** Where the window stands when nobody holds it. */
export function windowRect(input: { place: WindowPlace; size: Size; area: FreeArea; screen: Size }): Rect {
  const { place, size, area, screen } = input;
  const y = place === null ? area.bottom - size.height : place.edge === "top" ? place.gap : screen.height - place.gap - size.height;
  return {
    x: place?.side === "left" ? area.left : Math.max(area.left, area.right - size.width),
    y: clampTop(y, size.height, area),
    ...size,
  };
}

/** Let go: it holds on to the edge its middle is nearer to, so what was put at the top does not fold into the middle. */
export function placeOf(input: { side: WindowSide; top: number; height: number; area: FreeArea; screen: Size }): NonNullable<WindowPlace> {
  const { side, top, height, area, screen } = input;
  const upper = top + height / 2 < (area.top + area.bottom) / 2;
  return upper ? { side, edge: "top", gap: Math.round(top) } : { side, edge: "bottom", gap: Math.round(screen.height - top - height) };
}

/** Under a finger the window goes no further than the free area. */
export function clampTop(y: number, height: number, area: FreeArea): number {
  "worklet";
  return Math.max(area.top, Math.min(area.bottom - height, y));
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
