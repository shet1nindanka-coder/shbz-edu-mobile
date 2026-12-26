// [MOBILE] The topic a set of numbers is about — by the bank, or by the words of the teacher who asks for it: «Добавить номер» opens
// on it, not on the first topic of the bank. Pure.
import { topicsNamedInInstruction } from "@/domain/homework-topics";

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

const STEM_LENGTH = 5;
/** Words of a request that name neither a statement nor a topic: «убери задачу, которая …», “remove the problem with …”. */
const FILLER_STEMS = new Set(["задач", "задан", "номер", "приме", "котор", "после", "перво", "самую", "самые", "лишни", "probl", "numbe", "about", "which", "exerc", "tasks", "every"]);

/** Stems of the words of five letters and more, «ё» as «е». */
export function stemsOf(text: string): string[] {
  const words = text.toLowerCase().replace(/ё/g, "е").match(/\p{L}+/gu) ?? [];
  return words.filter((word) => word.length >= STEM_LENGTH).map((word) => word.slice(0, STEM_LENGTH));
}

/** The stems of a request that say something about its problems. */
export const tellingStemsOf = (text: string): string[] => stemsOf(text).filter((stem) => !FILLER_STEMS.has(stem));

/**
 * The topics a teacher means in his own words, where the site asks a cheap model (`resolveNamedTopicsWithModel`): the ones
 * named by their titles, else the ones a word of which only their title has — «по логарифмам» is «Логарифмические уравнения»,
 * «уравнения» alone is nobody's, and «4 задачи» is a count, not «Текстовые задачи».
 */
export function topicsMeantIn<T extends { id: string; title: string }>(text: string, topics: readonly T[]): T[] {
  const named = topicsNamedInInstruction(text, topics);
  if (named.length > 0) return named;
  const stems = new Set(tellingStemsOf(text));
  const titles = topics.map((topic) => ({ topic, stems: new Set(stemsOf(topic.title)) }));
  return titles.filter((entry) => [...entry.stems].some((stem) => stems.has(stem) && titles.every((other) => other === entry || !other.stems.has(stem)))).map((entry) => entry.topic);
}
