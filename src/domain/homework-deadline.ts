// Ported 1:1 from the site (lib/homework-deadline.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// [MOBILE] a `DisplayZone` replaces the IANA zone name.
import { dayOffset } from "./schedule-view";
import { DEVICE_ZONE, type DisplayZone } from "./time-zone";

/*
 * Срок ДЗ на карточке учителя: дата крупно и рядом — сколько осталось («сегодня», «завтра»,
 * «через 5 дн.», «просрочено на 2 дн.»). Дни календарные, в поясе пользователя.
 * Тон задаёт цвет: просрочено — красный, сегодня–через 2 дня — жёлтый, дальше — приглушённый.
 * Выполненному ДЗ «сколько осталось» не нужно.
 */

export type HomeworkDeadlineTone = "done" | "overdue" | "soon" | "later";

export type HomeworkDeadlineState = {
  tone: HomeworkDeadlineTone;
  /**
   * overdue: на сколько календарных дней просрочено (0 — просрочено сегодня);
   * soon/later: через сколько дней срок (0 — сегодня, 1 — завтра); done: 0.
   */
  days: number;
};

/** До скольких дней включительно срок считается близким (жёлтым). */
export const HOMEWORK_DEADLINE_SOON_DAYS = 2;

export function homeworkDeadlineState(
  deadlineAt: Date,
  now: Date,
  zone: DisplayZone = DEVICE_ZONE,
  isCompleted = false
): HomeworkDeadlineState {
  if (isCompleted) {
    return { tone: "done", days: 0 };
  }

  const offset = dayOffset(deadlineAt, now, zone);

  if (deadlineAt.getTime() < now.getTime()) {
    return { tone: "overdue", days: Math.max(0, -offset) };
  }

  return { tone: offset <= HOMEWORK_DEADLINE_SOON_DAYS ? "soon" : "later", days: Math.max(0, offset) };
}
