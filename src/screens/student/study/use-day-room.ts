import { useState } from 'react';

import { calendarRoom } from './schedule-model';

type Seen = { key: string; height: number; tallest: number };

/**
 * The month stands still while one presses day after day (Тимур: the grid jumped by 90 points under his finger) and › after › (the arrow went from
 * under it, and the next tap opened the window of a lesson: round 10). A month whose day is not open, or a day with one lesson after one with
 * three, makes the page shorter than it is scrolled, and the scroller pulls everything down: `room` is what the page has to keep at its end in
 * the place of the taller card (`calendarRoom`). It is there in the very commit that draws the other month or day, before that one is measured.
 *
 * `cardKey` — of the month, the first week it is drawn from (102 · 4.10) and the day in it; `inSight` — how much of the page a screen can show from the top of the card on; `under` — how high what
 * stands under the card is at the least.
 */
export function useDayRoom(cardKey: string, { off, inFront, under, inSight }: { off: boolean; inFront: boolean; under: number; inSight: number }) {
  const [seen, setSeen] = useState<Seen | null>(null);
  if (!inFront && seen !== null && seen.tallest !== seen.height) setSeen({ ...seen, tallest: seen.height });
  return {
    room: off || seen === null ? 0 : calendarRoom({ tallest: seen.tallest, height: seen.key === cardKey ? seen.height : 0, under, inSight }),
    /** The height of the whole card, of the month and the day under it. */
    onHeight: (key: string, height: number) =>
      setSeen((before) => (before?.key === key && before.height === height ? before : { key, height, tallest: Math.max(before?.tallest ?? 0, height) })),
    /** «Сегодня», «расписание» pressed again — or the page left (`inFront`): nothing is held for the months and days before. */
    forget: () => setSeen((before) => (before === null || before.tallest === before.height ? before : { ...before, tallest: before.height })),
  };
}
