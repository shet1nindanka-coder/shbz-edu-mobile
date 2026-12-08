// Ported from the site (lib/plan-budget.ts) — only the budget constants and `portraitDailyLimit`.
// [MOBILE] `reservePlanGenerations` / `releasePlanGenerations` (Postgres buckets, the in-memory queue)
// are not ported: the mock keeps its own counters.

export const AI_PLAN_GLOBAL_BUDGET_SCOPE = "api:ai-plans:global";
export const AI_PLAN_GLOBAL_BUDGET_IDENTIFIER = "global";
export const AI_PLAN_GLOBAL_BUDGET_WINDOW_MS = 24 * 60 * 60_000;

/*
 * Резюме об ученике (вкладка «Об ученике») пишутся сами, когда учитель открывает страницу
 * ученика, — у них свой дневной счётчик, чтобы просмотр списка учеников не съедал бюджет
 * подбора уроков и ДЗ. Потолок — половина лимита подбора: отдельной настройки нет, ручка
 * в дев-панели одна.
 */
export const AI_PORTRAIT_BUDGET_SCOPE = "api:ai-portraits:global";

export function portraitDailyLimit(planDailyLimit: number) {
  return Math.max(10, Math.floor(planDailyLimit / 2));
}

// Очередь в памяти процесса: при 3 параллельных генерациях по ~минуте это
// около часа ожидания — дальше учителю честнее сказать «позже».
export const MAX_PLAN_QUEUE = 150;
