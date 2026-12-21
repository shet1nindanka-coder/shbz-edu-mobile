// Ported 1:1 from the site (lib/developer-stats.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - `formatRubAmount` groups digits by hand instead of `Intl.NumberFormat` (same strings for ru-RU / en-GB).
import { deriveLessonStatus } from "./lesson-status";

/*
 * Чистые подсчёты для панели разработчика: бюджеты ИИ, расход по видам задач (его одной строкой
 * показывает и статистика), уроки, открытые прямо сейчас. Данные читает
 * lib/developer-stats-data.ts; здесь только правила — без базы и сети (тесты
 * tests/developer-stats.test.ts). Правила статистики — lib/platform-statistics.ts.
 */

/* ── Дневные бюджеты ИИ ─────────────────────────────────────────────────── */

/** Четыре отдельных кошелька ИИ: у каждого свой дневной счётчик и свой лимит. */
export type AiBudgetKey = "homeworkChecks" | "lessonChecks" | "plans" | "portraits";

export const AI_BUDGET_KEYS: AiBudgetKey[] = ["homeworkChecks", "lessonChecks", "plans", "portraits"];

export type AiBudgetUsage = {
  key: AiBudgetKey;
  used: number;
  limit: number;
  /** Когда счётчик обнулится сам (мс). */
  resetAt: number;
};

export function aiBudgetPercent(used: number, limit: number) {
  if (!(limit > 0) || !(used > 0)) {
    return 0;
  }

  return Math.min(100, Math.round((used / limit) * 100));
}

/** Сумма в рублях для счётчиков: до 100 ₽ — с копейками, дальше — целыми с разделителем разрядов. */
export function formatRubAmount(value: number, intlLocale: string) {
  const amount = Number.isFinite(value) && value > 0 ? value : 0;
  const digits = amount > 0 && amount < 100 ? 2 : 0;

  return `${formatGroupedNumber(amount, digits, intlLocale)} ₽`;
}

/**
 * [MOBILE] What `Intl.NumberFormat(intlLocale, { min/maxFractionDigits: digits })` prints for ru-RU and en-GB:
 * ru — groups by a no-break space, decimal comma; en — groups by a comma, decimal point.
 */
function formatGroupedNumber(value: number, digits: number, intlLocale: string) {
  const ru = intlLocale.toLowerCase().startsWith("ru");
  const factor = 10 ** digits;
  // Intl rounds the decimal value half away from zero; EPSILON keeps 1.005 from rounding down.
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  const [whole, fraction] = rounded.toFixed(digits).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ru ? "\u00a0" : ",");

  return fraction ? `${grouped}${ru ? "," : "."}${fraction}` : grouped;
}

/* ── Расход ИИ по видам задач (журнал, категория AI) ─────────────────────── */

export type AiUsageKind =
  | "homeworkChecks"
  | "lessonChecks"
  | "lessonPlans"
  | "homeworkPlans"
  | "homeworkEdits"
  | "portraits"
  | "other";

export const AI_USAGE_KINDS: AiUsageKind[] = [
  "homeworkChecks",
  "lessonChecks",
  "lessonPlans",
  "homeworkPlans",
  "homeworkEdits",
  "portraits",
  "other"
];

/*
 * Событие журнала → вид задачи. `run: true` — запись означает один запуск (проверку, подбор);
 * отсев — вспомогательный вызов того же подбора: его деньги идут в тот же вид, а запуском он
 * не считается, иначе один подбор считался бы дважды.
 */
/**
 * Записи ИИ без вызова модели: отказ по бюджету или очереди (ai.refused), подбор без результата
 * (ai.plan_failed). Они в категории AI, чтобы раздел «ИИ» журнала показывал всё про ИИ, но в
 * расход и число запусков не входят — запросы к ним добавляют where без этого префикса.
 */
export const AI_NON_RUN_ACTION_PREFIX = "ai.";

const AI_ACTIONS: Record<string, { kind: AiUsageKind; run: boolean }> = {
  "solution.check": { kind: "homeworkChecks", run: true },
  "lesson_item.check": { kind: "lessonChecks", run: true },
  "lesson_plan.shortlist": { kind: "lessonPlans", run: false },
  "lesson_plan.generate": { kind: "lessonPlans", run: true },
  "homework_plan.shortlist": { kind: "homeworkPlans", run: false },
  "homework_plan.generate": { kind: "homeworkPlans", run: true },
  "homework_plan.edit": { kind: "homeworkEdits", run: true },
  "student_portrait.generate": { kind: "portraits", run: true }
};

export type AiUsageRow = { action: string; outcome: string; count: number; costRub: number };

export type AiUsageEntry = { kind: AiUsageKind; runs: number; failed: number; costRub: number };

export type AiUsageSummary = { entries: AiUsageEntry[]; totalRuns: number; totalCostRub: number };

/** Сворачивает строки журнала ИИ в виды задач; виды без единой записи не возвращаются. */
export function summarizeAiUsage(rows: readonly AiUsageRow[]): AiUsageSummary {
  const byKind = new Map<AiUsageKind, AiUsageEntry>();

  for (const row of rows) {
    const known = AI_ACTIONS[row.action];
    const kind = known?.kind ?? "other";
    const entry = byKind.get(kind) ?? { kind, runs: 0, failed: 0, costRub: 0 };

    entry.costRub += Number.isFinite(row.costRub) ? row.costRub : 0;

    if (known ? known.run : true) {
      entry.runs += row.count;

      if (row.outcome === "failed") {
        entry.failed += row.count;
      }
    }

    byKind.set(kind, entry);
  }

  const entries = AI_USAGE_KINDS.flatMap((kind) => {
    const entry = byKind.get(kind);

    return entry ? [entry] : [];
  });

  return {
    entries,
    totalRuns: entries.reduce((sum, entry) => sum + entry.runs, 0),
    totalCostRub: entries.reduce((sum, entry) => sum + entry.costRub, 0)
  };
}

/* ── Занятия ─────────────────────────────────────────────────────────────── */

type LiveLessonInput = {
  startsAt: Date | string | null;
  durationMinutes: number;
  status: string;
  finishedAt?: Date | string | null;
};

/** Сколько уроков открыто для работы прямо сейчас (с запасом до начала и после конца). */
export function countLiveLessons(lessons: readonly LiveLessonInput[], now: number) {
  return lessons.filter((lesson) => lesson.startsAt !== null && deriveLessonStatus(lesson, now) === "ACTIVE").length;
}
