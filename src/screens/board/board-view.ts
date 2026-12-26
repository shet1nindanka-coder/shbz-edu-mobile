// The view of the lesson whiteboard (pan and zoom, 93-sync-whiteboard §3.8.4): `WhiteboardView {x, y, scale}`
// with the sheet's size. It changes on every frame of a pan or a pinch, so it is a small store of its own:
// only the layers that draw with it re-render, coalesced to one render per frame.
// [MOBILE] It also knows what the viewer has last seen of his own doing (`place`): a window that is turned or split shows the same thing,
// and that is not a new thing seen — turned back, the sheet stands as it stood (`viewAfterResize`).
import { screenToWorld, type WhiteboardView } from '@/domain/whiteboard';
import type { PresenceView } from '@/domain/whiteboard-select';

import { DEFAULT_TIMERS, type BoardTimers } from './board-engine';
import { EMPTY_PAGE_VIEW } from './board-logic';
import { seenPlace, type SheetPlace } from './board-places';

type Listener = () => void;

export type BoardViewState = { view: WhiteboardView; width: number; height: number };

/** The parts of the window that lie under the islands. */
export type BoardInsets = { top: number; bottom: number };

/** The window has another size now: the view of the same place in it; null — the sheet stays at its corner (a finger is moving it). */
type OnResize = (seen: SheetPlace) => WhiteboardView | null;

export class BoardViewStore {
  private state: BoardViewState = { view: { ...EMPTY_PAGE_VIEW }, width: 0, height: 0 };
  private published: BoardViewState = this.state;
  private readonly listeners = new Set<Listener>();
  private frame: unknown = null;
  private readonly timers: BoardTimers;
  /** Texts measured on screen (world units): the selection frame and the hit test use their real box. */
  private readonly textSizes = new Map<string, { w: number; h: number }>();
  private readonly measureListeners = new Set<Listener>();
  private measureVersion = 0;
  private insets: BoardInsets = { top: 0, bottom: 0 };
  private seen: SheetPlace = this.seenNow(false);
  /** The view on the screen is of `seen` in another window, not one the viewer has made. */
  private fitted = false;
  private onResize: OnResize | null = null;

  constructor(timers: BoardTimers = DEFAULT_TIMERS) {
    this.timers = timers;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What the layers render (the last published frame). */
  getSnapshot = (): BoardViewState => this.published;

  /** The current view (gestures read it between frames). */
  get view(): WhiteboardView {
    return this.state.view;
  }

  get size(): { width: number; height: number } {
    return { width: this.state.width || 800, height: this.state.height || 600 };
  }

  /** What the viewer has last seen by his own doing, or of whom he follows: what a page is remembered by. */
  get place(): SheetPlace {
    return this.seen;
  }

  /** A new view; during a gesture `coalesce` publishes it with the next frame. `whole` — it is «Показать всё». */
  setView(view: WhiteboardView, coalesce = false, whole = false): void {
    this.state = { ...this.state, view };
    this.fitted = false;
    this.seen = this.seenNow(whole);
    this.publish(coalesce);
  }

  /** A page is opened where it was left: `view` — that place in the window there is now. */
  openAt(place: SheetPlace, view: WhiteboardView): void {
    this.state = { ...this.state, view };
    this.fitted = true;
    this.seen = place;
    this.publish(false);
  }

  setResizeHandler(handler: OnResize | null): void {
    this.onResize = handler;
  }

  setSize(width: number, height: number): void {
    if (width === this.state.width && height === this.state.height) return;
    const first = !this.sized;
    this.state = { ...this.state, width, height };
    if (!first) this.fit();
    this.publish(false);
  }

  /** The islands of a phone and of a tablet are of different heights, and the window tells of its size before or after them. */
  setInsets(insets: BoardInsets): void {
    if (insets.top === this.insets.top && insets.bottom === this.insets.bottom) return;
    this.insets = insets;
    if (!this.fitted || !this.sized) return;
    this.fit();
    this.publish(false);
  }

  private fit(): void {
    const view = this.onResize?.(this.seen);
    if (!view) return;
    this.state = { ...this.state, view };
    this.fitted = true;
  }

  private seenNow(whole: boolean): SheetPlace {
    const { width, height } = this.size;
    const { top, bottom } = this.insets;
    return seenPlace(this.state.view, { width, height }, { minX: 0, maxX: width, minY: top, maxY: Math.max(top + 1, height - bottom) }, whole);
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
    this.published = this.state;
    this.listeners.forEach((listener) => listener());
  }

  /** The sheet has been laid out (the first fit waits for its real size). */
  get sized(): boolean {
    return this.state.width > 0 && this.state.height > 0;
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
    const a = screenToWorld(this.state.view, 0, 0);
    const b = screenToWorld(this.state.view, width, height);
    return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
  }

  dispose(): void {
    if (this.frame !== null) this.timers.cancelFrame(this.frame);
    this.frame = null;
  }
}
