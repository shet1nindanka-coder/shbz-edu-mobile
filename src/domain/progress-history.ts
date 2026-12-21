// Ported from the site (lib/progress-history.ts) — the pure part. [MOBILE] `getProgressHistory` (Prisma) is
// not ported: the mock member builds the page; it reads the history start from here instead of the
// migrations journal.

/** Запасная дата включения истории — из имени миграции, если журнал миграций не прочитался. */
export const PROGRESS_HISTORY_FALLBACK_SINCE = new Date("2026-09-05T12:00:00Z");

/**
 * «Изменения до включения истории не записывались» — только если номер появился у ученика (выдан
 * или отмечен) раньше, чем включили историю (QA 09.12.2026): под номером, выданным позже, фраза
 * ложно намекала на пропавшие записи.
 */
export function historyMayMissEarlier(numberSince: Date | null, since: Date): boolean {
  return numberSince !== null && numberSince.getTime() < since.getTime();
}
