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
  if (whole) return keepTimes(name);
  // «Индивидуальное · Ручная сборка · Текстовые задачи»: what is left has a dot of its own, and it would hang at the end of its line.
  const [first = "", rest] = broken.split("\n");
  return keepTimes(rest === undefined || lines < 3 ? broken : `${first}\n${breakAtDot(rest, fits)}`);
}

/** A dot between two facts of one line; the space before it may be a no-break one. */
const DOT = /[ \u00a0]· /;

/** «Ведёт Анна Петрова · Записано: 2» → its facts, for a line that wraps between them (`FactLine`). */
export function factsOf(line: string): string[] {
  return line.split(DOT).filter((fact) => fact !== "");
}

/** The width of a letter of a title against its size: Onest at 700 – 800 takes 0.52 – 0.58, a space and a dot about half of it. */
const LETTER = 0.6;
const THIN_LETTER = 0.3;
/** Of a run that cannot break the guess has to be surer: “Homework 3 · Квадратные” is wider than its letters are on average, and was torn. */
const SURE = 0.95;

/** How wide `text` is in one line, on the careful side: a little more than it takes. `fontSize` — as it is drawn. */
export function lineWidth(text: string, fontSize: number): number {
  let letters = 0;
  for (const letter of text) letters += /[\s·.,:;!|()«»'"-]/.test(letter) ? THIN_LETTER : LETTER;
  return letters * fontSize;
}

/** The width of the longest piece of `text` that has no place to break: a word, or a part of a double surname with its hyphen. In less room it is torn. */
export function longestWordWidth(text: string, fontSize: number): number {
  return Math.max(0, ...text.split(/\s+|(?<=-)/).map((piece) => lineWidth(piece, fontSize)));
}

/** Whether `text` stands in one line of `width`: what «fits» here is never torn on a phone. */
function fitsLine(text: string, width: number, fontSize: number): boolean {
  return lineWidth(text, fontSize) <= width;
}

/** A first part shorter than this is no line of its own: «ДЗ 1», «№ 204»; nor is the longer “Homework 12”. */
const LEAD_LENGTH = 10;
const isLead = (part: string): boolean => part.length < LEAD_LENGTH || /^Homework[ \u00a0]\d+$/.test(part);

/**
 * A title in a place `width` wide, in lines that say something: «Открытое занятие» / «Производная», and no dot is left at the end
 * of a line. What fits one line stays there with its dot; a part of ten letters and more gives its line up at the dot, which then
 * goes; a short lead («ДЗ 1 · Логарифмы», «№ 204 · Софья Орлова») takes the first word of the next part along. For the eye only: the
 * title is spoken as it came. A text the caller has broken himself stays as it is.
 */
export function titleLines(text: string, width: number, fontSize: number): string {
  if (text.includes("\n")) return text;
  if (fitsLine(text, width, fontSize)) return keepTimes(text);
  // Inside «…» the dot belongs to the name a sentence quotes: the quote is not cut in two.
  const dots = [...text.matchAll(new RegExp(DOT, "g"))].filter((dot) => {
    const before = text.slice(0, dot.index);
    return before.lastIndexOf("«") <= before.lastIndexOf("»");
  });
  const first = dots[0];
  if (!first) return keepTimes(text);
  const own = dots.filter((dot) => !isLead(text.slice(0, dot.index)));
  const at = own.filter((dot) => fitsLine(text.slice(0, dot.index), width, fontSize)).at(-1) ?? own[0];
  if (at) return [text.slice(0, at.index), text.slice(at.index + at[0].length)].map((part) => titleLines(part, width, fontSize)).join("\n");
  const rest = text.slice(first.index + first[0].length);
  const word = /^\S+/.exec(rest)?.[0] ?? "";
  const lead = keepTogether(text.slice(0, first.index));
  // A run without a space that is longer than the line is torn inside its word: then the lead does stand alone, without the dot.
  return fitsLine(`${lead} · ${word}`, width * SURE, fontSize)
    ? `${lead}\u00a0·\u00a0${keepTimes(rest)}`
    : `${lead}\n${keepTimes(rest)}`;
}

/**
 * A title in a row of a list, whose width nobody has measured: its parts for a `FactLine`, which breaks between them and lets the dot go
 * — «Парабола: вершина и нули» / «Квадратные функции». A short lead is one with the part after it («ДЗ 1 · Логарифмы»). One part: the
 * title has nowhere to break, was broken by the caller, or its dot belongs to a name inside «…».
 */
export function titleFacts(title: string): string[] {
  if (/[\n«]/.test(title)) return [title];
  const [lead = "", next, ...rest] = factsOf(title);
  if (next === undefined) return [title];
  return isLead(lead) ? [`${keepTogether(lead)}\u00a0·\u00a0${next}`, ...rest] : [lead, next, ...rest];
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

/**
 * «Доска занятия «Открытое занятие» / «Производная» сохранена»: a name of two parts inside a sentence breaks at its dot too, and its
 * first part stays whole — «Открытое» / «занятие · Производная» read as torn. For a place of a phone's width: where the sentence fits
 * one line, it must not be called.
 */
export function breakQuotes(sentence: string): string {
  return sentence.replace(/([«“])([^«»“”]*?)[ \u00a0]· ([^«»“”]*)([»”])/g, (_, open: string, kind: string, rest: string, close: string) => `${open}${keepTogether(kind)}\n${rest}${close}`);
}

/** Two words around a dot that are longer than this may not fit a small phone's line: held, they would be torn inside a word. */
const PAIR_HELD_LENGTH = 32;

/**
 * «Доска занятия «Открытое занятие · Производная» сохранена»: the dot of a name inside a sentence goes to the next line between its
 * two words, and never ends one. A name in lines of its own breaks at the dot instead (`nameLines`, `titleLines`).
 */
export function keepDots(sentence: string): string {
  return sentence.replace(/(\S+)[ \u00a0]· (?=(\S+))/g, (pair: string, before: string, after: string) =>
    before.length + after.length + 3 <= PAIR_HELD_LENGTH ? `${before}\u00a0·\u00a0` : pair,
  );
}
