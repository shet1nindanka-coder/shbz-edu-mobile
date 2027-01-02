// Ported 1:1 from the site (`bumpCounts` of lib/animation-hooks.ts) — only this header differs.
/**
 * Считается ли смена числа ростом: выросло, и до этого счётчик уже показывал настоящее число. Первая загрузка (0 → N) ростом
 * не считается: иначе значок подпрыгивал на каждом открытии страницы, а не когда пришло новое уведомление.
 */
export function bumpCounts(previous: number, value: number, wasArmed: boolean): boolean {
  return wasArmed && value > previous;
}
