// Ported 1:1 from the site (lib/homework-solved.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/**
 * Номер засчитан ученику: решён сразу или с ошибками. Для ДЗ это «выполнено» — на карточке ДЗ, в сроках, в
 * отчёте, — поэтому выдача такие номера не принимает (lib/homework-issue.ts): ДЗ с ними родилось бы сделанным.
 * Черновик и форма ДЗ не дают их выбрать сразу, а не отказывают на «Выдать» (тестировщики, 23.12.2026).
 */
export function isCountedAsSolved(status: string | null | undefined): boolean {
  return status === "GREEN" || status === "YELLOW";
}
