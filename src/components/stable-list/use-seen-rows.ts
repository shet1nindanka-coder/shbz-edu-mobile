import { useCallback, useState } from 'react';

import { dropSeenRow, putSeenRow, startSeen, takeFresh, type SeenMemory } from './seen-rows';

export type SeenRows<T> = {
  rows: T[];
  /** The row a write returned: it replaces the shown one in place. */
  put: (row: T) => void;
  /** The item no longer exists: it leaves the list until `resetKey` changes. */
  drop: (key: string) => void;
};

/**
 * The rows a person is looking at (owner 09.12.2026; the site's `keepSeenRows`, 95-sync-teacher-students §2.1): a
 * shown row keeps its place and stays even when the server's portion no longer holds it — the student who
 * was just called stops being urgent but does not vanish from the page. Its data is the freshest known: the
 * server's, or the row a write returned (`put`). New rows follow in the server's order. A new `resetKey`
 * (the visit, the scope, the query, the filters) starts afresh.
 *
 * `freshRows` keep their identity between renders (a query's data does); `keyOf` is a module-level function.
 */
export function useSeenRows<T>(freshRows: readonly T[], keyOf: (item: T) => string, resetKey: string): SeenRows<T> {
  const [memory, setMemory] = useState<SeenMemory<T>>(() => startSeen(resetKey, freshRows));
  // State derived from props, set during render: the first frame with fresh data already has the remembered
  // places. `takeFresh` returns the same object when there is no news, so this settles after one pass.
  const current = takeFresh(memory, freshRows, keyOf, resetKey);
  if (current !== memory) setMemory(current);

  const put = useCallback((row: T) => setMemory((shown) => putSeenRow(shown, row, keyOf)), [keyOf]);
  const drop = useCallback((key: string) => setMemory((shown) => dropSeenRow(shown, key, keyOf)), [keyOf]);
  return { rows: current.rows as T[], put, drop };
}
