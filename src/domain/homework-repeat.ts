// Ported 1:1 from the site (lib/homework-repeat.ts). Re-port instead of hand-editing; anything the app changes on
// purpose is marked [MOBILE]: `MAX_HOMEWORK_NUMBERS` comes from the site's lib/homework-issue.ts, which is server code
// (96 R17). Its copy `LIMITS.homeworkMaxNumbers` is pinned to it in tests/contract-drift.test.ts.
/*
 * Одно и то же ДЗ, выданное дважды: второе нажатие, вторая вкладка или второй учитель с тем же набором.
 * Раньше каждый одновременный запрос создавал своё ДЗ, ученик получал копии, а чужую копию учитель не мог
 * даже отменить (22.12.2026). Теперь повтор за HOMEWORK_REPEAT_WINDOW_MS получает уже выданное
 * (lib/homework-issue.ts). Чистый модуль, тесты — tests/homework-repeat.test.ts.
 */

export const HOMEWORK_REPEAT_WINDOW_MS = 60_000;

/** Тот же набор номеров; порядок не важен. */
export function isSameNumberSet(left: readonly string[], right: readonly string[]) {
  const expected = new Set(left);

  return new Set(right).size === expected.size && right.every((id) => expected.has(id));
}

/**
 * [MOBILE] from lib/homework-issue.ts.
 * Номеров в одном ДЗ. Условия и ответы всех номеров уходят модели с каждой проверкой, а бюджет считает
 * проверки, а не их размер: ДЗ на весь банк стоило бы сотню обычных. ИИ-черновик — до 60 (homeworkPlanMaxItems).
 */
export const MAX_HOMEWORK_NUMBERS = 100;
