// Ported from the site (lib/check-queue-state.ts). [MOBILE] Only the pure queue-order rule and the age of a
// lost check; the site's process-wide set of tracked check ids and the resume after a server restart are
// server state and are not ported.

export type CheckTaskKind = "HOMEWORK" | "LESSON_ITEM";

/**
 * Проверка не закончена, а в очереди этого процесса её нет — обрабатывать её некому. Ждать дольше
 * незачем: до 22.12.2026 здесь было 15 и 45 минут, и ученик всё занятие не мог пересдать номер.
 * Две минуты — запас между созданием строки и постановкой в очередь.
 */
export const LOST_CHECK_AFTER_MS = 2 * 60_000;

/**
 * Индекс следующей задачи: сдачи классной работы раньше ДЗ — ученик на уроке
 * ждёт вердикт сейчас, ДЗ подождёт. Внутри вида — порядок постановки.
 */
export function pickNextCheckIndex(queue: readonly { kind: CheckTaskKind }[]): number {
  if (queue.length === 0) {
    return -1;
  }

  const lessonIndex = queue.findIndex((task) => task.kind === "LESSON_ITEM");

  return lessonIndex === -1 ? 0 : lessonIndex;
}
