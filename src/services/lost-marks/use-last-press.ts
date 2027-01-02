import { useMemo, useSyncExternalStore } from 'react';

import type { LastPress } from '@/domain/last-press';

import { lastPressOf, pressesOf, type PressScope } from './last-presses';
import { marksSession } from './lost-marks-store';

/**
 * The queue of the marks of a page, and what is on its way in it: by number, the last press. The page draws those over what it has read and calls the numbers
 * «busy» — also the ones pressed before it was left and opened again. Under them `saved`, over a read that is older than it. `same` — a function of the module,
 * not of the render.
 */
export function useLastPress<P>(
  scope: PressScope,
  same: (left: P, right: P) => boolean,
): { queue: LastPress<P>; presses: ReadonlyMap<string, P>; saved: ReadonlyMap<string, { value: P; at: number }> } {
  const queue = lastPressOf(scope, same);
  const presses = useSyncExternalStore(queue.subscribe, queue.presses, queue.presses);
  const saved = useSyncExternalStore(queue.subscribe, queue.saved, queue.saved);
  return { queue, presses, saved };
}

/** What is on its way in all of them, for a page with several lessons; its own press goes to `lastPressOf(scope, same)` of its lesson. */
export function useLastPresses<P>(scopes: readonly PressScope[], same: (left: P, right: P) => boolean): ReadonlyMap<string, P> {
  // The session first: the next one has queues of its own.
  const key = [marksSession(), ...scopes].join(' ');
  const all = useMemo(
    () =>
      pressesOf(
        key
          .split(' ')
          .slice(1)
          .map((scope) => lastPressOf(scope as PressScope, same)),
      ),
    [key, same],
  );
  return useSyncExternalStore(all.subscribe, all.presses, all.presses);
}
