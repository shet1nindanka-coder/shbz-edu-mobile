// Ported from the site (lib/lesson-schedule-notice.ts). [MOBILE] The site has narrowed it to a change of the time (26.12.2026: its callers
// have checked the rest); here both callers of the mock still ask it, so the kind, the missing and the passed time stay in the rule.
import { deriveScheduledLessonStatus } from "./lesson-status";

/*
 * Уведомление ученику «Назначено занятие» / «Занятие перенесено» (тип lesson-scheduled,
 * lib/notification-text.ts). Чистое правило: когда слать и какой вариант.
 *
 * - Только уроки (kind LESSON): черновики ИИ-ДЗ ученику не показываются.
 * - Без времени не шлём: такой урок не виден ни в расписании, ни на главной.
 * - Прошедшее по расписанию время не объявляем — занятие уже не придёт.
 * - Назначение (времени не было) — только у индивидуальных уроков: на открытое занятие
 *   ученик записывается сам и о нём знает.
 * - Перенос — всем участникам, в том числе записавшимся на открытое занятие.
 * - То же время (повторное сохранение) — без уведомления.
 */

export type LessonScheduleNotice = "scheduled" | "moved";

export type LessonScheduleNoticeInput = {
  kind: "LESSON" | "HOMEWORK";
  isOpen: boolean;
  durationMinutes: number;
  /** Время до изменения; null — урок только что создан или был без времени. */
  previousStartsAt: Date | null;
  startsAt: Date | null;
};

export function lessonScheduleNotice(input: LessonScheduleNoticeInput, now: number = Date.now()): LessonScheduleNotice | null {
  if (input.kind !== "LESSON" || !input.startsAt || Number.isNaN(input.startsAt.getTime())) {
    return null;
  }

  const status = deriveScheduledLessonStatus(
    { startsAt: input.startsAt, durationMinutes: input.durationMinutes, status: "PLANNED" },
    now
  );

  if (status === "FINISHED") {
    return null;
  }

  if (!input.previousStartsAt) {
    return input.isOpen ? null : "scheduled";
  }

  return input.previousStartsAt.getTime() === input.startsAt.getTime() ? null : "moved";
}
