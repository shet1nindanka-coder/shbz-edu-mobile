// Where the floating card stands. No React; tests/toast-place.test.ts.
import type { FloatingWindow } from '@/ui/dock-inset';

export type ToastPlace = {
  /** From the edges of the screen. */
  left: number;
  right: number;
  bottom: number;
  /** Beside the window there is room for the words alone: the buttons stand under them. */
  narrow: boolean;
};

export type ToastPlaceInput = {
  /** The window of a running call (`useFloatingWindow`). */
  window: FloatingWindow | null;
  screen: { width: number; height: number };
  /** Over the dock. */
  bottom: number;
  gutter: number;
  gap: number;
};

/** The row over the dock the card may take: two lines of words. */
const CARD_ROW = 64;
/** Beside anything lower — a folded window — the narrow card would be the higher of the two: it stands over that. */
const HIGH_WINDOW = 160;
const NARROWEST = 124;
const NARROW_BELOW = 300;

/**
 * Over the dock from edge to edge. The window of a call mostly stands in that very place: over it the card crossed the middle of the
 * list («перечёркивает Кирилла с Марией», Анна), so beside a high window it takes the strip that is left.
 */
export function toastPlace({ window, screen, bottom, gutter, gap }: ToastPlaceInput): ToastPlace {
  const whole = { left: gutter, right: gutter, bottom, narrow: false };
  if (window === null || window.bottom <= screen.height - bottom - CARD_ROW) return whole;
  const before = window.left - gap - gutter;
  const after = screen.width - window.right - gap - gutter;
  const room = Math.max(before, after);
  if (window.bottom - window.top < HIGH_WINDOW || room < NARROWEST) return { ...whole, bottom: Math.max(bottom, screen.height - window.top + gap) };
  const narrow = room < NARROW_BELOW;
  return before >= after ? { left: gutter, right: screen.width - window.left + gap, bottom, narrow } : { left: window.right + gap, right: gutter, bottom, narrow };
}
