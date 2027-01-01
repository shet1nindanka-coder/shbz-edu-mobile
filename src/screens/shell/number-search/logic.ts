// Pure rules of the number search (99 §7.1; the site's `components/header-number-search.tsx`): what a typed or pasted text
// leaves in the field, which digits of a row are strong, which rows and which note stand under the field, what «Найти» opens. No React, no
// React Native — unit-tested in tests/shell-number-search.test.ts.
//
// [MOBILE], round 7 of the test people: narrower than 99 R3 and the site. For 210 the first found one was 021001 — it matches without its
// leading zero —, it was shown with no word that there is no 210, and «Найти» opened it (Даша, Саша). So the panel says that the number is
// not there, «Найти» opens only the typed one, and the numbers that END with the digits are there as well: the tiles of a large topic show
// the last three («207» of 010207). The answer of the server and the domain port stay as they are; these rules stand on top of them.
import type { HomeworkNumberStatus, HomeworkSummaryDto, NumberSuggestion, NumberSuggestResponse, StudentNumberDetailResponse, StudentProgressTopicDto } from '@/api/types';
import { numberLevel } from '@/domain/number-level';
import { suggestNumbers, type NumberSuggestTopic } from '@/domain/number-suggest';
import { normalizeHomeworkNumber } from '@/domain/numbers';
import { format, type Dictionary } from '@/lib/i18n';

type SearchTexts = Dictionary['numberSearch'];

/**
 * `m.shell.numberSearch`: in place of the site's sentence «Номеров, которые начинаются на 210, нет. Похожие:». `moreEnding` — of a student or of
 * the staff.
 */
export type NotThereTexts = { notThere: string; notThereNear: string; ending: string; moreEnding: string };

/** After the last digit: typed fast, not every one of them is asked about. */
export const SUGGEST_DELAY_MS = 120;

/** `GET /number-suggest` takes at most 20 digits (`LIMITS.numberSearchMaxDigits`). */
const MAX_DIGITS = 20;

/** «№» / «No.» of a number pasted whole, in either language: not letters somebody typed. */
const NUMBER_SIGN = /№|no\.?(?=\s*\d)/giu;

/**
 * What the field keeps of a text: the digits. `letters` — a letter was among it: silently dropped, it looked like a broken
 * keyboard (testers, 24.12.2026), so the panel says «Только цифры». A dash, a dot, «№ 211» are cleaned without a word.
 */
export function readNumberInput(raw: string): { digits: string; letters: boolean } {
  return { digits: raw.replace(/\D+/g, '').slice(0, MAX_DIGITS), letters: /\p{L}/u.test(raw.replace(NUMBER_SIGN, '')) };
}

/** What to ask about when a number typed with a zero before it is not there: «0204» — 204 (Вера). Null — there is nothing else to ask. */
export function withoutLeadingZeros(typed: string): string | null {
  const digits = typed.replace(/^0+/, '');
  return digits === '' || digits === typed ? null : digits;
}

function commonStart(number: string, typed: string): number {
  let length = 0;
  while (length < typed.length && number[length] === typed[length]) length += 1;
  return length;
}

const leadingZeros = (number: string) => number.length - normalizeHomeworkNumber(number).length;

/**
 * The digits of a number that are typed already: they are strong, the rest is what is left to type. «21» finds «021001» too,
 * without its leading zero — [MOBILE] there it is the «21» in the middle that is strong (the site draws the whole number so) —, and «207»
 * finds «010207» by its end: that the end is strong is all that says why it is in the list.
 */
export function matchedDigits(number: string, typed: string): { from: number; to: number } {
  if (number.startsWith(typed)) return { from: 0, to: typed.length };
  const zeros = leadingZeros(number);
  const digits = withoutLeadingZeros(typed) ?? typed;
  if (number.startsWith(digits, zeros)) return { from: zeros, to: zeros + digits.length };
  if (number.endsWith(typed)) return { from: number.length - typed.length, to: number.length };
  const from = commonStart(number, typed) > 0 ? 0 : zeros;
  return { from, to: from + commonStart(number.slice(from), typed) };
}

/** An answer and the digits it was given to. */
export type SuggestAnswer = NumberSuggestResponse & { query: string };

/** The same number, written with its leading zeros or without them. */
function isSame(number: string, typed: string): boolean {
  return normalizeHomeworkNumber(number) === normalizeHomeworkNumber(typed);
}

