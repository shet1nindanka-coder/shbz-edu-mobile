// Ported 1:1 from the site (lib/lesson-pending-marks.ts) — only this note differs. Re-port instead of hand-editing; anything the
// app changes on purpose is marked [MOBILE].
/*
 * Отметка, которую учитель только что поставил на доске занятия, пока сервер её не подтвердил.
 *
 * Страница перечитывается после каждой отметки, и на медленной сети ответ, собранный до сохранения второй отметки,
 * приходил после неё: отметка гасла на полсекунды, учитель нажимал ещё раз — а она уже вернулась, и нажатие её
 * снимало (22.12.2026). Своя отметка держится поверх данных страницы, пока та не прочитана позже сохранения; оба
 * времени — по часам сервера. Чистый модуль, тесты — tests/lesson-pending-marks.test.ts.
 */

export type PendingMark = {
  result: string | null;
  /** Когда поставлена, ISO: от неё считается простой (participantIdle). */
  markedAt: string | null;
  /** Когда сервер её записал, мс; null — ответа ещё нет. */
  savedAt: number | null;
};

export type PendingMarks = Map<string, PendingMark>;

type MarkedItem = { id: string; result: string | null; markedAt: string | null };

/** Данные страницы со своими отметками поверх. Подтверждённые страницей — забываются. */
export function applyPendingMarks<I extends MarkedItem, P extends { items: I[] }>(
  participants: P[],
  pending: PendingMarks,
  /** Время, с которого страница читала данные, по часам сервера. */
  pageReadAt: number
): P[] {
  for (const [itemId, mark] of pending) {
    if (mark.savedAt !== null && pageReadAt > mark.savedAt) {
      pending.delete(itemId);
    }
  }

  if (pending.size === 0) {
    return participants;
  }

  return participants.map((participant) =>
    participant.items.some((item) => pending.has(item.id))
      ? {
          ...participant,
          items: participant.items.map((item) => {
            const mark = pending.get(item.id);

            return mark ? { ...item, result: mark.result, markedAt: mark.markedAt } : item;
          })
        }
      : participant
  );
}
