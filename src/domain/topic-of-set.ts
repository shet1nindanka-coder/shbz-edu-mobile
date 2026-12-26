// [MOBILE] The topic a set of numbers is about, by the bank: «Добавить номер» opens on it, not on the first topic of the bank. Pure.

type BankTopic = { topicId: string; numbers: readonly { id: string }[] };

/**
 * The topic most numbers of `ownIds` belong to; for an empty set — of `classIds`, the sets of the whole lesson, which is what the
 * lesson is about. Of two equal ones the first met. null — nobody has a number yet.
 */
export function topicOfSet(bank: readonly BankTopic[], ownIds: readonly string[], classIds: readonly string[] = []): string | null {
  const topicOf = new Map(bank.flatMap((topic) => topic.numbers.map((number) => [number.id, topic.topicId] as const)));
  const counts = new Map<string, number>();
  for (const id of ownIds.length > 0 ? ownIds : classIds) {
    const topicId = topicOf.get(id);
    if (topicId !== undefined) counts.set(topicId, (counts.get(topicId) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [topicId, count] of counts) if (best === null || count > (counts.get(best) ?? 0)) best = topicId;
  return best;
}