/**
 * A neighbour differs from the typed number in its last two digits alone. The server cuts the digits down to two until something begins with
 * them: to eighteen typed ones it offered 120 and 121.
 */
function isNeighbour(number: string, typed: string): boolean {
  const start = typed.slice(0, -2);
  return start !== '' && (number.startsWith(start) || normalizeHomeworkNumber(number).startsWith(start));
}

/** One digit ends every tenth number. */
const ENDING_FROM_DIGITS = 2;
/** Under the numbers that begin with the digits. */
const ENDING_BESIDE = 4;
/** Alone: the panel scrolls. */
const ENDING_ALONE = 30;

/** The numbers that end with the typed digits, `limit` at most, in the order of the bank; not those that are in the list already. */
export function endingNumbers(bank: readonly NumberSuggestTopic[], typed: string, shown: readonly NumberSuggestion[], limit: number = ENDING_BESIDE): NumberSuggestion[] {
  const found: NumberSuggestion[] = [];
  if (typed.length < ENDING_FROM_DIGITS) return found;
  const seen = new Set(shown.map((item) => normalizeHomeworkNumber(item.number)));
  for (const topic of bank) {
    for (const { number } of topic.homeworkNumbers) {
      if (found.length === limit) return found;
      const key = normalizeHomeworkNumber(number);
      if (number.length <= typed.length || !number.endsWith(typed) || seen.has(key)) continue;
      seen.add(key);
      found.push({ number, topicId: topic.id, topicTitle: topic.title, level: numberLevel(number) });
    }
  }
  return found;
}

export type SuggestView = {
  /** «№ 210 нет. Похожие:», «Номера, которые кончаются на 2009:» — over the rows, or alone. */
  note: string | null;
  /** The found ones, then those that end with the digits. */
  rows: NumberSuggestion[];
  /** None of the rows is the typed number, goes on from it or ends with it: «Похожие номера» for a screen reader. */
  near: boolean;
  /** «Есть и другие»: six rows would read as «это все». */
  more: string | null;
};

/**
 * The rows of an answer: what begins with the digits, then what ends with them. Nothing begins with them — what ends with them alone: for 2009
 * of 022009 the neighbours 204 and 207 stood first, and only four of fifteen were shown (Игорь, round 9). Not that either — the neighbours.
 * `more` — more of them end so than are shown.
 */
function rowsOf({ items, near, query }: SuggestAnswer, bank: readonly NumberSuggestTopic[]): { rows: NumberSuggestion[]; byEnd: boolean; more: boolean } {
  const limit = items.length > 0 ? ENDING_BESIDE : ENDING_ALONE;
  const found = endingNumbers(bank, query, items, limit + 1);
  const byEnd = items.length === 0 && found.length > 0;
  const first = items.length > 0 || byEnd ? items : near.filter((item) => isNeighbour(item.number, query));
  return { rows: [...first, ...found.slice(0, limit)], byEnd, more: found.length > limit };
}

/**
 * What an answer shows. The note says that the typed number is not there: when nothing begins with the digits, when all that does has a
 * leading zero before them and none is the number itself, and once «Найти» has met several others (`missed`). While one is still typing
 * «21» of 211 it stays silent. Of numbers that only end with the digits it says that. It names the digits the answer is for: it does not
 * promise more while the next one is on its way.
 */
export function suggestView(answer: SuggestAnswer, bank: readonly NumberSuggestTopic[], missed: boolean, t: SearchTexts, texts: NotThereTexts): SuggestView {
  const { items, query } = answer;
  const { rows, byEnd, more } = rowsOf(answer, bank);
  const isThere = items.some((item) => isSame(item.number, query));
  const goesOn = items.some((item) => item.number.startsWith(query));
  const silent = isThere || (goesOn && !missed);
  return {
    note: silent ? null : format(byEnd ? texts.ending : rows.length > 0 ? texts.notThereNear : texts.notThere, { query }),
    rows,
    near: !isThere && !goesOn && !byEnd,
    // To go on typing leads to those that begin with the digits; to the others — what stands before them.
    more: items.length > 0 && answer.more ? t.more : more ? texts.moreEnding : null,
  };
}

