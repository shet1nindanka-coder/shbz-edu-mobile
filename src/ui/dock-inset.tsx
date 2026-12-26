import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';

/**
 * How much room the floating dock takes at the bottom of a screen: its height, its distance from the
 * bottom edge (the home indicator included) and the gap above it. 0 where there is no dock (signed out).
 * `Screen` pads its content and its footer by this, so the last block can be scrolled clear of the dock.
 */
const DockInsetContext = createContext(0);

export type DockInsetProviderProps = { inset: number; children: ReactNode };

/** Set by the host of the dock (the root layout). */
export function DockInsetProvider({ inset, children }: DockInsetProviderProps) {
  return <DockInsetContext value={inset}>{children}</DockInsetContext>;
}

/** Bottom room taken by the dock, in points; 0 without a dock. */
export function useDockInset(): number {
  return use(DockInsetContext);
}

// The floating window of a video call stands above the dock, over every screen (96 §4.6). It is drawn by one
// host next to the navigator, so its room is a module value, not a context: the screens listen to it, and a
// drag of the window's size re-renders them only when the number changes.
let floatingInset = 0;
const floatingListeners = new Set<() => void>();

/**
 * How much more room the bottom of every screen needs for a window that floats above the dock: its height
 * with the gap, in points, folded or open; 0 when it is closed (`CallHost`).
 */
export function setFloatingInset(height: number): void {
  const next = Number.isFinite(height) ? Math.max(0, Math.round(height)) : 0;
  if (next === floatingInset) return;
  floatingInset = next;
  floatingListeners.forEach((listener) => listener());
}

function subscribeFloatingInset(listener: () => void): () => void {
  floatingListeners.add(listener);
  return () => {
    floatingListeners.delete(listener);
  };
}

const getFloatingInset = (): number => floatingInset + cardRoom;

/** Bottom room taken by what floats over the page — the window of a call, a card that stays —, on top of the dock's; 0 without one. `Screen` adds it itself. */
export function useFloatingInset(): number {
  return useSyncExternalStore(subscribeFloatingInset, getFloatingInset, getFloatingInset);
}

let cardRoom = 0;

/**
 * The same for a card that floats over the dock until it is answered (`UndoToast stays`): the last row of the page and its button lay
 * under it for good. 0 — it has gone.
 */
export function setFloatingCardRoom(height: number): void {
  const next = Number.isFinite(height) ? Math.max(0, Math.round(height)) : 0;
  if (next === cardRoom) return;
  cardRoom = next;
  floatingListeners.forEach((listener) => listener());
}

/**
 * Where the window of a call stands now, in points of the whole window, its gap to what is under it included; null — there is none, or
 * it is over the whiteboard. `useFloatingInset` says how much more a page may be scrolled for it; this says whether it lies on
 * something: the default place of the window was the main button of the lesson (Софья), and a card over it crossed the class (Анна).
 */
export type FloatingWindow = { top: number; bottom: number; left: number; right: number };

let floatingWindowRect: FloatingWindow | null = null;
const windowListeners = new Set<() => void>();

/** Told by the window itself (`CallSurface`). */
export function setFloatingWindow(next: FloatingWindow | null): void {
  const before = floatingWindowRect;
  if (before === next || (before && next && before.top === next.top && before.bottom === next.bottom && before.left === next.left && before.right === next.right)) return;
  floatingWindowRect = next;
  windowListeners.forEach((listener) => listener());
}

/** At the moment of a measurement. */
export const floatingWindow = (): FloatingWindow | null => floatingWindowRect;

function subscribeFloatingWindow(listener: () => void): () => void {
  windowListeners.add(listener);
  return () => {
    windowListeners.delete(listener);
  };
}

export function useFloatingWindow(): FloatingWindow | null {
  return useSyncExternalStore(subscribeFloatingWindow, floatingWindow, floatingWindow);
}

// The button pinned to the bottom of a screen («Сдать фото») is known to that screen alone, and the window of a call covered it.
// Screens under the one in front stay mounted, and one leaves in another commit than the next comes: each speaks for itself, so
// the one that leaves cannot take away what the next has just said.
const pinnedFooters = new Map<object, PinnedFooter>();
/** Told to everybody who listens: another array only when something has changed. */
let pinnedNow: readonly PinnedFooter[] = [];
const pinnedListeners = new Set<() => void>();

/** Where a pinned footer stands across the window: a panel of a tablet has one of its own, a page's takes the whole width. */
export type FooterSpan = { left: number; right: number };

/** `height` — over the dock, its padding for the dock not counted; `left` and `right` — its edges, both from the left edge of the window. */
export type PinnedFooter = FooterSpan & { height: number };

/**
 * How many points the pinned footer of `owner` takes above the dock, its padding for the dock not counted; 0 — it has none, or its
 * screen is no longer in front. `Screen` and `Panel` say it by themselves; `span` — the edges of a footer that is not as wide as the window.
 */
export function setPinnedFooterInset(owner: object, height: number, span?: FooterSpan): void {
  const own = Number.isFinite(height) ? Math.max(0, Math.round(height)) : 0;
  const before = pinnedFooters.get(owner);
  if (own === 0) {
    if (!before) return;
    pinnedFooters.delete(owner);
  } else {
    const left = span ? Math.round(span.left) : 0;
    const right = span ? Math.round(span.right) : Infinity;
    if (before && before.height === own && before.left === left && before.right === right) return;
    pinnedFooters.set(owner, { height: own, left, right });
  }
  pinnedNow = [...pinnedFooters.values()];
  pinnedListeners.forEach((listener) => listener());
}

function subscribePinnedFooter(listener: () => void): () => void {
  pinnedListeners.add(listener);
  return () => {
    pinnedListeners.delete(listener);
  };
}

const getPinnedFooters = (): readonly PinnedFooter[] => pinnedNow;
const getPinnedFooterInset = (): number => Math.max(0, ...pinnedNow.map((footer) => footer.height));

/** Every footer pinned above the dock in front, with its place: two panels of a tablet may have one each. The same array while nothing changes. */
export function usePinnedFooters(): readonly PinnedFooter[] {
  return useSyncExternalStore(subscribePinnedFooter, getPinnedFooters, getPinnedFooters);
}

/** Height of the footer pinned above the dock on the screen in front, of several the highest; 0 without one and while the keyboard is up. */
export function usePinnedFooterInset(): number {
  return useSyncExternalStore(subscribePinnedFooter, getPinnedFooterInset, getPinnedFooterInset);
}
