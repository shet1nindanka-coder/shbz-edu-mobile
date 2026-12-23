// Ported 1:1 from the site (lib/join-counts.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { format } from "@/lib/i18n/format";

/**
 * «верно 3, с ошибками 1» — перечень счётов без нулей: «не решено 0» место занимает, а не говорит ничего
 * (для уведомлений о ДЗ владелец решил так же 09.12.2026). Все нули — остаётся первый счёт: «верно 0».
 * parts — пары «сколько» и шаблон с {n}. Чистая функция, тесты — tests/join-counts.test.ts.
 */
export function joinCounts(parts: readonly (readonly [count: number, template: string])[], separator = ", "): string {
  const shown = parts.filter(([count]) => count > 0);

  return (shown.length > 0 ? shown : parts.slice(0, 1)).map(([n, template]) => format(template, { n })).join(separator);
}
