// Ported 1:1 from the site (lib/homework-photo-retention.ts, the pure part). Area-only file of the developer area
// (96 §7 WP-3), imported by path: the panel's settings and its «Автоудаление фото сейчас» ask before they delete.
// Not ported: the environment default and the clean-up itself (server; the mock's is in `src/mock/members/developer.ts`).

/**
 * Вопрос перед удалением фото по сроку: сколько фото решений исчезнет и какой срок действует.
 * `previousDays` — прежний срок, когда меняют настройку; null — уборку запускают прямо сейчас.
 */
export type PhotoRetentionQuestion = { photos: number; days: number; previousDays: number | null };

/** Срок стал короче — фото решений начнут исчезать раньше. 0 — «не удалять», то есть самый долгий срок. */
export function isShorterPhotoRetention(previousDays: number, nextDays: number): boolean {
  return nextDays > 0 && (previousDays <= 0 || nextDays < previousDays);
}
