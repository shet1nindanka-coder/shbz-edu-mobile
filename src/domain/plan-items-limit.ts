// Ported 1:1 from the site (lib/plan-items-limit.ts) — only the import differs. Re-port instead of hand-editing; anything the app
// changes on purpose is marked [MOBILE].
import { MAX_PLAN_ITEMS } from "./lesson-plan";

/*
 * Потолок набора ученика: не больше MAX_PLAN_ITEMS номеров в основной части и столько же в
 * дополнительной (решение владельца 18.12.2026: лишнее не отрезаем молча — сервер отвечает ошибкой,
 * а сетка выбора номеров не даёт выбрать больше, чем поместится).
 */

export type PlanItemsPart = "main" | "extra";

/**
 * Какая часть набора выходит за потолок, или null. Набор, который уже был больше потолка
 * (собран до правила или правкой ИИ), можно сокращать и переставлять: отказ — только если часть
 * больше потолка и при этом не уменьшилась, иначе учитель не смог бы убрать лишнее по одному.
 */
export function planItemsOverLimit(
  next: { main: number; extra: number },
  current: { main: number; extra: number } = { main: 0, extra: 0 },
  max: number = MAX_PLAN_ITEMS
): PlanItemsPart | null {
  if (next.main > max && next.main > current.main) {
    return "main";
  }

  if (next.extra > max && next.extra > current.extra) {
    return "extra";
  }

  return null;
}

/**
 * Сколько номеров ещё помещается в набор при ручном добавлении: в основную и в дополнительную часть
 * отдельно, а выбрать в сетке можно до большего из двух (часть выбирается кнопкой после выбора).
 */
export function planItemsRoom(mainCount: number, extraCount: number, max: number = MAX_PLAN_ITEMS) {
  const main = Math.max(0, max - mainCount);
  const extra = Math.max(0, max - extraCount);

  return { main, extra, pick: Math.max(main, extra) };
}
