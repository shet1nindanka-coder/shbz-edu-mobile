// How much of the window the islands of the board take at its edges, safe area included: the sheet is scrolled so that they never cover its first and
// last lines (docs/spec/101-sync-contract.md §3.3). The functions of `@/domain/whiteboard-sheet` get it as `ViewportSize.insets`; the site has constants
// of its own islands there. Pure: `tests/whiteboard-sheet.test.ts` holds the table of every window.
import type { SheetInsets } from '@/domain/whiteboard-sheet';

/** An island: a row of 44 and its padding. */
export const BOARD_ISLAND = 52;
/** The row of colours over the tools, and the air between the two. */
const COLOURS = 44;
const COLOURS_GAP = 8;
/** The air between an island and the edge, and between an island and the sheet. */
const GAP = { phone: 8, tablet: 12 } as const;
/** A window so low (a small Android phone, a keyboard apart) keeps one row at the bottom: the colours lie over the sheet. */
const LOW_WINDOW = 480;

/** Of ONE row of colours, whatever tool is in the hand: the sheet does not jump with the tool. What the column takes more is `ViewportSize.below`. */
export function boardInsets({ height, safe, phone }: { height: number; safe: { top: number; bottom: number }; phone: boolean }): SheetInsets {
  const gap = phone ? GAP.phone : GAP.tablet;
  const low = phone && height - safe.top - safe.bottom <= LOW_WINDOW;
  return {
    top: safe.top + gap + BOARD_ISLAND + gap,
    bottom: safe.bottom + gap + BOARD_ISLAND + (low ? 0 : COLOURS_GAP + COLOURS) + gap,
    side: gap,
  };
}
