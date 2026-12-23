// The memory behind `useSeenRows` (pure — unit-tested in tests/stable-list-seen-rows.test.ts).
import { keepSeenRows } from '@/domain/stable-list';

export type SeenMemory<T> = {
  resetKey: string;
  /** The server's rows this memory has taken in. */
  fresh: readonly T[];
  /** What stands on the screen, in the order of first appearance. */
  rows: readonly T[];
  /** Items that no longer exist: they do not come back until `resetKey` changes. */
  dropped: ReadonlySet<string>;
};

const NOTHING_DROPPED: ReadonlySet<string> = new Set();

function sameRows<T>(left: readonly T[], right: readonly T[]): boolean {
  return left === right || (left.length === right.length && left.every((row, index) => row === right[index]));
}

/** A fresh memory: the rows as the server sent them. */
export function startSeen<T>(resetKey: string, freshRows: readonly T[]): SeenMemory<T> {
  return { resetKey, fresh: freshRows, rows: freshRows, dropped: NOTHING_DROPPED };
}

/**
 * The memory after a render with `freshRows`; the same object when there is no news. An answer is taken in
 * once, when it arrives: a row a write returned (`putSeenRow`) is therefore not covered again by the older
 * answer that is still in the cache.
 */
export function takeFresh<T>(memory: SeenMemory<T>, freshRows: readonly T[], keyOf: (item: T) => string, resetKey: string): SeenMemory<T> {
  if (memory.resetKey !== resetKey) return startSeen(resetKey, freshRows);
  if (sameRows(memory.fresh, freshRows)) return memory;
  const alive = memory.dropped.size === 0 ? freshRows : freshRows.filter((row) => !memory.dropped.has(keyOf(row)));
  return { ...memory, fresh: freshRows, rows: keepSeenRows(memory.rows, alive, keyOf) };
}

/** The row a write returned stands in the place of the shown one; a row that is not shown is not added. */
export function putSeenRow<T>(memory: SeenMemory<T>, row: T, keyOf: (item: T) => string): SeenMemory<T> {
  const key = keyOf(row);
  if (!memory.rows.some((shown) => keyOf(shown) === key)) return memory;
  return { ...memory, rows: memory.rows.map((shown) => (keyOf(shown) === key ? row : shown)) };
}

/** The item no longer exists: it leaves the list, also when a late answer still holds it. */
export function dropSeenRow<T>(memory: SeenMemory<T>, key: string, keyOf: (item: T) => string): SeenMemory<T> {
  if (memory.dropped.has(key)) return memory;
  return { ...memory, rows: memory.rows.filter((shown) => keyOf(shown) !== key), dropped: new Set([...memory.dropped, key]) };
}
