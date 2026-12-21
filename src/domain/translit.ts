// Ported 1:1 from the site (lib/translit.ts) — only the imports differ.
import { transliterateRuToLatin } from "@/domain/password-generate";

/*
 * Транслитерация для поиска людей (решение владельца 09.12.2026, №27): «smirnov» находит
 * «Смирнова», «петров» — логин «petrov.ivan». Обратное направление (кириллица → латиница) —
 * та же схема, по которой собираются логины и пароли (`transliterateRuToLatin`), поэтому
 * найденный логин совпадает с тем, что подставила форма.
 *
 * Латиница → кириллица неоднозначна (y — «ы» или «й», e — «е» или «э»), поэтому функция
 * отдаёт несколько вариантов, а поиск берёт любой. Вариантов мало: сочетания букв читаются
 * жадно (shch, sch, zh, kh, ts, ch, sh, ya, yu, yo, ye), спорные буквы дают по два прочтения
 * (y в конце — «ы» / «ий», e в начале — «е» / «э», ya после согласной — «я» / «ья»): до 8 вариантов.
 */

// Порядок важен: длинные сочетания раньше коротких.
const LATIN_CLUSTERS: [string, string][] = [
  ["shch", "щ"],
  ["sch", "щ"],
  ["zh", "ж"],
  ["kh", "х"],
  ["ts", "ц"],
  ["tz", "ц"],
  ["ch", "ч"],
  ["sh", "ш"],
  ["ya", "я"],
  ["yu", "ю"],
  ["yo", "е"],
  ["ye", "е"],
  ["ph", "ф"],
  ["ia", "ия"],
  ["x", "кс"]
];

// Йотированные сочетания: после согласной могут читаться с мягким знаком (Ilya → Илья, Olya → Оля).
const IOTATED = new Set(["ya", "yu", "yo", "ye"]);

const LATIN_LETTERS: Record<string, string> = {
  a: "а",
  b: "б",
  c: "к",
  d: "д",
  e: "е",
  f: "ф",
  g: "г",
  h: "х",
  i: "и",
  j: "й",
  k: "к",
  l: "л",
  m: "м",
  n: "н",
  o: "о",
  p: "п",
  q: "к",
  r: "р",
  s: "с",
  t: "т",
  u: "у",
  v: "в",
  w: "в",
  z: "з"
};

const VOWELS = new Set(["а", "е", "и", "о", "у", "ы", "э", "ю", "я"]);

/** Одно чтение латинского слова кириллицей; y после гласной — «й», иначе «ы»; e в начале — по флагу. */
function readLatin(word: string, initialE: "е" | "э", iy: "ий" | "ы", softSign: boolean): string {
  let result = "";
  let index = 0;

  while (index < word.length) {
    const cluster = LATIN_CLUSTERS.find(([latin]) => word.startsWith(latin, index));

    if (cluster) {
      const previous = result.at(-1);

      if (softSign && IOTATED.has(cluster[0]) && previous && !VOWELS.has(previous)) {
        result += "ь";
      }

      result += cluster[1];
      index += cluster[0].length;
      continue;
    }

    const char = word[index]!;

    if (char === "y") {
      const previous = result.at(-1);

      if (previous === "и" && index === word.length - 1) {
        // «-iy» в конце слова: Dmitriy → Дмитрий (или Dmitry → Дмитры — не бывает, второй вариант ниже).
        result += "й";
      } else if (previous && VOWELS.has(previous)) {
        result += "й";
      } else if (index === word.length - 1 && previous && iy === "ий") {
        // «-y» в конце после согласной: Dmitry → Дмитрий, Yuriy/Yury → Юрий.
        result += "ий";
      } else {
        result += "ы";
      }

      index += 1;
      continue;
    }

    if (char === "e" && index === 0) {
      result += initialE;
      index += 1;
      continue;
    }

    result += LATIN_LETTERS[char] ?? "";
    index += 1;
  }

  return result;
}

/**
 * Кириллические прочтения латинского слова (в нижнем регистре, «ё» как «е»). Пустой список —
 * в слове есть что-то кроме латинских букв (цифры, точка логина): такое слово ищется как есть.
 */
export function latinToCyrillicVariants(word: string): string[] {
  const lower = word.toLowerCase();

  if (!/^[a-z]{2,}$/.test(lower)) {
    return [];
  }

  const variants = new Set<string>();

  for (const initialE of ["е", "э"] as const) {
    for (const iy of ["ы", "ий"] as const) {
      for (const softSign of [false, true]) {
        const variant = readLatin(lower, initialE, iy, softSign);

        if (variant.length >= 2) {
          variants.add(variant);
        }
      }
    }
  }

  return Array.from(variants);
}

/** Латинское прочтение кириллического слова (как в логинах); null — в слове не только кириллица. */
export function cyrillicToLatin(word: string): string | null {
  const lower = word.toLowerCase();

  if (!/^[а-яё]{2,}$/.test(lower)) {
    return null;
  }

  const latin = transliterateRuToLatin(lower);

  return latin.length >= 2 ? latin : null;
}
