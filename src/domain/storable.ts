// Ported 1:1 from the site (lib/storable.ts). Re-port instead of hand-editing; anything the app changes on purpose is marked [MOBILE].
// The one home of them in the app (96 R17): `lesson-starts-at.ts` and the mock import them from here.

/*
 * Данные из браузера, которые можно отдать базе. Postgres не хранит нулевой символ, Prisma отказывается
 * от половинки эмодзи и от года длиннее четырёх цифр, и каждая такая строка или дата давала 500 с
 * тревогой в Telegram (перебор 22.12.2026 — 18 маршрутов).
 *
 * Текст чистим, а не отклоняем: половинка эмодзи бывает и у обычного человека — значок разрезало
 * обрезкой по лимиту, и заметка должна сохраниться.
 */

const UNSTORABLE = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function storableText(value: string): string {
  return value.replace(UNSTORABLE, "");
}

/** Текст модели не длиннее max: эмодзи, на который пришлась обрезка, уходит целиком. Не строка — пусто. */
export function clippedText(value: unknown, max: number): string {
  return typeof value === "string" ? storableText(storableText(value).trim().slice(0, max)) : "";
}

/** Дата, которую сохранит база: годы 2000–2100. «+275760» и опечатка в годе — нет. */
export function isStorableDate(date: Date): boolean {
  const year = date.getUTCFullYear();

  return year >= 2000 && year <= 2100;
}
