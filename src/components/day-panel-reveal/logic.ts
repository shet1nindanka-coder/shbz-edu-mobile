// How far a page scrolls to show the picked day's panel (pure — tests/day-panel-reveal.test.ts).

export type DayPanelPlace = {
  /** The panel's top edge in the window. */
  top: number;
  height: number;
};

/** The part of the window a page or a panel of a tablet really shows: under its top edge, above the dock or the panel's hazy lower edge. */
export type VisibleBand = { top: number; bottom: number };

/**
 * The head of a picked day and its first row, at the usual text size: as much of it as a tap in the month brings into view on a phone. Brought up whole, a
 * day of five lessons pushed the month off the screen, and a quick second press on the next day fell on a lesson (Игорь, round 9). On 390 × 844
 * nothing moves, on 375 × 667 about forty points.
 */
export const DAY_HEAD_SHOWN = 168;

/** What a panel shows of its content, from the place of its scroller in the window; `fade` — the thick part of the haze over its lower edge. */
export const panelBand = (scroller: { top: number; height: number }, fade: number): VisibleBand => ({ top: scroller.top, bottom: scroller.top + scroller.height - fade });

/**
 * The smallest move down that brings the panel into view, as the browser's `scrollIntoView({ block: 'nearest' })`:
 * 0 when it is there already; a panel taller than the band is brought up to the band's top, never past it.
 */
export function dayPanelScrollDelta(panel: DayPanelPlace, band: VisibleBand, margin = 0): number {
  const below = panel.top + panel.height + margin - band.bottom;
  const room = panel.top - band.top - margin;
  return Math.max(0, Math.min(below, room));
}

/** Top edges in the window, read at one moment: of what scrolls, of its content, of the panel in it. */
export type PanelTops = { scroller: number; content: number; panel: number };

/**
 * Where the scroller has to stand for the panel to be at `held` again, after what lies over it has become longer or shorter (102 · 4.10); null — it
 * stands right, or as near as it can: over the top of the page there is nothing to scroll.
 */
export function heldScrollOffset({ scroller, content, panel }: PanelTops, held: number): number | null {
  const scrolled = scroller - content;
  const wanted = Math.max(0, scrolled + panel - held);
  return Math.abs(wanted - scrolled) < 1 ? null : wanted;
}
