import { useState } from 'react';

import { keepFirstSeenGroup, keepFirstSeenOrder, rememberGroups, rememberOrder } from '@/domain/stable-list';

// «Строка не прыгает, пока на неё смотрят» (owner 09.12.2026, the site's `lib/stable-list.ts`): a row keeps
// the place, or the group, it had when it first appeared on the screen, until the screen goes away or the
// question changes. The memory is component state (the site's `useState` + `useEffect`); here it is updated
// during render, so the first frame with fresh data already has the remembered layout (no flash of the
// server's order). `resetKey` is the site's remount key — the scope, the query and the filters joined with
// "|" — a new one starts a fresh memory.

type OrderMemory = { resetKey: string; order: readonly string[] };
type GroupMemory<G extends string> = { resetKey: string; groups: ReadonlyMap<string, G> };

/** `items` in the order of their first appearance; new ones follow in the server's order. */
export function useStableOrder<T>(items: readonly T[], keyOf: (item: T) => string, resetKey: string): T[] {
  const [memory, setMemory] = useState<OrderMemory>(() => ({ resetKey, order: rememberOrder([], items, keyOf) }));
  const base = memory.resetKey === resetKey ? memory.order : [];
  const order = rememberOrder(base, items, keyOf);
  // State derived from props, set during render: `rememberOrder` returns the same array when nothing is new,
  // so this settles after one pass.
  if (order !== memory.order) setMemory({ resetKey, order });
  return keepFirstSeenOrder(items, order, keyOf);
}

/** `items` grouped by the group each had when first seen; new ones go to their natural group. */
export function useStableGroups<T, G extends string>(
  items: readonly T[],
  keyOf: (item: T) => string,
  naturalGroup: (item: T) => G,
  resetKey: string,
): Map<G, T[]> {
  const [memory, setMemory] = useState<GroupMemory<G>>(() => ({
    resetKey,
    groups: rememberGroups(new Map<string, G>(), items, keyOf, naturalGroup),
  }));
  const base = memory.resetKey === resetKey ? memory.groups : new Map<string, G>();
  const groups = rememberGroups(base, items, keyOf, naturalGroup);
  if (groups !== memory.groups) setMemory({ resetKey, groups });
  return keepFirstSeenGroup(items, groups, keyOf, naturalGroup);
}
