// Text normalisers and account limits. Ported 1:1 from the site (lib/utils.ts).

const singleLineControlChars = /[\u0000-\u001F\u007F]+/g;
const multilineControlChars = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g;
const repeatedWhitespace = /\s+/g;
export const MAX_USER_NAME_LENGTH = 120;
export const MAX_LOGIN_LENGTH = 254;

export function normalizeSingleLineText(value: string) {
  return value.replace(singleLineControlChars, " ").replace(repeatedWhitespace, " ").trim();
}

// Знаки без изображения: пробел нулевой ширины, смена направления текста, пустая буква хангыль, пустой Брайль.
const invisibleChars = /[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu;

/**
 * Имя человека. Невидимые знаки вырезаются, а начертания приводятся к обычным (NFKC): иначе «Ирина Лебедь» с
 * невидимым знаком на конце — это другое имя, хотя выглядит так же. Дефис, апостроф и «ё» остаются.
 */
export function normalizePersonName(value: string) {
  return normalizeSingleLineText(value.normalize("NFKC").replace(invisibleChars, ""));
}

// Латинские буквы, которые на экране не отличить от русских.
const LATIN_LOOKALIKES = "ABCEHKMOPTXYaceopxyk";
const CYRILLIC_LOOKALIKES = "АВСЕНКМОРТХУасеорхук";
const lookalikes = new Map(Array.from(LATIN_LOOKALIKES).map((char, index) => [char, CYRILLIC_LOOKALIKES[index]]));

/**
 * Ключ, одинаковый у имён, которые человек примет за одно: регистр, «ё/е», пробелы и знаки, порядок слов,
 * латинские буквы вместо русских. Только для сравнения, не для показа.
 */
export function personNameKey(value: string) {
  const name = normalizePersonName(value);
  const words = Array.from(name, (char) => lookalikes.get(char) ?? char)
    .join("")
    .toLowerCase()
    .replace(/ё/g, "е")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

  return words.length ? words.sort().join(" ") : name;
}

export function normalizeMultilineText(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(multilineControlChars, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

export function normalizeLoginInput(value: string) {
  return normalizeSingleLineText(value).toLowerCase();
}

/** [MOBILE] A caption that starts a line or a title starts with a capital («пт, 18 декабря» → «Пт, 18 декабря»). */
export function capitalized(line: string): string {
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** [MOBILE] The other way: a text that becomes a fact in the middle of a line («Выдано · срок: 18 дек., 20:00»). */
export function uncapitalized(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/*
 * Поиск по спискам аккаунтов (вкладка «Аккаунты» разработчика): запрос
 * разбивается на слова, каждое слово должно встретиться хотя бы в одном из
 * полей (имя, логин) без учёта регистра. Пустой запрос совпадает со всеми.
 */
export function matchesAccountSearch(query: string, ...fields: (string | null | undefined)[]) {
  const words = normalizeSingleLineText(query).toLowerCase().split(" ").filter(Boolean);

  if (words.length === 0) {
    return true;
  }

  const haystack = fields
    .filter((field): field is string => Boolean(field))
    .join(" ")
    .toLowerCase();

  return words.every((word) => haystack.includes(word));
}
