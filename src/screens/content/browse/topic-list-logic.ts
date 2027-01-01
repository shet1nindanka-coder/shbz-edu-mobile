// Pure rules of the list of topics and of the tiles of one (test people, round 9). No React — unit-tested in tests/content-browse.test.ts.
import { commonPrefixLength } from '@/domain/number-focus';

/** The search stands over the list once it does not fit a glance, as in the pupil's «Теория». */
export const TOPIC_SEARCH_FROM = 6;

/** The topics whose title holds what is typed. */
export function topicsFound<T extends { title: string }>(topics: readonly T[], typed: string): readonly T[] {
  const plain = (text: string) => text.toLocaleLowerCase().replace(/ё/g, 'е');
  const needle = plain(typed.trim());
  return needle === '' ? topics : topics.filter((topic) => plain(topic.title).includes(needle));
}

/** Digits a number of a big bank begins with: its topic and its level. */
const PREFIX = 3;
const WHOLE = 6;

export type NumberGroup<N> = { prefix: string; numbers: readonly N[] };

/**
 * «Номера начинаются с 061», «… с 062»: the numbers of six digits of one topic by their first three. Six whole digits on every tile stood in one
 * heap, and the last three are what one is told from another by. null — one group, or codes of another kind: the tiles are as they were.
 */
export function numberGroups<N extends { number: string }>(numbers: readonly N[]): readonly NumberGroup<N>[] | null {
  if (commonPrefixLength(numbers) > 0 || !numbers.every(({ number }) => number.length === WHOLE)) return null;
  const groups = new Map<string, N[]>();
  for (const entry of numbers) {
    const prefix = entry.number.slice(0, PREFIX);
    groups.set(prefix, [...(groups.get(prefix) ?? []), entry]);
  }
  return groups.size > 1 ? [...groups].map(([prefix, of]) => ({ prefix, numbers: of })) : null;
}
