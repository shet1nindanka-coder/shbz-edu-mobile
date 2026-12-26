import { useState } from 'react';

type Seen = { key: string | null; height: number; tallest: number };

/**
 * The month stands still while one presses day after day (Тимур: the grid jumped by 90 points under his finger). A day with one lesson after
 * one with three makes the page shorter than it is scrolled, and the scroller pulls everything down: `room` is what the page has to keep
 * at its end in the place of the taller day — the highest one seen, less the shown one. It is there in the very commit that draws the
 * other day, before that one is measured. `under` — how high what stands under the month is at the least: that much is there anyway.
 */
export function useDayRoom(dayKey: string | null, { off, inFront, under }: { off: boolean; inFront: boolean; under: number }) {
  const [seen, setSeen] = useState<Seen>({ key: null, height: 0, tallest: 0 });
  if (!inFront && seen.tallest !== seen.height) setSeen({ ...seen, tallest: seen.height });
  const shown = seen.key === dayKey ? seen.height : 0;
  return {
    room: off || dayKey === null ? 0 : Math.max(0, seen.tallest - shown - under),
    /** The height of the panel of `key`; the panel is another view for another day, so every day tells its own. */
    onHeight: (key: string, height: number) =>
      setSeen((before) => (before.key === key && before.height === height ? before : { key, height, tallest: Math.max(before.tallest, height) })),
    /** Another month, «расписание» pressed again — or the page left (`inFront`): nothing is held for the days before. */
    forget: () => setSeen((before) => (before.tallest === before.height ? before : { ...before, tallest: before.height })),
  };
}
