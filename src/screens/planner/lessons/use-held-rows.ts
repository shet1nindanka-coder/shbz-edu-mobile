import { useCallback, useEffect, useRef, useState } from 'react';

import { heldRowOrder, ROW_HOLD_MS } from './board-logic';

export type HeldRows = {
  /** Ids of the rows in the order to draw. */
  order: readonly string[];
  /** Call it on a press on a row, and on a mark that changes who comes first: the order stands still for the next `ROW_HOLD_MS`. */
  hold: () => void;
};

/**
 * The class is sorted by «к кому подойти» at every tick, but a row does not move under a finger (owner 09.12.2026; the
 * site's `use-held-row.ts`): while the student's sheet is open (`held`) and for three seconds after a press the order on
 * the screen stays as it is.
 */
export function useHeldRows(next: readonly string[], held: boolean): HeldRows {
  const [shown, setShown] = useState<readonly string[]>(next);
  const [pressed, setPressed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const order = heldRowOrder(shown, next, held || pressed);
  const moved = order.length !== shown.length || order.some((id, index) => id !== shown[index]);
  if (moved) setShown(order);

  const hold = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPressed(false), ROW_HOLD_MS);
    setPressed(true);
  }, []);

  return { order, hold };
}
