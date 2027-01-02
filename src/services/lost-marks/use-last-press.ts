import { useSyncExternalStore } from 'react';

import type { LastPress } from '@/domain/last-press';

import { lastPressOf, type PressScope } from './last-presses';

/**
 * The queue of the marks of a page, and what is on its way in it: by number, the last press. The page draws those over what it has read and calls the numbers
 * «busy» — also the ones pressed before it was left and opened again. `same` — a function of the module, not of the render.
 */
export function useLastPress<P>(scope: PressScope, same: (left: P, right: P) => boolean): { queue: LastPress<P>; presses: ReadonlyMap<string, P> } {
  const queue = lastPressOf(scope, same);
  const presses = useSyncExternalStore(queue.subscribe, queue.presses, queue.presses);
  return { queue, presses };
}
