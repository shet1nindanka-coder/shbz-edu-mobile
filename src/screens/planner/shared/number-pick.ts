// Which number of a student's set is open, on a lesson and in a homework draft alike. Pure — unit-tested in
// tests/planner-number-pick.test.ts.

/**
 * The number a teacher has picked, by the number itself and not by its row: one that is taken out and put back is a new row.
 * `otherwise` — what is shown while the picked one is not in the set: its neighbour after the bin, the one that was open while
 * the added number is still being saved.
 */
export type NumberPick = { id: string; otherwise: string | null };

/**
 * The next tile after the one that leaves, in the order they are drawn; after the last one — the one before it. Null — nothing is
 * left. The board used to go back to its own choice, the first number, and the bin then stood under the finger for that one.
 */
export function neighbourOf(ids: readonly string[], removedId: string): string | null {
  const at = ids.indexOf(removedId);
  return at < 0 ? null : (ids[at + 1] ?? ids[at - 1] ?? null);
}

/** The picked number while it is in the set, else the one that stands in its place, else what the board chooses itself. */
export function shownNumber<T extends { homeworkNumberId: string }>(items: readonly T[], pick: NumberPick | undefined, choose: (items: readonly T[]) => T | null): T | null {
  const byId = (id: string | null | undefined) => (id ? items.find((item) => item.homeworkNumberId === id) : undefined);
  return byId(pick?.id) ?? byId(pick?.otherwise) ?? choose(items);
}
