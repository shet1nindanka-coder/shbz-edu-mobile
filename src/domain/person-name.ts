// Ported 1:1 from the site (lib/person-name.ts) — only the imports differ.
/*
 * Род человека по имени — для подписей вида «Выдала Анна Петрова» / «Выдал Олег Смирнов»
 * (решение владельца 09.12.2026: на карточке ДЗ видно, кто его выдал). Пола в аккаунте нет,
 * поэтому род угадывается по русскому имени и фамилии; не уверены — null, и подпись строится
 * без рода («Выдано: …»). Ошибиться родом хуже, чем промолчать: спорные случаи — null.
 */

export type NameGender = "female" | "male";

// Фамилии с родом в окончании: Петрова / Петров, Ильина / Ильин, Высоцкая / Высоцкий, Толстая / Толстой.
const FEMALE_SURNAME = /(?:ова|ева|ина|ына|ская|цкая|ая)$/u;
const MALE_SURNAME = /(?:ов|ев|ин|ын|ский|цкий|ой|ий)$/u;

// Мужские имена на -а/-я.
const MALE_NAMES_ENDING_IN_A = new Set([
  "никита",
  "илья",
  "кузьма",
  "фома",
  "лука",
  "савва",
  "данила",
  "гаврила",
  "добрыня",
  "мина"
]);

// Короткие имена, которые носят и мальчики, и девочки.
const UNISEX_NAMES = new Set(["саша", "женя", "валя", "шура", "слава", "сева", "ксюша", "паша", "тоша"]);

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/ё/g, "е").replace(/[^а-я-]/g, "");
}

/** Род по русскому имени и фамилии; null — не русское имя или род не определить уверенно. */
export function guessNameGender(fullName: string): NameGender | null {
  const words = fullName
    .split(/\s+/)
    .map(normalizeWord)
    .filter((word) => word.length >= 2);

  if (words.length === 0) {
    return null;
  }

  // Сначала фамилия: её окончание надёжнее имени («Саша Петрова»).
  for (const word of words) {
    if (UNISEX_NAMES.has(word) || MALE_NAMES_ENDING_IN_A.has(word)) {
      continue;
    }

    if (word.length >= 4 && FEMALE_SURNAME.test(word)) {
      return "female";
    }

    if (word.length >= 4 && MALE_SURNAME.test(word)) {
      return "male";
    }
  }

  // Потом имя: первое слово, если фамилия ничего не сказала («Анна Ким», «Тимур Ли»).
  const first = words[0]!;

  if (UNISEX_NAMES.has(first)) {
    return null;
  }

  if (MALE_NAMES_ENDING_IN_A.has(first)) {
    return "male";
  }

  if (/[ая]$/u.test(first)) {
    return "female";
  }

  if (/[бвгджзйклмнпрстфхцчшщ]$/u.test(first)) {
    return "male";
  }

  return null;
}
