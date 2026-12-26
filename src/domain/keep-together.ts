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
 * «Открытое занятие · Логарифмические уравнения» in two lines of a card or a header: the line breaks where the dot was, and the
 * dot goes — at the end of a line it hangs in the air. `fits` — how many characters one line holds; a shorter text stays as it
 * is. Of several dots the last one up to which the text still fits; the first, when no part does. For the eye only: a label is
 * spoken with the text as it came. Not for «ДЗ 1 · Тема» — «ДЗ 1» alone on a line says nothing.
 */
export function breakAtDot(text: string, fits: number): string {
  if (text.length <= fits) return text;
  const dots = [...text.matchAll(/[ \u00a0]· /g)];
  const dot = dots.filter((entry) => entry.index <= fits).at(-1) ?? dots[0];
  return dot ? `${text.slice(0, dot.index)}\n${text.slice(dot.index + dot[0].length)}` : text;
}

/** What a line of a phone's row holds of a name, beside the chip or the figure at its right edge. */
const NAME_LINE = 28;

/**
 * The name of a lesson wherever it stands in its own lines — a row, a card, a header: «Открытое занятие» and under it
 * «Логарифмические уравнения», the same in every list. `lines` — how many the place has: where there are two, a topic that needs
 * both of them by itself stays in one text with the first part, or its last word would be cut.
 */
export function nameLines(name: string, { fits = NAME_LINE, lines = 3 }: { fits?: number; lines?: number } = {}): string {
  const broken = breakAtDot(name, fits);
  const whole = lines < 3 && broken.split("\n").some((line) => line.length > fits);
  return keepTimes(whole ? name : broken);
}

/** «ДЗ · Логарифмические уравнения», «ДЗ 2 · Логарифмы» inside a sentence: the short part takes the first word of the topic along, or its dot hangs. */
export function keepLead(text: string): string {
  return text.replace(/^(\S{1,8})(?:[ \u00a0](\d+))?[ \u00a0]· /, (_, word: string, n?: string) => `${word}${n ? `\u00a0${n}` : ""}\u00a0·\u00a0`);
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
