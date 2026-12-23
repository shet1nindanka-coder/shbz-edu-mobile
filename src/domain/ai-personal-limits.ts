// Ported 1:1 from the site (lib/ai-personal-limits.ts). Re-port instead of hand-editing; anything the app changes on
// purpose is marked [MOBILE]: the settings are taken structurally (the domain does not import the API types). The
// counters of the mock are in `src/mock/rules/rate-limit.ts` (96 R14).
/*
 * Личная доля дневного бюджета ИИ. Бюджеты общие на всю школу, а личный лимит был только почасовой (у учителя
 * — поминутный): один человек со скриптом за день выбирал бюджет, и ИИ отказывал всем остальным. Доли — с
 * запасом над обычным днём: ДЗ сдают несколькими партиями фото, на занятии до 40 номеров с пересдачами,
 * учитель собирает наборы на несколько классов. Чистые функции; счётчики — lib/ai-student-budget.ts и
 * lib/plan-budget.ts.
 */

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(value)));

/** Проверок ДЗ на ученика в сутки: при лимите 300 — 30. Не меньше часового лимита из дев-панели. */
export function studentHomeworkDailyLimit(
  settings: { aiDailyLimit: number; aiPerStudentHourlyLimit: number }
): number {
  const share = clamp(settings.aiDailyLimit / 10, 30, 100);

  return Math.min(settings.aiDailyLimit, Math.max(share, settings.aiPerStudentHourlyLimit));
}

/** Вызовов ИИ на занятиях на ученика в сутки: при лимите 300 — 80. Сдача с доски может стоить двух. */
export function studentLessonDailyLimit(
  settings: { lessonCheckDailyLimit: number; lessonCheckPerStudentHourlyLimit: number }
): number {
  const share = clamp(settings.lessonCheckDailyLimit / 5, 80, 200);

  return Math.min(settings.lessonCheckDailyLimit, Math.max(share, settings.lessonCheckPerStudentHourlyLimit * 2));
}

/** Генераций подбора на учителя в сутки: половина общего лимита, но не меньше двух полных классов. */
export function teacherPlanDailyLimit(dailyLimit: number): number {
  return Math.min(dailyLimit, Math.max(60, Math.floor(dailyLimit / 2)));
}
