// Ported 1:1 from the site (lib/plan-state.ts) — only this header differs (docs/spec/101-sync-rest.md §2.5).
/** Сколько ждать результат ИИ-подбора. Дольше — задача потерялась, и набор снова в руках учителя. */
export const STALE_PLAN_MS = 15 * 60_000;

/** ИИ сейчас подбирает набор: ни результата, ни ошибки ещё нет. Прежние номера в это время уже не окончательные. */
export function isPlanRunning(
  plan: { planGeneratedAt: Date | string | null; planError: string | null; requestedAt: Date | string },
  now = Date.now()
): boolean {
  return !plan.planGeneratedAt && !plan.planError && now - new Date(plan.requestedAt).getTime() <= STALE_PLAN_MS;
}
