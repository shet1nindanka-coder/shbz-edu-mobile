// Ported 1:1 from the site (lib/name-initials.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/**
 * Инициалы для кружка-аватара: первые буквы двух первых слов имени, заглавными
 * («Артём Тестовый» → «АТ»). Пустое имя — «?», чтобы кружок не остался пустым.
 */
export function nameInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return "?";
  }

  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join("");
}
