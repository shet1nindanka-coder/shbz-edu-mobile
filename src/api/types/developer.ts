/**
 * Developer panel and journal (owner spec 07; AI budgets: 90-addendum-3).
 * Source: docs/spec/00-unified-contract.md §1.4.9.
 */
import type { SiteSettings } from "./entities";
import type { AuditCategory, IsoDateTime, UserRole } from "./primitives";

export type DeveloperPanelStats = {
  /** Homework checks + lesson submissions waiting in the check queue. */
  queueLength: number;
  /** Plan / homework-edit / portrait jobs waiting or running. */
  aiQueueLength: number;
  /** LESSON rows inside their open window (`deriveLessonStatus` = ACTIVE). */
  liveLessons: number;
  /** PENDING/CHECKING checks and lesson submissions older than 15 min. */
  staleChecks: number;
  /** Σ AuditLog.costRub of category AI over 24 h / 30 days. */
  aiCostDayRub: number;
  aiCostMonthRub: number;
  studentsCount: number;
  teachersCount: number;
  topicsCount: number;
  numbersCount: number;
  filesCount: number;
  filesSizeBytes: number;
  lastRetentionAt: IsoDateTime | null;
};

/** The four school-wide daily AI budgets (91-sync-developer C5). */
export type AiBudgetKey = "homeworkChecks" | "lessonChecks" | "plans" | "portraits";
export const AI_BUDGET_KEYS: readonly AiBudgetKey[] = ["homeworkChecks", "lessonChecks", "plans", "portraits"];

/** Limiter scopes of the budgets (identifier is always "global"). */
export type AiBudgetScope =
  /** limit: `SiteSettings.aiDailyLimit` */
  | "api:homework-checks:global"
  /** limit: `SiteSettings.lessonCheckDailyLimit` */
  | "api:lesson-checks:global"
  /** limit: `SiteSettings.aiPlanDailyLimit` (lesson plans, homework plans and AI edits of issued homework) */
  | "api:ai-plans:global"
  /** limit: `portraitDailyLimit(aiPlanDailyLimit)` = max(10, floor(aiPlanDailyLimit / 2)) */
  | "api:ai-portraits:global";

/** Real bucket state of one budget; fixed 24-hour window aligned to 00:00 UTC. */
export type AiBudgetUsage = { key: AiBudgetKey; scope: AiBudgetScope; limit: number; used: number; resetAt: IsoDateTime };

/** `GET /developer/panel`. */
export type DeveloperPanelData = {
  stats: DeveloperPanelStats;
  settings: SiteSettings;
  /** Recipients offered by the broadcast tab. */
  students: { id: string; name: string }[];
  /** Always four, in `AI_BUDGET_KEYS` order. */
  aiBudgets: AiBudgetUsage[];
};

export const PANEL_ACTIONS = ["test-ai", "run-retention", "reset-ai-budget", "unfreeze-checks", "flush-caches"] as const;
/** `{action}` of `POST /developer/actions/{action}` (path values). `reset-ai-budget` clears all four AI budgets. */
export type PanelAction = (typeof PANEL_ACTIONS)[number];

/** `ok` is DATA here: a failed panel action is a normal 200 with `ok: false`. `message` is localized. */
export type PanelActionResult = { ok: boolean; message: string };

/** `PUT /developer/settings` result (the server clamps the values it stores). */
export type SaveSettingsResult = PanelActionResult & { settings: SiteSettings };

/** `POST /developer/broadcast`. `title` 1..120, `body` ≤ 300; `recipientIds` is used when `toAll` is false. */
export type BroadcastRequest = { title: string; body?: string; toAll: boolean; recipientIds?: string[] };
/** `count` = recipients notified. */
export type BroadcastResult = PanelActionResult & { count?: number };

export type PlannerJournalMeta = {
  teacherNote: string | null;
  resultItems: string[];
  resultExtraItems: string[];
  resultSummary: string | null;
};

export type JournalEntry = {
  id: string;
  createdAt: IsoDateTime;
  category: AuditCategory;
  /** Dotted event name, e.g. "auth.login.failed", "progress.status". */
  action: string;
  /** Localized label of `action`, or null when the action has no template. */
  actionLabel: string | null;
  outcome: "ok" | "failed";
  actorId: string | null;
  actorName: string | null;
  actorRole: UserRole | null;
  targetType: string | null;
  targetLabel: string | null;
  /** "{student} · № {number} · {topic}" for `progress.status` rows, else null. */
  progressTarget: string | null;
  /** Rendered for `Accept-Language`; falls back to `targetLabel`. */
  summary: string | null;
  /** Present on `progress.status` rows — opens the progress-history widget. */
  progressRef: { studentId: string; homeworkNumberId: string } | null;
  meta: Record<string, unknown> | null;
  error: string | null;
  model: string | null;
  durationMs: number | null;
  clientIp: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Decimal as a string. */
  costRub: string | null;
  /** Rows with `meta.planKind`. */
  planner: PlannerJournalMeta | null;
};

/** Query of `GET /developer/journal` (and of the export). */
export type JournalQuery = {
  /** People search (≤ 100): name or surname. */
  q?: string;
  category?: AuditCategory;
  /** Actor id. */
  actor?: string;
  /** Legacy substring filter kept for links. */
  action?: string;
  outcome?: "failed";
  /** 0..365, default 7; 0 = all time. */
  days?: number;
  /** 50..500, default 50. */
  show?: number;
};

export type JournalFeed = {
  /** Newest first. */
  entries: JournalEntry[];
  total: number;
  show: number;
  nextShow: number | null;
  filters: {
    query: string | null;
    category: AuditCategory | null;
    actorId: string | null;
    actionQuery: string | null;
    onlyFailed: boolean;
    days: number;
  };
  /** For the «Кто: {name}» chip when `filters.actorId` is set. */
  actorName: string | null;
  retentionDays: number;
};

export type JournalExportFormat = "csv" | "json";

/** Panel sub-pages that open their own screen (`/developer/panel/{page}`). */
export type DeveloperPanelPage = "journal" | "statistics";
