// How far a page scrolls to show the picked day's panel (pure — tests/day-panel-reveal.test.ts).

export type DayPanelPlace = {
  /** The panel's top edge in the window. */
  top: number;
  height: number;
};

/** The part of the window a screen really shows: under its top edge, above the dock. */
export type VisibleBand = { top: number; bottom: number };

/**
 * The smallest move down that brings the panel into view, as the browser's `scrollIntoView({ block: 'nearest' })`:
 * 0 when it is there already; a panel taller than the band is brought up to the band's top, never past it.
 */
export function dayPanelScrollDelta(panel: DayPanelPlace, band: VisibleBand, margin = 0): number {
  const below = panel.top + panel.height + margin - band.bottom;
  const room = panel.top - band.top - margin;
  return Math.max(0, Math.min(below, room));
}
