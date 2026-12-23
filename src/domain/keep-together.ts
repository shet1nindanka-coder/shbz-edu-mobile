// Where a caption may break. [MOBILE]: the site has the width of a page, a phone row breaks almost every line.
// No React, no RN imports — unit-tested in tests/domain-keep-together.test.ts.

/**
 * Words that make sense only together («через 22 ч 30 мин», «Занято 3 из 8», «Вы ведёте») go to the next line as one: a
 * figure left alone at the end of a caption reads as a mistake. Only for short facts — a long one could not be broken at all.
 */
export function keepTogether(fact: string): string {
  return fact.replace(/ /g, "\u00a0");
}

/**
 * A clock time stays with the word before it («Математика, вторник 18:00») and so does the dot of «Открытое занятие ·
 * Производная»: alone on a line both read as a mistake.
 */
export function keepTimes(text: string): string {
  return text.replace(/ (?=\d{1,2}:\d{2}(?!\d)|· )/g, "\u00a0");
}

/** A dash never starts a line: it stays with the word before it. */
export function keepDashes(text: string): string {
  return text.replace(/ (?=[—–] )/g, "\u00a0");
}

/** A name longer than this may not fit a narrow phone's row in one piece: it breaks at its space like any text. */
const NAME_HELD_LENGTH = 22;

/** «Ведут: Анна Петрова, Игорь Соколов»: the line breaks between the people — «Игорь» / «Соколов» reads as two of them. */
export function keepNames(text: string, names: readonly string[]): string {
  return names.reduce((line, name) => (name && name.length <= NAME_HELD_LENGTH ? line.replaceAll(name, keepTogether(name)) : line), text);
}
