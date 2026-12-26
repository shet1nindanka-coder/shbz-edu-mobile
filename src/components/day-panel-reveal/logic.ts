// How far a page scrolls to show the picked day's panel (pure — tests/day-panel-reveal.test.ts).

export type DayPanelPlace = {
  /** The panel's top edge in the window. */
  top: number;
  height: number;
};

/** The part of the window a page or a panel of a tablet really shows: under its top edge, above the dock or the panel's hazy lower edge. */
export type VisibleBand = { top: number; bottom: number };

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
