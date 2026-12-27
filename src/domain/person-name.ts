// Ported 1:1 from the site (lib/person-name.ts) — only this header differs.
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

// Окончания, по которым фамилию узнают наверняка. «-ий» и «-ой» сюда не входят: так кончаются и имена (Дмитрий).
const SURE_SURNAME = /(?:[оеё]ва?|[иы]на?|[сц]к(?:ий|ой|ая))$/u;
// Имена с теми же окончаниями: «Марина Ким» — имя уже стоит первым.
const NAMES_LIKE_SURNAMES = new Set(
  (
    "ирина марина карина арина полина алина ангелина екатерина катарина кристина валентина галина дарина регина " +
    "сабина альбина мадина зарина аделина каролина эвелина василина антонина фаина амина нина дина лина зина тина " +
    "яков валентин константин мартин вениамин августин эмин амин"
  ).split(" ")
);

function looksLikeSurname(word: string) {
  const plain = normalizeWord(word);

  return plain.length >= 4 && SURE_SURNAME.test(plain) && !NAMES_LIKE_SURNAMES.has(plain);
}

/**
 * Имя и фамилия по отдельности. На платформе имя пишут «Имя Фамилия», но в старых аккаунтах бывает и наоборот:
 * первое слово явно фамилия, а второе нет — меняем местами. Одно слово — это имя.
 */
export function splitPersonName(fullName: string): { first: string; last: string | null } {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const [head = "", next] = words;

  if (next === undefined) {
    return { first: head, last: null };
  }

  return looksLikeSurname(head) && !looksLikeSurname(next)
    ? { first: next, last: head }
    : { first: head, last: words[words.length - 1]! };
}

function nameWithSurnameStart(fullName: string, letters: number): string {
  const { first, last } = splitPersonName(fullName);
  const start = (last?.match(/\p{L}/gu) ?? []).slice(0, letters).join("");

  return start ? `${first} ${start.charAt(0).toUpperCase()}${start.slice(1)}.` : first;
}

/** «Илья С.» — имя и первая буква фамилии: так ученика называет страница, которую открывают по ссылке без входа. */
export function shortPersonName(fullName: string): string {
  return nameWithSurnameStart(fullName, 1);
}

/**
 * Короткие имена одной группы. Двое вышли одинаковыми — букв фамилии больше: «Анна Ко.» и «Анна Кр.», иначе их листы не
 * различить. Полные тёзки остаются одинаковыми.
 */
export function shortPersonNames(fullNames: readonly string[]): string[] {
  return fullNames.map((name) => {
    const others = fullNames.filter((other) => other !== name);
    const letters = Array.from(name, (_letter, index) => index + 1).find((count) =>
      others.every((other) => nameWithSurnameStart(other, count) !== nameWithSurnameStart(name, count))
    );

    return nameWithSurnameStart(name, letters ?? 1);
  });
}
