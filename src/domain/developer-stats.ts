// Ported 1:1 from the site (lib/developer-stats.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]:
// - `formatRubAmount` groups digits by hand instead of `Intl.NumberFormat` (same strings for ru-RU / en-GB).
import { deriveLessonStatus, deriveScheduledLessonStatus } from "./lesson-status";
import { numberLevel } from "./number-level";

/*
 * Чистые подсчёты для панели разработчика и его статистики: бюджеты ИИ, расход по видам
 * задач, занятия по ведущим, занятия за период, номера банка по уровням. Данные читает
 * lib/developer-stats-data.ts; здесь только правила — без базы и сети (тесты
 * tests/developer-stats.test.ts).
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

/** Самый загруженный кошелёк — его показывает чип в шапке панели. */
export function mostLoadedAiBudget(budgets: readonly AiBudgetUsage[]): AiBudgetUsage | null {
  let worst: AiBudgetUsage | null = null;

  for (const budget of budgets) {
    if (!worst || aiBudgetPercent(budget.used, budget.limit) > aiBudgetPercent(worst.used, worst.limit)) {
      worst = budget;
    }
  }

  return worst;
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

export type StatsLesson = {
  teacherId: string | null;
  coTeacherIds: readonly string[];
  isOpen: boolean;
  startsAt: Date | string | null;
  durationMinutes: number;
  status: string;
  finishedAt?: Date | string | null;
};

export type LeaderLessonCounts = { total: number; finished: number; open: number };

/**
 * Занятия по ведущим. Занятие идёт в зачёт каждому ведущему — основному и соведущим.
 * «Проведено» считается по расписанию (время урока вышло или учитель завершил его раньше),
 * а не по метке FINISHED в базе: её ставит ленивое закрытие итогов и только в окне 48 часов,
 * поэтому по ней проведённые уроки оставались «запланированными».
 * `withoutLeader` — занятия, у которых нет ни одного ведущего из `knownLeaderIds`.
 */
export function countLessonsByLeader(
  lessons: readonly StatsLesson[],
  knownLeaderIds: ReadonlySet<string>,
  now: number
): { byLeader: Map<string, LeaderLessonCounts>; withoutLeader: number } {
  const byLeader = new Map<string, LeaderLessonCounts>();
  let withoutLeader = 0;

  for (const lesson of lessons) {
    const leaders = new Set(
      [...(lesson.teacherId ? [lesson.teacherId] : []), ...lesson.coTeacherIds].filter((id) => knownLeaderIds.has(id))
    );

    if (leaders.size === 0) {
      withoutLeader += 1;
      continue;
    }

    const finished = deriveScheduledLessonStatus(lesson, now) === "FINISHED";

    for (const leaderId of leaders) {
      const counts = byLeader.get(leaderId) ?? { total: 0, finished: 0, open: 0 };

      counts.total += 1;
      counts.finished += finished ? 1 : 0;
      counts.open += lesson.isOpen ? 1 : 0;
      byLeader.set(leaderId, counts);
    }
  }

  return { byLeader, withoutLeader };
}

/** Сколько уроков открыто для работы прямо сейчас (с запасом до начала и после конца). */
export function countLiveLessons(lessons: readonly Omit<StatsLesson, "teacherId" | "coTeacherIds" | "isOpen">[], now: number) {
  return lessons.filter((lesson) => lesson.startsAt !== null && deriveLessonStatus(lesson, now) === "ACTIVE").length;
}

export type LessonActivity = {
  /** Занятия периода, время которых уже вышло. */
  held: number;
  heldOpen: number;
  attendance: {
    /** Был и опоздал вместе. */
    attended: number;
    late: number;
    absent: number;
    excused: number;
    /** Доля пришедших среди тех, кто мог прийти; null — отметок нет. */
    percent: number | null;
  };
  items: {
    /** Номера с итогом урока. */
    total: number;
    solved: number;
    partial: number;
    notSolved: number;
    skipped: number;
    /** Доля решённых (в том числе после ошибок) среди номеров, до которых дошли; null — считать не из чего. */
    solvedPercent: number | null;
  };
};

/** Сводка занятий за период из счётчиков базы: проведено, посещаемость, итоги номеров. */
export function summarizeLessonActivity(input: {
  lessons: readonly Omit<StatsLesson, "teacherId" | "coTeacherIds">[];
  attendance: readonly { attendance: string; count: number }[];
  results: readonly { result: string | null; count: number }[];
  now: number;
}): LessonActivity {
  const heldLessons = input.lessons.filter((lesson) => deriveScheduledLessonStatus(lesson, input.now) === "FINISHED");
  const attendanceCount = (value: string) =>
    input.attendance.reduce((sum, row) => sum + (row.attendance === value ? row.count : 0), 0);
  const resultCount = (value: string) => input.results.reduce((sum, row) => sum + (row.result === value ? row.count : 0), 0);

  const late = attendanceCount("LATE");
  const attended = attendanceCount("PRESENT") + late;
  const absent = attendanceCount("ABSENT");
  const excused = attendanceCount("EXCUSED");
  const solved = resultCount("SOLVED");
  const partial = resultCount("PARTIAL");
  const notSolved = resultCount("NOT_SOLVED");
  const skipped = resultCount("SKIPPED");
  const reached = solved + partial + notSolved;

  return {
    held: heldLessons.length,
    heldOpen: heldLessons.filter((lesson) => lesson.isOpen).length,
    attendance: {
      attended,
      late,
      absent,
      excused,
      // Уважительная причина долю не портит — как в отчёте ученика (lib/attendance.ts).
      percent: attended + absent > 0 ? Math.round((attended / (attended + absent)) * 100) : null
    },
    items: {
      total: reached + skipped,
      solved,
      partial,
      notSolved,
      skipped,
      solvedPercent: reached > 0 ? Math.round(((solved + partial) / reached) * 100) : null
    }
  };
}

/* ── Банк номеров ────────────────────────────────────────────────────────── */

/** Номера банка по уровням сложности; `other` — код не шестизначный, уровень не определить. */
export function countNumbersByLevel(numbers: readonly string[]): { levels: { level: number; count: number }[]; other: number } {
  const counts = new Map<number, number>();
  let other = 0;

  for (const number of numbers) {
    const level = numberLevel(number);

    if (level === null) {
      other += 1;
    } else {
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
  }

  return {
    levels: [...counts].map(([level, count]) => ({ level, count })).sort((left, right) => left.level - right.level),
    other
  };
}
