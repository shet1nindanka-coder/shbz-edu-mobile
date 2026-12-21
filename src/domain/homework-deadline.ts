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

/** С какого числа дней срок у ученика подсвечивается цветом предупреждения (решение владельца 09.12.2026). */
export const HOMEWORK_DAYS_LEFT_URGENT = 1;

export type HomeworkDaysLeft = {
  /** Сколько календарных дней до срока в поясе пользователя: 0 — срок сегодня. */
  days: number;
  /** Остался день или меньше — цвет предупреждения. */
  urgent: boolean;
};

/**
 * «· осталось N дней» рядом со сроком ДЗ у ученика. Выполненному и просроченному ДЗ отсчёт не
 * нужен (у просроченного своя плашка) — null.
 */
export function homeworkDaysLeft(
  deadlineAt: Date,
  now: Date,
  zone: DisplayZone,
  isCompleted: boolean
): HomeworkDaysLeft | null {
  const state = homeworkDeadlineState(deadlineAt, now, zone, isCompleted);

  if (state.tone === "done" || state.tone === "overdue") {
    return null;
  }

  return { days: state.days, urgent: state.days <= HOMEWORK_DAYS_LEFT_URGENT };
}
