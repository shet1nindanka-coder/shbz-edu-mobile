// Ported 1:1 from the site (lib/char-counter.ts) — only the imports differ.
/*
 * Счётчик символов у полей с лимитом (решение владельца 09.12.2026, №28): поле с maxLength
 * молча переставало принимать буквы, и заметка сохранялась оборванной. Счётчик «287 / 300»
 * появляется, когда до лимита осталось меньше 20 %, — раньше он только отвлекает.
 */

/** Доля лимита, меньше которой должно остаться, чтобы показать счётчик. */
export const CHAR_COUNTER_REMAINING_SHARE = 0.2;

export function isCharCounterVisible(length: number, max: number): boolean {
  if (!Number.isFinite(max) || max <= 0) {
    return false;
  }

  return max - length < max * CHAR_COUNTER_REMAINING_SHARE;
}

/** «287 / 300». */
export function charCounterText(length: number, max: number): string {
  return `${Math.min(length, max)} / ${max}`;
}
