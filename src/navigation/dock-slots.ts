/**
 * Places of the dock's items. They are not equal: a wide label («расписание») gets more room than «дз», so that it
 * stands inside the rim of the lens and not across it. The lens is as wide as the item under it and changes its width
 * on the way from one to the next. Pure; the functions also run on the UI thread, under the finger.
 */
export type DockSlot = { x: number; width: number };

/** All items are measured (they report themselves one by one). */
export function slotsReady(slots: readonly (DockSlot | undefined)[], count: number): slots is readonly DockSlot[] {
  return count > 0 && slots.length >= count && slots.slice(0, count).every((slot) => slot !== undefined && slot.width > 0);
}

/** The item under the finger; past the ends — the first and the last one. */
export function slotUnder(slots: readonly DockSlot[], x: number): number {
  'worklet';
  for (let index = 0; index < slots.length - 1; index++) {
    if (x < slots[index + 1]!.x) return index;
  }
  return Math.max(0, slots.length - 1);
}

/** The lens carried by a finger at `x`: its middle follows the finger between the middles of the outer items. */
export function lensAt(slots: readonly DockSlot[], x: number): DockSlot {
  'worklet';
  const first = slots[0];
  const last = slots[slots.length - 1];
  if (!first || !last) return { x: 0, width: 0 };
  if (x <= first.x + first.width / 2) return first;
  if (x >= last.x + last.width / 2) return last;
  let index = 0;
  while (index < slots.length - 2 && x > slots[index + 1]!.x + slots[index + 1]!.width / 2) index++;
  const left = slots[index]!;
  const right = slots[index + 1]!;
  const from = left.x + left.width / 2;
  const to = right.x + right.width / 2;
  const width = left.width + (right.width - left.width) * ((x - from) / Math.max(1, to - from));
  return { x: x - width / 2, width };
}
