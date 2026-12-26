// What is hidden above and below the visible part of a scroller. Pure: unit-tested in tests/ui-scroll-edges.test.ts.

export type ScrollBox = {
  /** How far the content is scrolled. */
  offset: number;
  /** Height of the visible part. */
  viewport: number;
  /** Height of the whole content. */
  content: number;
};

/** Less than a point is rounding of the layout, not a hidden line. */
const ROUNDING = 1;

/**
 * Which edges cut the content: `above` — it is scrolled up under the top one, `below` — it goes on under the bottom one. `endRoom` —
 * the empty room after the last of it.
 */
export function hiddenEdges({ offset, viewport, content }: ScrollBox, endRoom = 0): { above: boolean; below: boolean } {
  // Not measured yet: a line that appears and goes at once would blink.
  if (viewport <= 0 || content <= 0) return { above: false, below: false };
  return { above: offset > ROUNDING, below: content - viewport - offset > endRoom + ROUNDING };
}
