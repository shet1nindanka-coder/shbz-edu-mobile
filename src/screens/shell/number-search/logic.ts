// Pure rules of the number search (99 §7.1; the site's `components/header-number-search.tsx`): what a typed or pasted text
// leaves in the field, which digits of a row are strong, what stands under the field. No React, no React Native — unit-tested in
// tests/shell-number-search.test.ts.
import type { NumberSuggestion, NumberSuggestResponse, StudentNumberDetailResponse } from '@/api/types';
import { suggestNumbers } from '@/domain/number-suggest';
import { format, type Dictionary } from '@/lib/i18n';

type SearchTexts = Dictionary['numberSearch'];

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

function commonStart(number: string, typed: string): number {
  let length = 0;
  while (length < typed.length && number[length] === typed[length]) length += 1;
  return length;
}

/**
 * The digits of a number that are typed already: they are strong, the rest is what is left to type. «21» finds «021001» too,
 * without its leading zero — [MOBILE] there it is the «21» in the middle that is strong (the site draws the whole number so).
 */
export function matchedDigits(number: string, typed: string): { from: number; to: number } {
  const zeros = commonStart(number, typed) > 0 ? 0 : number.length - number.replace(/^0+/, '').length;
  return { from: zeros, to: zeros + commonStart(number.slice(zeros), typed) };
}

/** An answer and the digits it was given to. */
export type SuggestAnswer = NumberSuggestResponse & { query: string };

export type SuggestView = {
  /** «Номеров, которые начинаются на 021004, нет. Похожие:» — over the rows, or alone. */
  note: string | null;
  rows: NumberSuggestion[];
  /** The rows are only close to what was typed: a tap opens one, «Найти» does not. */
  near: boolean;
  /** «Есть и другие»: six rows would read as «это все». */
  more: string | null;
};

/** What an answer shows. The note names the digits the answer is for: it does not promise more while the next one is on its way. */
export function suggestView(answer: SuggestAnswer, t: SearchTexts): SuggestView {
  if (answer.items.length > 0) return { note: null, rows: answer.items, near: false, more: answer.more ? t.more : null };
  const near = answer.near.length > 0;
  return { note: format(near ? t.noResultsNear : t.noResults, { query: answer.query }), rows: answer.near, near, more: null };
}

/**
 * What a student finds without a connection: the numbers whose pages he has opened are in the phone, and the search knew nothing of
 * them (Тимур). By the rule of the search itself; in the order of the numbers, for the cache has none.
 */
export function openedNumbers(details: readonly StudentNumberDetailResponse[], typed: string): NumberSuggestion[] {
  const topics = [...details]
    .sort((left, right) => left.number.number.localeCompare(right.number.number))
    .map(({ topic, number }) => ({ id: topic.id, title: topic.title, homeworkNumbers: [{ number: number.number }] }));
  return suggestNumbers(topics, typed);
}

/** «№ 021001, Показательные уравнения, уровень 1». */
export function suggestionLabel(item: NumberSuggestion, t: SearchTexts, numberSign: string): string {
  return [format(numberSign, { n: item.number }), item.topicTitle, item.level === null ? null : format(t.level, { n: item.level })]
    .filter((part): part is string => part !== null)
    .join(', ');
}
