// Pure helpers of the reorder sheet (docs/spec/07-developer-content.md §1.1, §3.5): the app sends the
// full id list, exactly like the site's drag & drop does.

/** Moves `id` one position up or down; returns the same array when it cannot move. */
export function moveInOrder(order: readonly string[], id: string, direction: 'up' | 'down'): readonly string[] {
  const index = order.indexOf(id);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= order.length) return order;
  const next = [...order];
  const moved = next[index];
  const swapped = next[target];
  if (moved === undefined || swapped === undefined) return order;
  next[index] = swapped;
  next[target] = moved;
  return next;
}

/** Puts `id` at a typed place, 1 … n; out of range — the nearest end. The same array when it stands there already. */
export function moveToPlace(order: readonly string[], id: string, place: number): readonly string[] {
  const from = order.indexOf(id);
  const to = Math.min(order.length, Math.max(1, Math.floor(place))) - 1;
  if (from < 0 || !Number.isFinite(place) || to === from) return order;
  const next = order.filter((entry) => entry !== id);
  next.splice(to, 0, id);
  return next;
}

/** How far down the list a topic has gone from one order to the other (up — negative): the list is scrolled by it, and the topic stays under the finger. */
export function shiftOf(before: readonly string[], after: readonly string[], id: string, heightOf: (id: string) => number): number {
  const over = (order: readonly string[]) => order.slice(0, Math.max(0, order.indexOf(id))).reduce((sum, other) => sum + heightOf(other), 0);
  return over(after) - over(before);
}

/** Where the list of the sheet stands: how far it is scrolled, and the empty room over its first row and under its last one. */
export type ListPlace = { offset: number; before: number; after: number };

export const LIST_TOP: ListPlace = { offset: 0, before: 0, after: 0 };

/**
 * The list once a topic has passed `distance` of its neighbours (up — negative), so that it and its arrow stay under the finger. At an end there is
 * nothing to scroll, and from the sixth place up every second press took the neighbour (разработчик, round 9): the room the list lacks is added there, and
 * no more of it than is needed — it goes again as the topic comes back. `content` — the height without that room.
 */
export function followMoved({ offset, before }: ListPlace, distance: number, { viewport, content }: { viewport: number; content: number }): ListPlace {
  const wanted = offset + distance;
  // Scrolled down far enough, the room over the first row is not seen: it is given back.
  const room = Math.max(0, before - wanted);
  const top = Math.max(0, wanted - before);
  return { offset: top, before: room, after: Math.max(0, top + viewport - room - content) };
}

/**
 * The same list once the topic is let go: `glideTo` brings the added room out of sight, and then it is taken away with nothing moving. Left there, a
 * topic at the top stood alone at the foot of an empty sheet.
 */
export function atRest({ offset, before }: ListPlace, { viewport, content }: { viewport: number; content: number }): { glideTo: number; place: ListPlace } {
  const glideTo = Math.max(before, Math.min(offset, before + Math.max(0, content - viewport)));
  return { glideTo, place: { offset: glideTo - before, before: 0, after: 0 } };
}

export function isSameOrder(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

/**
 * Applies a saved id order to the cached list (optimistic update and rollback). Items missing from
 * `order` keep their relative position at the end, so a list that changed meanwhile never loses a topic.
 */
export function applyOrder<T extends { id: string }>(items: readonly T[], order: readonly string[]): T[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...items]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const left = rank.get(a.item.id);
      const right = rank.get(b.item.id);
      if (left !== undefined && right !== undefined) return left - right;
      if (left !== undefined) return -1;
      if (right !== undefined) return 1;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

/**
 * The reorder draft follows the server list: ids that disappeared are dropped, new ones are appended in
 * server order, the user's arrangement of the rest is kept.
 */
export function reconcileOrder(draft: readonly string[], server: readonly string[]): string[] {
  const known = new Set(server);
  const kept = draft.filter((id) => known.has(id));
  const seen = new Set(kept);
  return [...kept, ...server.filter((id) => !seen.has(id))];
}
