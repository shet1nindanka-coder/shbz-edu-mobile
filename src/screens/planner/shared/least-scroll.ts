// How far the body of a student's sheet has to move for the statement of the picked number to be read over the marks. Pure — unit-tested in
// tests/planner-number-pick.test.ts; what is measured and when is in `use-card-reveal.ts`.

/** Everything in points of the window. */
export type CardInSight = {
  /** The part of the scroller nothing covers. */
  top: number;
  bottom: number;
  /** «№ 010209» with its buttons begins here. */
  cardTop: number;
  /** Where the statement ends — without the answer of the bank under it. */
  statementEnd: number;
};

/**
 * Positive — down. The least distance that brings the number and its whole statement into sight; a statement higher than the room goes only
 * as far as «№ …» at the top. Both in sight already — nothing moves: under a set of three the body never stirs.
 */
export function leastScroll({ top, bottom, cardTop, statementEnd }: CardInSight): number {
  const room = cardTop - top;
  const hidden = statementEnd - bottom;
  if (hidden > 0) return Math.min(hidden, room);
  return room < 0 ? room : 0;
}
