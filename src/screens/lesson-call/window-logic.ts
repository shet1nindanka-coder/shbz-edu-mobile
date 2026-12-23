/**
 * The floating window of a lesson call (docs/spec/95-sync-lesson-call.md §3.9.3): how large it is, where it may stand,
 * to which side it goes when it is let go, and what of it is remembered. Pure: `tests/call-window.test.ts`.
 */
import { clampFloating } from "@/domain/lesson-call-view";

import { WINDOW_BAR, WINDOW_HEADER, WINDOW_STRIP, windowHasStrip, type Rect, type Size } from "./layout";

type Insets = { top: number; right: number; bottom: number; left: number };

const EDGE = 8;

export type WindowSide = "left" | "right";
/** Where the window was put; null until it has been moved — then it keeps to the bottom right corner. */
export type WindowPlace = {
  side: WindowSide;
  /** From the bottom edge of the screen to the bottom of the window: a change of its height keeps that edge. */
  bottom: number;
} | null;
export type WindowPrefs = { place: WindowPlace; width: number | null };

export const CALL_WINDOW_KEY = "shbz-call-window";
export const DEFAULT_WINDOW: WindowPrefs = { place: null, width: null };

export function parseWindowPrefs(raw: string | null): WindowPrefs {
  let stored: { place?: { side?: unknown; bottom?: unknown } | null; width?: unknown } | null;
  try {
    stored = JSON.parse(raw ?? "null") as typeof stored;
  } catch {
    return DEFAULT_WINDOW;
  }
  if (typeof stored !== "object" || stored === null) return DEFAULT_WINDOW;
  const { place, width } = stored;
  const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  return {
    place: place && (place.side === "left" || place.side === "right") && isNumber(place.bottom) ? { side: place.side, bottom: place.bottom } : null,
    width: isNumber(width) ? width : null,
  };
}

/** The edges the window may touch, the gap included. */
export type FreeArea = { left: number; top: number; right: number; bottom: number };

export function freeArea(input: {
  screen: Size;
  insets: Insets;
  /** Room the dock takes from the bottom edge; 0 when it is not shown. */
  dock: number;
  /** Top edge of the keyboard; null when it is down. */
  keyboardTop: number | null;
}): FreeArea {
  const { screen, insets, dock, keyboardTop } = input;
  const floor = Math.min(screen.height - insets.bottom - EDGE, dock > 0 ? screen.height - dock : Infinity, keyboardTop === null ? Infinity : keyboardTop - EDGE);
  return { left: insets.left + EDGE, top: insets.top + EDGE, right: screen.width - insets.right - EDGE, bottom: floor };
}

/**
 * The tools and the colours of the whiteboard stand at the bottom: a window nobody has moved keeps above them. On a phone
 * the shapes add a row, and on a narrow one the line widths take a third.
 */
export function boardGap(width: number): number {
  if (width < 375) return 204;
  return width < 640 ? 168 : width < 1100 ? 136 : 68;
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
 * The picture in its own proportions within 3:4 … 16:9 (a notebook held upright must not become a narrow strip), an avatar
 * 4:3; at most a third of a phone, 60 % of a tablet.
 */
export function floatingVideoHeight(width: number, aspect: number | null, screen: Size, tablet: boolean): number {
  const shape = aspect === null ? 4 / 3 : Math.min(16 / 9, Math.max(3 / 4, aspect));
  return Math.round(Math.min(width / shape, screen.height * (tablet ? 0.6 : 1 / 3)));
}

/** The whole window; a low place (the keyboard is up) takes it from the video. */
export function windowSize(input: { width: number; aspect: number | null; tiles: number; screen: Size; tablet: boolean; area: FreeArea }): Size {
  const { width, tiles, area } = input;
  const chrome = WINDOW_HEADER + WINDOW_BAR + (windowHasStrip(width, tiles) ? WINDOW_STRIP : 0);
  const video = floatingVideoHeight(width, input.aspect, input.screen, input.tablet);
  return { width, height: chrome + Math.min(video, Math.max(88, area.bottom - area.top - chrome)) };
}

/** Where the window stands when nobody holds it. */
export function windowRect(input: { place: WindowPlace; size: Size; area: FreeArea; screen: Size; onBoard: boolean; bottomInset: number }): Rect {
  const { place, size, area, screen } = input;
  const floor = place ? screen.height - place.bottom : input.onBoard ? screen.height - input.bottomInset - boardGap(screen.width) : area.bottom;
  return {
    x: place?.side === "left" ? area.left : Math.max(area.left, area.right - size.width),
    y: clampTop(floor - size.height, size.height, area),
    ...size,
  };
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
