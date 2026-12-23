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
 * with the gap, in points; 0 when it is closed or collapsed (`CallHost`).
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

const getFloatingInset = (): number => floatingInset;

/** Bottom room taken by the floating window, on top of the dock's; 0 without one. `Screen` adds it itself. */
export function useFloatingInset(): number {
  return useSyncExternalStore(subscribeFloatingInset, getFloatingInset, getFloatingInset);
}
