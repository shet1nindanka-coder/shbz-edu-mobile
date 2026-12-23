import { useState } from 'react';

import { keepFirstSeenGroup, rememberGroups } from '@/domain/stable-list';

// «Строка не прыгает, пока на неё смотрят» (owner 09.12.2026, the site's `lib/stable-list.ts`): a homework keeps
// the group and the place it had when it first appeared on the screen, until the screen goes away or the
// question changes. The memory is component state (the site's `useState` + `useEffect`); here it is updated
// during render, so the first frame with fresh data already has the remembered layout (no flash of the
// server's order). `resetKey` is the site's remount key — the scope, the query and the filters joined with
// "|" — a new one starts a fresh memory. Flat lists: `useSeenRows`.

type GroupMemory<G extends string> = { resetKey: string; groups: ReadonlyMap<string, G> };

/** `items` grouped by the group each had when first seen, at the place it had there; new ones go to their natural group. */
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
