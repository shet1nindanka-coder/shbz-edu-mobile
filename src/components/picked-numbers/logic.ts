// What is picked of a bank, by name. No React — unit-tested in tests/lesson-number-picker-logic.test.ts.

export type PickedNumber = { id: string; number: string };

/** The picked numbers in the order of picking, whatever topic they are of; an id the bank has lost meanwhile is left out. */
export function pickedNumbersOf(topics: readonly { numbers: readonly PickedNumber[] }[], pickedIds: readonly string[]): PickedNumber[] {
  const wanted = new Set(pickedIds);
  const known = new Map(topics.flatMap(({ numbers }) => numbers.filter(({ id }) => wanted.has(id)).map(({ id, number }) => [id, { id, number }] as const)));
  return pickedIds.flatMap((id) => known.get(id) ?? []);
}
