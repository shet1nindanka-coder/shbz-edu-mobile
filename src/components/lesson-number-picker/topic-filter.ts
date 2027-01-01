// What is shown of the numbers of a topic: one level of them, or those that hold the typed digits (test people, round 9: «Квадратные
// уравнения» of a real bank has 104 numbers, and nothing led to the third level or to № 132). No React — unit-tested in
// tests/lesson-number-picker-logic.test.ts.
import { numberLevel } from '@/domain/number-level';
import { normalizeHomeworkNumber } from '@/domain/numbers';

type BankNumber = { id: string; number: string };
type BankTopic<N extends BankNumber> = { id: string; numbers: readonly N[] };

export type TopicFilter = {
  /** null — every level. */
  level: number | null;
  /** The typed digits; from `MIN_DIGITS` on they filter. */
  digits: string;
};

export const NO_TOPIC_FILTER: TopicFilter = { level: null, digits: '' };

/** One digit is in nearly every number. */
const MIN_DIGITS = 2;

/** The digits that filter now; null — too few of them. */
export function searchedDigits({ digits }: TopicFilter): string | null {
  return digits.length >= MIN_DIGITS ? digits : null;
}

/** What a keyboard, or a paste, gives the field: «№ 132 » → «132». */
export function typedDigits(text: string): string {
  return text.replace(/\D/g, '');
}

/** The levels of the topic in their order; none or one — there is nothing to choose between. Codes of another kind («118») have none. */
export function topicLevels(numbers: readonly Pick<BankNumber, 'number'>[]): number[] {
  const levels = [...new Set(numbers.map(({ number }) => numberLevel(number)).filter((level) => level !== null))].sort((left, right) => left - right);
  return levels.length > 1 ? levels : [];
}

/** How well a number answers the typed digits: 0 — it is that number, 1 — its tail (a tile shows «132» of 010132), 2 — it holds them; null — no. */
function matchOf(number: string, digits: string): number | null {
  if (number === digits || normalizeHomeworkNumber(number) === normalizeHomeworkNumber(digits)) return 0;
  return number.endsWith(digits) ? 1 : number.includes(digits) ? 2 : null;
}

export function filterTopicNumbers<N extends BankNumber>(numbers: readonly N[], filter: TopicFilter): readonly N[] {
  const digits = searchedDigits(filter);
  if (digits === null && filter.level === null) return numbers;
  return numbers.filter(({ number }) => (filter.level === null || numberLevel(number) === filter.level) && (digits === null || matchOf(number, digits) !== null));
}

/**
 * The topic the typed digits lead to: the one that is open while it holds them, else the first that does. One exception: «132» is the very name
 * of a number of another topic, and here it only stands in the middle of 013205 — then that number is what was meant. null — nowhere.
 */
export function topicOfDigits<N extends BankNumber>(topics: readonly BankTopic<N>[], openId: string | null, filter: TopicFilter): string | null {
  const digits = searchedDigits(filter);
  if (digits === null) return openId;
  const best = (topic: BankTopic<N>) =>
    topic.numbers.reduce<number | null>((known, { number }) => {
      const match = matchOf(number, digits);
      return match === null ? known : known === null ? match : Math.min(known, match);
    }, null);
  const open = topics.find((topic) => topic.id === openId);
  const here = open ? best(open) : null;
  if (here !== null && here < 2) return openId;
  const named = topics.find((topic) => best(topic) === 0);
  return named?.id ?? (here !== null ? openId : (topics.find((topic) => best(topic) !== null)?.id ?? null));
}

/**
 * The number of the set itself the typed digits are about (`taken` — those the list leaves out, because the set has them): «№ 204 нет» was said of one
 * that stood on the page under the sheet. The nearest match first; null — none of them.
 */
export function takenByDigits(taken: readonly string[], digits: string): string | null {
  const match = (wanted: number) => taken.find((number) => matchOf(number, digits) === wanted);
  return match(0) ?? match(1) ?? match(2) ?? null;
}

/** A level is pressed: typed digits stay as long as the level has a number that holds them. */
export function withLevel(numbers: readonly BankNumber[], filter: TopicFilter, level: number | null): TopicFilter {
  const next = { ...filter, level };
  return filterTopicNumbers(numbers, next).length > 0 ? next : { level, digits: '' };
}
