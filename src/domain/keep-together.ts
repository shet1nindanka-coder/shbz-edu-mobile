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
 * A clock time stays with the word before it («Математика, вторник 18:00», «26 декабря в 20:00» with its preposition) and so
 * does the dot of «Открытое занятие · Производная»: alone on a line both read as a mistake.
 */
export function keepTimes(text: string): string {
  return text.replace(/ (?=(?:(?:в|at) )?\d{1,2}:\d{2}(?!\d)|· )/g, "\u00a0");
}

/**
 * «пт, 18 декабря, 18:30» of `formatLessonWhen` breaks, if it must, after the weekday alone: «18» and «18:30» left at the end
 * or at the start of a line read as two figures.
 */
export function keepWhen(when: string): string {
  return keepTimes(when).replace(/(\d) (?=\p{L})/gu, "$1\u00a0");
}

/** A dash never starts a line: it stays with the word before it. */
export function keepDashes(text: string): string {
  return text.replace(/ (?=[—–] )/g, "\u00a0");
}

/** What still fits a narrow column in one piece: a longer tail stays as it was. */
const TAIL_HELD_LENGTH = 18;

/**
 * The last word of a line that wraps does not go down alone: «приложить к ДЗ» / «за раз», «Проверок ДЗ» / «в день, всего» — the
 * last two words, and a preposition before them, are held together.
 */
export function keepEnd(text: string): string {
  const words = text.split(" ");
  let from = words.length - 2;
  const fits = (start: number) => words.slice(start).join(" ").length <= TAIL_HELD_LENGTH;
  if (from < 1 || !fits(from)) return text;
  while (from > 1 && /^[a-zа-яё]{1,2}$/.test(words[from - 1]!) && fits(from - 1)) from -= 1;
  return `${words.slice(0, from).join(" ")} ${words.slice(from).join("\u00a0")}`;
}

/** A name longer than this may not fit a narrow phone's row in one piece: it breaks at its space like any text. */
const NAME_HELD_LENGTH = 22;

/** «Ведут: Анна Петрова, Игорь Соколов»: the line breaks between the people — «Игорь» / «Соколов» reads as two of them. */
export function keepNames(text: string, names: readonly string[]): string {
  return names.reduce((line, name) => (name && name.length <= NAME_HELD_LENGTH ? line.replaceAll(name, keepTogether(name)) : line), text);
}
