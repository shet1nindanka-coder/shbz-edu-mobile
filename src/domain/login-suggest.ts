// Ported 1:1 from the site (lib/login-suggest.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { transliterateRuToLatin, type RandomIntSource } from "./password-generate";

/*
 * Логин ученика из имени и фамилии: «Мария Смирнова» → «smirnova.mariya».
 * Учитель вводит только имя и фамилию, логин и пароль предлагаются сами (решение владельца
 * 01.12.2026). Чистые функции без БД: занятость логина проверяет сервер (actions/student.ts)
 * и при совпадении дописывает номер — «smirnova.mariya2».
 */

const MAX_LOGIN_PART = 24;
const FALLBACK_LOGIN = "uchenik";
const FALLBACK_DIGITS = "23456789";

type RandomValuesSource = { getRandomValues?: (array: Uint32Array) => Uint32Array };

// [MOBILE] `globalThis.crypto` is missing in some React Native runtimes (same fallback as password-generate.ts).
function cryptoRandomInt(maxExclusive: number): number {
  const source = (globalThis as { crypto?: RandomValuesSource }).crypto;

  if (source?.getRandomValues) {
    const buffer = new Uint32Array(1);
    source.getRandomValues(buffer);
    return buffer[0]! % maxExclusive;
  }

  return Math.floor(Math.random() * maxExclusive);
}

/** «Имя Фамилия» одной строкой — так имя хранится и показывается везде (фамилия последней). */
export function composeStudentName(firstName: string, lastName: string): string {
  return [firstName, lastName]
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Логин из фамилии и имени латиницей: «фамилия.имя». Если из имени не собрать латинских букв
 * (иероглифы, одни знаки), логин — «uchenik» со случайными цифрами.
 */
export function suggestStudentLogin(
  firstName: string,
  lastName: string,
  randomInt: RandomIntSource = cryptoRandomInt
): string {
  const parts = [lastName, firstName]
    .map((part) => transliterateRuToLatin(part).slice(0, MAX_LOGIN_PART))
    .filter(Boolean);

  if (parts.length === 0) {
    const digits = Array.from({ length: 4 }, () => FALLBACK_DIGITS[randomInt(FALLBACK_DIGITS.length)]!).join("");

    return `${FALLBACK_LOGIN}${digits}`;
  }

  return parts.join(".");
}

/**
 * Свободный логин на основе предложенного: сам base, если он не занят, иначе base2, base3…
 * taken — уже занятые логины (в нижнем регистре). null — свободного не нашлось за разумное число попыток.
 */
export function nextFreeLogin(base: string, taken: ReadonlySet<string>, maxAttempts = 200): string | null {
  if (!taken.has(base)) {
    return base;
  }

  for (let suffix = 2; suffix < maxAttempts + 2; suffix += 1) {
    const candidate = `${base}${suffix}`;

    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return null;
}
