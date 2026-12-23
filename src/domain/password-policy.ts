// Ported 1:1 from the site (lib/password-policy.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// Проверка без словаря: модуль работает и в client-формах. Сервер сравнивает
// код с null, форма показывает текст через passwordProblemText(dict.passwordPolicy).
import { format } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionary";
import { transliterateRuToLatin } from "@/domain/password-generate";

const COMMON_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password1",
  "password123",
  "qwerty123",
  "qwertyui",
  "11111111",
  "00000000",
  "1q2w3e4r",
  "abc12345",
  "1234qwer",
  "qwer1234",
  "iloveyou",
  "football"
]);

/** Слово из любого словаря для перебора и несколько цифр: «qwerty12», «student1», «Parol2026». */
const COMMON_WORD_WITH_DIGITS =
  /^(?:qwerty|qwertyui|asdfgh|zxcvbn|password|passw0rd|parol|пароль|йцукен|student|teacher|uchenik|uchitel|ученик|учитель|admin|user|login|welcome|school|shkola|школа|shbz|шбз|math|matematika|математика|iloveyou|football|dragon|monkey)[-_.!]?\d{0,4}[!.]?$/i;

export const MAX_PASSWORD_LENGTH = 256;

export type PasswordProblem = keyof Dictionary["passwordPolicy"];

/**
 * Имя, фамилия или логин и до четырёх цифр: «Smirnova-472». Так до 06.11.2026 пароли выдавал сам сайт, и
 * перебирается такой за часы — фамилию знает весь класс.
 */
export function isPasswordFromName(password: string, owner: { name: string; login: string }): boolean {
  const typed = password.trim().toLowerCase();
  const base = /^(.*?)[-_. ]?\d{0,4}[!.]?$/.exec(typed)?.[1] ?? "";
  const words = [...owner.name.split(/\s+/), ...(owner.login.split("@")[0] ?? "").split(/[._-]/), owner.login];

  return words
    .flatMap((word) => [word.toLowerCase(), transliterateRuToLatin(word), transliterateRuToLatin(word).slice(0, 16)])
    .some((word) => word.length >= 3 && (word === base || word === typed));
}

/** Код проблемы пароля или null, если пароль подходит. С `owner` отклоняются и пароли из имени. */
export function validatePasswordStrength(password: string, owner?: { name: string; login: string }): PasswordProblem | null {
  const normalized = password.trim();

  if (normalized.length < 8) {
    return "tooShort";
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return "tooLong";
  }

  if (!/[a-zа-яё]/i.test(normalized)) {
    return "noLetter";
  }

  if (!/\d/.test(normalized)) {
    return "noDigit";
  }

  if (
    COMMON_PASSWORDS.has(normalized.toLowerCase()) ||
    COMMON_WORD_WITH_DIGITS.test(normalized) ||
    (owner && isPasswordFromName(normalized, owner))
  ) {
    return "common";
  }

  return null;
}

export function passwordProblemText(problem: PasswordProblem, t: Dictionary["passwordPolicy"]) {
  return format(t[problem], { max: MAX_PASSWORD_LENGTH });
}
