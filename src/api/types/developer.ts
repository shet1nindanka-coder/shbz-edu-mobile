/**
 * Developer panel and journal (owner spec 07; AI budgets: 90-addendum-3).
 * Source: docs/spec/00-unified-contract.md §1.4.9; changed by 93-sync-developer.md §3.1.2, 94 R23 / R24 and
 * 95-sync-developer.md §3.1.3.
 * The server monitor of the «Статус» tab lives in `./server-monitor`.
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
  /** Recipients offered by the broadcast tab; the login tells namesakes apart. */
  students: { id: string; name: string; login: string }[];
  /** By name — «У выбранных учителей» of the video-call setting. */
  teachers: { id: string; name: string }[];
  /** The backend has a video server. */
  callsConfigured: boolean;
  /** Always four, in `AI_BUDGET_KEYS` order. */
  aiBudgets: AiBudgetUsage[];
};

export const PANEL_ACTIONS = [
  "test-ai", "run-retention", "reset-ai-budget", "unfreeze-checks", "flush-caches",
  "check-availability", "test-telegram",
] as const;
/**
 * `{action}` of `POST /developer/actions/{action}` (path values). `reset-ai-budget` clears all four AI budgets;
 * `check-availability` runs the external availability check now; `test-telegram` sends a test alert (the mock
 * simulates both, 94 R24).
 */
export type PanelAction = (typeof PANEL_ACTIONS)[number];

/** The question before solution photos are deleted; `previousDays` null — the clean-up is started now. */
export type PhotoRetentionQuestion = { photos: number; days: number; previousDays: number | null };
/** The term the person has just confirmed: the second call of the same operation. */
export type RetentionConfirmation = { confirmedRetentionDays?: number };

/**
 * `ok` is DATA here: a failed panel action is a normal 200 with `ok: false`. `message` is localized.
 * With `retention` nothing has been done (`ok: false`, `message: ""`): ask, then call again with the term.
 */
export type PanelActionResult = { ok: boolean; message: string; retention?: PhotoRetentionQuestion };

/** `PUT /developer/settings` result (the server clamps the values it stores). With `retention`, `settings` = the stored values, unchanged. */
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
  /** The rendered summary for `Accept-Language` only — no fallback to `targetLabel` (the client: `journalSubline`). */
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

/** Sections of the journal filter, site order (`lib/journal-query.ts`). The section of an entry is derived on the client (`journalSectionOf`). */
export const JOURNAL_SECTIONS = ["homework", "lessons", "progress", "students", "accounts", "bank", "ai", "panel", "errors"] as const;
export type JournalSection = (typeof JOURNAL_SECTIONS)[number];

/** `failed` — everything that did not work out; `broken` — «Только сбои сайта» (`brokenWhere`, 99 §4). */
export type JournalOutcome = "failed" | "broken";

/** Query of `GET /developer/journal` (and of the export). */
export type JournalQuery = {
  /** People search (≤ 100): name or surname. */
  q?: string;
  /** OR of sections; wire `section=a,b`; [] / absent = all. */
  section?: JournalSection[];
  /** Legacy (`?category=` of old links); still applied. */
  category?: AuditCategory;
  /** Actor id. */
  actor?: string;
  /** Legacy substring filter kept for links. */
  action?: string;
  outcome?: JournalOutcome;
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
    /** The applied sections (parsed, site order); [] = all. */
    sections: JournalSection[];
    /** Legacy. */
    category: AuditCategory | null;
    actorId: string | null;
    actionQuery: string | null;
    outcome: JournalOutcome | null;
    days: number;
  };
  /** For the «Кто: {name}» chip when `filters.actorId` is set. */
  actorName: string | null;
  retentionDays: number;
};

export type JournalExportFormat = "csv" | "json";

/** Pages of the developer panel switched through the header title: the panel itself, `/developer/panel/{page}`. */
export type DeveloperPanelPage = "panel" | "journal" | "statistics";
