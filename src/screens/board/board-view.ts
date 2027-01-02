// The view of the lesson whiteboard (pan and zoom, 101-sync-contract §3.3): `WhiteboardView {x, y, scale}` of the A4 sheet with the window's size. It changes
// on every frame of a pan or a pinch, so it is a small store of its own: only the layers that draw with it re-render, coalesced to one render per
// frame. **No view is set past `clampSheetView`**: the sheet never leaves the window.
// [MOBILE] It also knows what the viewer has last seen of his own doing (`place`): a window that is turned or split shows the same lines,
// and that is not a new thing seen — turned back, the sheet stands as it stood.
import { screenToWorld, type WhiteboardView } from '@/domain/whiteboard';
import type { PresenceView } from '@/domain/whiteboard-select';
import { SHEET, clampSheetView, isWholeSheet, resizeSheetView, sheetTopLine, wideSheetView, type SheetInsets, type ViewportSize } from '@/domain/whiteboard-sheet';

import { DEFAULT_TIMERS, type BoardTimers } from './board-engine';

type Listener = () => void;

/** The window of the board: its size, what of it lies under the islands, and how much more at the bottom (`below`) and at the top (`above`). */
export type BoardWindow = ViewportSize & { insets: SheetInsets; below: number };

/** The window for what has to be SEEN: what stands at the top in the middle lies over the sheet as the islands do. */
export const windowInSight = (size: BoardWindow): BoardWindow =>
  size.above ? { ...size, insets: { ...size.insets, top: size.insets.top + size.above }, above: 0 } : size;

/** A view in the window it was made in: in another window the same lines are shown by it (`resizeSheetView`). */
export type SheetPlace = { view: WhiteboardView; size: BoardWindow };

/** What the percent button does now: the whole sheet, the full width; `none` — both are one view (a tall phone), and the sheet stands so. */
export type SheetFit = 'whole' | 'width' | 'none';

export function sheetFit(view: WhiteboardView, size: ViewportSize): SheetFit {
  if (!isWholeSheet(view, size)) return 'whole';
  return isWholeSheet(wideSheetView(size), size) ? 'none' : 'width';
}

const isSameWindow = (from: BoardWindow, to: BoardWindow): boolean =>
  from.width === to.width && from.height === to.height && from.insets.top === to.insets.top && from.insets.bottom === to.insets.bottom && from.insets.side === to.insets.side;

/**
 * The place in a window of another size: the first line stays the first, full width stays full width, the whole sheet whole (`resizeSheetView`). Where both
 * are one view — a tall phone, half of an iPad — it was the full width: that is how a sheet opens (owner 01.01.2027), and it is what he writes at.
 */
function placeIn({ view, size: from }: SheetPlace, to: BoardWindow): WhiteboardView {
  const { top, bottom } = to.insets;
  if (isSameWindow(from, to)) return clampSheetView(view, to);
  // Down under a bar the sheet was pulled for the bar, not for the lines.
  const still = { ...to, above: 0 };
  const wide = wideSheetView(still);
  const moved = sheetFit(view, from) === 'none' ? clampSheetView({ scale: wide.scale, x: 0, y: top - sheetTopLine(view, from) * wide.scale }, still) : resizeSheetView(view, from, still);
  // One that fits the window stands in the middle of it, as it is opened.
  return SHEET.height * moved.scale <= to.height - top - bottom ? clampSheetView({ ...moved, y: Infinity }, still) : moved;
}

export type BoardViewState = { view: WhiteboardView; width: number; height: number; fit: SheetFit };

/**
 * The window has another size now: the view in it; null — a finger is on the sheet, and it only keeps to the window. `seen` — what the viewer has last done,
 * `moved` — the same lines in this window.
 */
type OnResize = (seen: SheetPlace, moved: WhiteboardView) => WhiteboardView | null;

const NO_INSETS: SheetInsets = { top: 0, bottom: 0, side: 0 };

export class BoardViewStore {
  private current: WhiteboardView = { x: 0, y: 0, scale: 1 };
  private window: BoardWindow = { width: 0, height: 0, below: 0, above: 0, insets: NO_INSETS };
  private published: BoardViewState = { view: this.current, width: 0, height: 0, fit: 'whole' };
  private readonly listeners = new Set<Listener>();
  private frame: unknown = null;
  private readonly timers: BoardTimers;
  /** Texts measured on screen (world units): the selection frame and the hit test use their real box. */
  private readonly textSizes = new Map<string, { w: number; h: number }>();
  private readonly measureListeners = new Set<Listener>();
  private measureVersion = 0;
  private seen: SheetPlace = { view: this.current, size: this.size };
  private onResize: OnResize | null = null;

