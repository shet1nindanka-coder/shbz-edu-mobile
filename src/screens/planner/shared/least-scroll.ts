// How far the body of a student's sheet has to move for the statement — or the solution — of the picked number to be read over the marks, and a list for the
// answer under its rows. Pure — unit-tested in tests/planner-number-pick.test.ts; what is measured and when is in `use-card-reveal.ts` and
// `use-answer-reveal.ts`.

/** Everything in points of the window. */
export type CardInSight = {
  /** The part of the scroller nothing covers. */
  top: number;
  bottom: number;
  /** «№ 010209» with its buttons begins here. */
  cardTop: number;
  /** Where that ends which the number is opened for: its statement — without the answer of the bank under it —, or the line of its solution. */
  shownEnd: number;
};

/**
 * Positive — down. The least distance that brings the number and its whole statement (or solution) into sight; one higher than the room goes only
 * as far as «№ …» at the top. Both in sight already — nothing moves: under a set of three the body never stirs.
 */
export function leastScroll({ top, bottom, cardTop, shownEnd }: CardInSight): number {
  const room = cardTop - top;
  const hidden = shownEnd - bottom;
  if (hidden > 0) return Math.min(hidden, room);
  return room < 0 ? room : 0;
}

/** Everything in points of the window. */
export type AnswerInSight = {
  /** What the list shows of its rows. */
  top: number;
  bottom: number;
  /** The row that was worked with. */
  rowTop: number;
  rowBottom: number;
  /** Where the answer under the last row ends. */
  answerEnd: number;
};

/**
 * How far down a list goes for the answer under its last row to be seen: never so far that the row it is about leaves. A row that is out of
 * sight already holds nothing.
 */
export function answerScroll({ top, bottom, rowTop, rowBottom, answerEnd }: AnswerInSight): number {
  const hidden = Math.max(0, answerEnd - bottom);
  const rowSeen = rowTop >= top && rowBottom <= bottom;
  return rowSeen ? Math.min(hidden, rowTop - top) : hidden;
}
