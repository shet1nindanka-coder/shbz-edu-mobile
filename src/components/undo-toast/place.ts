// Where the floating card stands. No React; tests/toast-place.test.ts.
import type { FloatingWindow, PinnedFooter } from '@/ui/dock-inset';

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
  /** The buttons pinned over the dock (`usePinnedFooters`): of the page, or of one panel of a tablet. */
  footers?: readonly PinnedFooter[];
  /** A tablet's page is two panels: the card belongs to the left one. */
  tablet?: boolean;
};

/** The row over the dock the card may take: two lines of words. */
const CARD_ROW = 64;
/** Beside anything lower — a folded window — the narrow card would be the higher of the two: it stands over that. */
const HIGH_WINDOW = 160;
const NARROWEST = 124;
const NARROW_BELOW = 300;

/**
 * Over the dock from edge to edge on a phone; on a tablet at the left gutter and half of the window wide at most — over the end of the
 * list whose row was pressed: in the middle it stood astride both panels, on the button of a student nobody had touched. Where it
 * crosses a pinned button it stands over that. The window of a call mostly stands in that very place: over it the card crossed the
 * middle of the list («перечёркивает Кирилла с Марией», Анна), so beside a high window it takes the strip that is left.
 */
export function toastPlace({ window, screen, bottom, gutter, gap, footers = [], tablet = false }: ToastPlaceInput): ToastPlace {
  const most = tablet ? Math.floor(screen.width / 2) - gutter : screen.width - 2 * gutter;
  /** Between `from` and `to`, both from the left edge of the screen; nothing wider than `most`. */
  const between = (from: number, to: number, over = bottom, narrow = false): ToastPlace => {
    const end = Math.min(to, from + most);
    const crossed = footers.filter((footer) => footer.left < end && footer.right > from).map((footer) => footer.height);
    return { left: from, right: screen.width - end, bottom: Math.max(over, bottom + Math.max(0, ...crossed)), narrow };
  };
  const start = gutter;
  const finish = screen.width - gutter;
  const whole = between(start, finish);
  // The window stands over a pinned button as well: what counts is the row the card really takes.
  if (window === null || window.bottom <= screen.height - whole.bottom - CARD_ROW) return whole;
  const before = window.left - gap - gutter;
  const after = screen.width - window.right - gap - gutter;
  // On a tablet the strip at its left comes first: at its right is somebody else's panel.
  const atLeft = tablet ? before >= NARROWEST : before >= after;
  const room = atLeft ? before : after;
  if (window.bottom - window.top < HIGH_WINDOW || room < NARROWEST) {
    const crosses = !tablet || window.left < screen.width - whole.right;
    return crosses ? between(start, finish, screen.height - window.top + gap) : whole;
  }
  const narrow = room < NARROW_BELOW;
  return atLeft ? between(start, window.left - gap, bottom, narrow) : between(window.right + gap, finish, bottom, narrow);
}