  /** `initial` — the window the board is going to fill: without it there is no sheet on the desk until the first layout, and the page blinks. */
  constructor(timers: BoardTimers = DEFAULT_TIMERS, initial: Pick<BoardWindow, 'width' | 'height' | 'insets'> | null = null) {
    this.timers = timers;
    if (!initial) return;
    this.window = { ...initial, below: 0, above: 0 };
    this.setView(wideSheetView(this.size));
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What the layers render (the last published frame). */
  getSnapshot = (): BoardViewState => this.published;

  /** The current view (gestures read it between frames). */
  get view(): WhiteboardView {
    return this.current;
  }

  /** The window as the rules of the sheet take it. */
  get size(): BoardWindow {
    return { ...this.window, width: this.window.width || 800, height: this.window.height || 600 };
  }

  /** What the viewer has last seen by his own doing, or of whom he follows: what a sheet is remembered by. */
  get place(): SheetPlace {
    return this.seen;
  }

  /** A new view, kept to the sheet; during a gesture `coalesce` publishes it with the next frame. */
  setView(view: WhiteboardView, coalesce = false): void {
    this.current = clampSheetView(view, this.room);
    this.see();
    this.publish(coalesce);
  }

  /**
   * Something has been done on the sheet: a line, a frame, a thing moved or put. What he looks at now is the place it is remembered by — without this a tablet
   * that was turned back stood where it had stood before the first turn, and what had been written since was out of sight.
   */
  see(): void {
    this.seen = { view: this.current, size: this.size };
  }

  /**
   * Where the sheet may stand. What it was pulled out from under may have gone since — a note, or a bar while the finger is down: the sheet does not jump against
   * the finger then, it stays and only goes back.
   */
  private get room(): BoardWindow {
    const { current, size } = this;
    const beyond = current.y - clampSheetView(current, size).y;
    return beyond === 0 ? size : { ...size, above: (size.above ?? 0) + Math.max(0, beyond), below: size.below + Math.max(0, -beyond) };
  }

  /** A sheet is opened where it was left, maybe in another window: `moved` — as what has to be seen of it asks (`OnResize`). */
  openAt(place: SheetPlace, moved = this.placeOf(place)): void {
    this.current = clampSheetView(moved, this.sizeFor(place));
    this.seen = place;
    this.publish(false);
  }

  /** The same lines in the window of now. */
  placeOf(place: SheetPlace): WhiteboardView {
    return placeIn(place, this.sizeFor(place));
  }

  /**
   * The note over the tools of this sheet comes a moment after the sheet: scrolled past it, the place was taken for one beyond the end, and the last line he had
   * written lay under the note.
   */
  private sizeFor({ size: from }: SheetPlace): BoardWindow {
    const { size } = this;
    return isSameWindow(from, size) ? { ...size, below: Math.max(size.below, from.below) } : size;
  }

  /**
   * The board itself moves the sheet: out from under a bar, and back. In the window in which he has last done something that is how he sees it from then on; in
   * one between — the tablet is turned, or shares its screen — it is not, and turned back the sheet stands as it stood.
   */
  pull(view: WhiteboardView): void {
    const isHis = isSameWindow(this.seen.size, this.size);
    this.current = clampSheetView(view, this.room);
    if (isHis) this.see();
    this.publish(false);
  }

  setResizeHandler(handler: OnResize | null): void {
    this.onResize = handler;
  }

  setSize(width: number, height: number): void {
    if (width === this.window.width && height === this.window.height) return;
    this.resize({ ...this.window, width, height });
  }

  /** The islands of a phone and of a tablet are of different heights, and the window tells of its size before or after them. */
  setInsets(insets: SheetInsets): void {
    const now = this.window.insets;
    if (insets.top === now.top && insets.bottom === now.bottom && insets.side === now.side) return;
    this.resize({ ...this.window, insets });
  }

  /** The notes over the tools have come or gone: the sheet can be scrolled past them, and does not move by itself. */
  setBelow(below: number): void {
    this.window = { ...this.window, below };
  }

  /** The same of what stands at the top in the middle: the first lines can be pulled out from under it. */
  setAbove(above: number): void {
    this.window = { ...this.window, above };
  }

  /**
   * What stood at the top has gone: the sheet pulled out from under it goes back, or a strip of the bare desk stays over its first line. `above` — of what is left
   * there, how much counts. False — it stands right.
   */
  settle(above = this.size.above): boolean {
    const back = clampSheetView(this.current, { ...this.size, above, below: this.room.below });
    if (back.y === this.current.y) return false;
    this.pull(back);
    return true;
  }

  private resize(next: BoardWindow): void {
    const first = !this.sized;
    this.window = next;
    if (!first && this.sized) {
      const { size, seen } = this;
      const moved = placeIn(seen, size);
      this.current = clampSheetView((this.onResize ? this.onResize(seen, moved) : moved) ?? this.current, size);
    }
    this.publish(false);
  }

  private publish(coalesce: boolean): void {
    if (coalesce) {
      if (this.frame !== null) return;
      this.frame = this.timers.requestFrame(() => {
        this.frame = null;
        this.emit();
      });
      return;
    }
    if (this.frame !== null) {
      this.timers.cancelFrame(this.frame);
      this.frame = null;
    }
    this.emit();
  }

  private emit(): void {
    const { width, height } = this.window;
    this.published = { view: this.current, width, height, fit: sheetFit(this.current, this.size) };
    this.listeners.forEach((listener) => listener());
  }

  /** The sheet has been laid out (the first fit waits for its real size). */
  get sized(): boolean {
    return this.window.width > 0 && this.window.height > 0;
  }

  subscribeMeasure = (listener: Listener): (() => void) => {
    this.measureListeners.add(listener);
    return () => this.measureListeners.delete(listener);
  };

  getMeasureVersion = (): number => this.measureVersion;

  /** A text item's laid-out size; listeners hear only a real change. */
  measureText = (id: string, w: number, h: number): void => {
    const previous = this.textSizes.get(id);
    if (previous && Math.abs(previous.w - w) < 0.5 && Math.abs(previous.h - h) < 0.5) return;
    this.textSizes.set(id, { w, h });
    this.measureVersion += 1;
    this.measureListeners.forEach((listener) => listener());
  };

  textSize(id: string): { w: number; h: number } | null {
    return this.textSizes.get(id) ?? null;
  }

  /** The visible part of the board in world units (what followers see). */
  visibleWorld(): PresenceView {
    const { width, height } = this.size;
    const a = screenToWorld(this.current, 0, 0);
    const b = screenToWorld(this.current, width, height);
    return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
  }

  dispose(): void {
    if (this.frame !== null) this.timers.cancelFrame(this.frame);
    this.frame = null;
  }
}