/** What «Найти» opens: the typed number, as it is written or without its zeros, or the only one in the list. Null — it opens nothing. */
export function numberToOpen(answer: SuggestAnswer, bank: readonly NumberSuggestTopic[]): NumberSuggestion | null {
  const { items, query } = answer;
  const typed = items.find((item) => item.number === query) ?? items.find((item) => isSame(item.number, query));
  if (typed) return typed;
  const only = items.length === 1 && !answer.more ? items[0] : undefined;
  return only && rowsOf(answer, bank).rows.length === 1 ? only : null;
}

/**
 * What a student finds without a connection: the numbers whose pages he has opened are in the phone, and the search knew nothing of
 * them (Тимур). By the rule of the search itself; in the order of the numbers, for the cache has none.
 */
export function openedNumbers(details: readonly StudentNumberDetailResponse[], typed: string): SuggestAnswer {
  const topics = openedBank(details);
  return { query: typed, items: suggestNumbers(topics, typed), near: [], more: false };
}

export function openedBank(details: readonly StudentNumberDetailResponse[]): NumberSuggestTopic[] {
  return [...details]
    .sort((left, right) => left.number.number.localeCompare(right.number.number))
    .map(({ topic, number }) => ({ id: topic.id, title: topic.title, homeworkNumbers: [{ number: number.number }] }));
}

/** What a student's phone knows of the numbers without asking: the topics of «Мой прогресс» and the homeworks, each with when it was read. */
export type KnownNumbers = {
  progress: { topics: readonly StudentProgressTopicDto[]; at: number } | null;
  homeworks: { assignments: readonly Pick<HomeworkSummaryDto, 'topicId' | 'mainTopicTitle' | 'topicTitle' | 'numbers'>[]; at: number } | null;
};

/**
 * The bank of a student, for the numbers that end with the digits: the topics he has a mark in, whole, then the numbers of his homeworks.
 * Of a homework of several topics the list does not say which number is of which, and a row never names a wrong one: its numbers are taken
 * only when `titleOf` — the pages of the homeworks in the phone — knows.
 */
export function studentBank(known: KnownNumbers, titleOf: ReadonlyMap<string, { id: string; title: string }>): NumberSuggestTopic[] {
  const topics = (known.progress?.topics ?? []).map(({ id, title, numbers }) => ({ id, title, homeworkNumbers: numbers }));
  const ofHomeworks = (known.homeworks?.assignments ?? []).flatMap(({ topicId, mainTopicTitle, topicTitle, numbers }) =>
    numbers.flatMap(({ homeworkNumberId, number }): NumberSuggestTopic[] => {
      const topic = topicTitle === mainTopicTitle ? { id: topicId, title: topicTitle } : titleOf.get(homeworkNumberId);
      return topic ? [{ ...topic, homeworkNumbers: [{ number }] }] : [];
    }),
  );
  return [...topics, ...ofHomeworks];
}

/** The marks of those numbers, by the number without its zeros; of two answers of the server the later one speaks. */
export function studentMarks({ progress, homeworks }: KnownNumbers): ReadonlyMap<string, HomeworkNumberStatus> {
  type Marked = { number: string; status: HomeworkNumberStatus | null };
  const read: { at: number; numbers: readonly Marked[] }[] = [
    { at: progress?.at ?? 0, numbers: (progress?.topics ?? []).flatMap(({ numbers }) => numbers) },
    { at: homeworks?.at ?? 0, numbers: (homeworks?.assignments ?? []).flatMap(({ numbers }) => numbers) },
  ];
  const marks = new Map<string, HomeworkNumberStatus>();
  for (const { number, status } of read.sort((left, right) => left.at - right.at).flatMap(({ numbers }) => numbers)) {
    if (status === null) marks.delete(normalizeHomeworkNumber(number));
    else marks.set(normalizeHomeworkNumber(number), status);
  }
  return marks;
}

/** «Показательные уравнения · уровень 1»: whose level it is stands beside it — at the right edge it was taken for one's own (Полина). */
export function levelText(item: NumberSuggestion, t: SearchTexts): string | null {
  return item.level === null ? null : format(t.level, { n: item.level });
}

/** «№ 021001, Показательные уравнения, уровень 1, не решено». `mark` — the word of a student's own mark. */
export function suggestionLabel(item: NumberSuggestion, t: SearchTexts, numberSign: string, mark: string | null = null): string {
  return [format(numberSign, { n: item.number }), item.topicTitle, levelText(item, t), mark].filter((part): part is string => part !== null).join(', ');
}
