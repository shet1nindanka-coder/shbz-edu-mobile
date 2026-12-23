// Lines of several facts («верно 3, с ошибками 1 · не решено 2») on a narrow screen. No React — unit-tested in
// tests/teacher-card.test.ts.

const NBSP = '\u00a0';
/** A longer fact is a phrase, not a figure: it may wrap inside, or it would not fit the line of a small phone. */
const FACT_MAX = 28;

/** The spaces inside a short fact do not break, and a long one keeps its last two words: no figure is left alone on a line. */
export function keepFact(fact: string): string {
  return fact.length <= FACT_MAX ? fact.replace(/ /g, NBSP) : keepTail(fact, 2);
}

/**
 * The last words of a sentence stay together: a narrow dialog does not end in a line of one word. Several words that are held
 * together already («уравнения»: / решено 0 из 3») are a tail of their own, or a whole line would hang on the word before.
 */
export function keepTail(text: string, words = 3): string {
  const parts = text.split(' ');
  if (parts.at(-1)?.includes(NBSP)) return text;
  const from = Math.max(0, parts.length - words);
  return [...parts.slice(0, from), parts.slice(from).join(NBSP)].join(' ');
}

/** Facts joined by «·», which stays at the end of the line it closes. */
export function joinFacts(facts: readonly string[]): string {
  return facts.map(keepFact).join(`${NBSP}· `);
}

/** The same for a line that is already put together by a text of the dictionary (commas and dots between the facts). */
export function unbrokenFacts(line: string): string {
  return line
    .split(' · ')
    .map((part) => part.split(', ').map(keepFact).join(', '))
    .join(`${NBSP}· `);
}
