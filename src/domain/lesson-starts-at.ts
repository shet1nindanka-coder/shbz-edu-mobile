// Ported 1:1 from the site (lib/lesson-starts-at.ts) — only the import differs. Re-port instead of hand-editing; anything the app
// changes on purpose is marked [MOBILE]. `isStorableDate` lives in ./storable and is not re-exported here (96 R17).
import { isStorableDate } from "./storable";

/*
 * Время начала занятия, которое учитель назначает сам: создание индивидуального занятия, перенос
 * любого занятия и открытое занятие в расписании. Прошедшее время не принимается нигде (решение
 * владельца 18.12.2026: раньше так отказывало только открытое занятие, а индивидуальное можно было
 * создать или перенести «на вчера» — оно сразу закрывалось по расписанию).
 * Черновики ДЗ сюда не относятся: у них срок, а не время начала.
 */

export type LessonStartsAtCheck =
  | { ok: true; startsAt: Date }
  | { ok: false; error: "required" | "invalid" | "past" };

/** Разбирает `startsAt` из тела запроса (ISO с поясом) и проверяет, что это время ещё впереди. */
export function parseFutureStartsAt(raw: unknown, now: number = Date.now()): LessonStartsAtCheck {
  const value = typeof raw === "string" ? raw.trim() : "";

  if (!value) {
    return { ok: false, error: "required" };
  }

  const startsAt = new Date(value);

  if (!isStorableDate(startsAt)) {
    return { ok: false, error: "invalid" };
  }

  if (startsAt.getTime() <= now) {
    return { ok: false, error: "past" };
  }

  return { ok: true, startsAt };
}
