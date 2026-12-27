/**
 * `DeveloperApi` on the mock store — the developer panel (status, service actions, broadcast, settings) and
 * the audit journal (docs/spec/07-developer-content.md §1.9 – §1.10, §3.13 – §3.14, §4.5 – §4.6;
 * 00 §1.4.9, §2.12; 90-addendum-3 §5 – §6, §10.2).
 *
 * The seven methods are developer-only (`403 developerRightsRequired` for a teacher or a student) and have
 * no rate limit on the site. A panel action that "fails" is a normal answer with `ok: false`: `ok` is data
 * here, and `message` is the audit template rendered for the request language. The December sync
 * (93-sync-developer C2, C3, §3.3.2): the server monitor (`getServerMonitor`, simulated by
 * `rules/server-monitor.ts`), the availability check and the Telegram test, the settings diff in the journal,
 * the titled broadcast row with its recipients, and the journal's sections. The sync of 23.12.2026 (95-sync-developer
 * C5, C6, §3.3.2; 96 R9, R32): a question before solution photos are deleted (data, not an error), the model of the
 * solution checks in the connection test, stuck checks without the queued ones, the video server.
 */
import type { DeveloperApi } from "@/api/client";
import type {
  AiBudgetScope,
  AiBudgetUsage,
  AuditCategory,
  AuditLog,
  BroadcastResult,
  DeveloperPanelStats,
  IsoDateTime,
  JournalEntry,
  JournalQuery,
  Locale,
  PanelAction,
  PanelActionResult,
  PhotoRetentionQuestion,
  ReasoningEffort,
  RetentionConfirmation,
  SiteSettings,
  UserRole,
} from "@/api/types";
import { AI_BUDGETS, AI_BUDGET_KEY_BY_SCOPE, AI_BUDGET_WINDOW_MS, LIMITS, PANEL_ACTIONS, REASONING_EFFORTS, aiBudgetLimit } from "@/api/types";
import { normalizeModelName } from "@/domain/ai-pricing";
import { auditNamesLabel } from "@/domain/audit-target";
import { auditActorNameFor, auditSummaryFor, renderAuditText, type AuditText } from "@/domain/audit-text";
import { sourcesLine } from "@/domain/availability-sources";
import { JOURNAL_EXPORT_MAX_ROWS, buildJournalCsv, buildJournalJson, journalExportFileName, plannerMetaOf, type JournalExportRow } from "@/domain/journal-export";
import { journalWhere, nextJournalShow, parseJournalFilters, parseJournalShow, type JournalFilters } from "@/domain/journal-query";
import { LESSON_CALLS_MODES, parseIdList } from "@/domain/lesson-call";
import { deriveLessonStatus } from "@/domain/lesson-status";
import { formatInZone } from "@/domain/dates";
import { format } from "@/lib/i18n";
import { DAY_MS, MINUTE_MS } from "@/domain/moscow-time";
import { isShorterPhotoRetention } from "@/domain/photo-retention";
import { DEVICE_ZONE } from "@/domain/time-zone";
import { diffSiteSettings, formatSettingChanges } from "@/domain/site-settings-diff";
import { matchesUserSearch } from "@/domain/student-list";

import type { MockContext } from "../context";
import { defaultSiteSettings } from "../fixtures/journal";
import { AVAILABILITY_CHECK_REF } from "../rules/jobs";
import { aiVendorMatches } from "../rules/legal";
import { AI_BUDGET_IDENTIFIER } from "../rules/rate-limit";
import { AVAILABILITY_NO_ANSWER, buildServerMonitorView, mockAvailabilityCheck, withManualCheck } from "../rules/server-monitor";

// ───────────────────────────── constants of the site ─────────────────────────────

/** `AUDIT_LOG_RETENTION_DAYS` default — the mock has no environment, so the default always applies. */
export const AUDIT_RETENTION_DAYS = 90;
/** `STALE_CHECK_UNFREEZE_MS` of `unfreezeChecksAction`. */
export const STALE_CHECK_UNFREEZE_MS = 15 * MINUTE_MS;
/** Raw error stored on a check the developer cleared (Russian on purpose: it is stored data, 07 §3.13). */
export const UNFROZEN_CHECK_ERROR = "Проверка снята разработчиком как зависшая. Запустите её заново.";
/** Order of `DeveloperPanelData.aiBudgets` (`AI_BUDGET_KEYS` order: always four items). The reset clears all four. */
const AI_BUDGET_SCOPES = Object.keys(AI_BUDGETS) as AiBudgetScope[];
/** The site's `aiActionPattern` for the cost tiles: every AuditLog row of category AI with a cost. */
const MONTH_MS = 30 * DAY_MS;
/** Latency the mocked model reports for the connection test. Deterministic: no randomness in the mock. */
export const MOCK_AI_PING_MS = 640;
/** Latency of the model of the solution checks in the same test. */
export const MOCK_CHECK_PING_MS = 520;
/** Latency of the shortlist model in the same test (a cheaper, faster model). */
export const MOCK_SHORTLIST_PING_MS = 410;

type Developer = { id: string; name: string; role: UserRole };

/** Job kind of the panel's manual availability check (`rules/jobs.ts`; one at a time for the whole site). */
const AVAILABILITY_JOB = "availabilityCheck";

// ───────────────────────────── settings (07 §4.5) ─────────────────────────────

type SettingRule =
  | { kind: "bool" }
  | { kind: "int"; min: number; max: number }
  | { kind: "float"; min: number; max: number }
  | { kind: "text"; maxLength: number }
  | { kind: "effort" }
  | { kind: "callsMode" }
  | { kind: "idList" };

const int = (min: number, max: number): SettingRule => ({ kind: "int", min, max });

/** `MAX_AI_CHECK_CONCURRENCY` of the site's `lib/site-settings.ts` (875fb96). */
const MAX_AI_CHECK_CONCURRENCY = 16;

/** The 29 keys with the site's ranges (`applySettingRows`). */
const SETTING_RULES: { [K in keyof SiteSettings]: SettingRule } = {
  aiEnabled: { kind: "bool" },
  aiModel: { kind: "text", maxLength: 100 },
  aiShortlistModel: { kind: "text", maxLength: 100 },
  aiReasoningEffort: { kind: "effort" },
  aiMinConfidence: { kind: "float", min: 0, max: 1 },
  aiDailyLimit: int(1, 100_000),
  aiPerStudentHourlyLimit: int(1, 1000),
  aiCheckConcurrency: int(1, MAX_AI_CHECK_CONCURRENCY),
  photoRetentionDays: int(0, 3650),
  maxPhotosPerAssignment: int(LIMITS.maxPhotosPerAssignment.min, LIMITS.maxPhotosPerAssignment.max),
  completedChecksKept: int(1, 500),
  lessonPlanEnabled: { kind: "bool" },
  lessonPlanShortlistSize: int(20, 150),
  lessonPlanMaxItems: int(5, 60),
  lessonPlanConcurrency: int(1, 10),
  aiPlanDailyLimit: int(1, 100_000),
  homeworkPlanEnabled: { kind: "bool" },
  homeworkPlanMaxItems: int(3, 60),
  homeworkPlanShortlistSize: int(20, 150),
  lessonCheckEnabled: { kind: "bool" },
  lessonCheckDailyLimit: int(1, 100_000),
  lessonCheckPerStudentHourlyLimit: int(1, 1000),
  lessonIdleWarnMinutes: int(1, 120),
  lessonIdleAlertMinutes: int(1, 240),
  loginHelpContact: { kind: "text", maxLength: 200 },
  aiCheckModel: { kind: "text", maxLength: 100 },
  aiCheckReasoningEffort: { kind: "effort" },
  lessonCallsMode: { kind: "callsMode" },
  lessonCallTeacherIds: { kind: "idList" },
};

const SETTING_KEYS = Object.keys(SETTING_RULES) as (keyof SiteSettings)[];

/** The site's `toFiniteNumber`: a blank string (and anything that is not a number) means "no value", not zero. */
function toFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** One value of the request, validated like `applySettingRows`; `fallback` is the default of the key. */
function parseSetting(rule: SettingRule, raw: unknown, fallback: SiteSettings[keyof SiteSettings]): SiteSettings[keyof SiteSettings] {
  switch (rule.kind) {
    case "bool":
      // The form sends "on" for a checked switch; the JSON body sends a real boolean.
      return raw === true || raw === "true" || raw === "on";
    case "int": {
      const value = toFiniteNumber(raw);
      return value === null ? fallback : Math.min(rule.max, Math.max(rule.min, Math.floor(value)));
    }
    case "float": {
      const value = toFiniteNumber(raw);
      return value === null ? fallback : Math.min(rule.max, Math.max(rule.min, value));
    }
    case "text":
      return typeof raw === "string" ? raw.trim().slice(0, rule.maxLength) : "";
    case "effort":
      return typeof raw === "string" && (REASONING_EFFORTS as readonly string[]).includes(raw) ? (raw as ReasoningEffort) : fallback;
    case "callsMode":
      return LESSON_CALLS_MODES.find((mode) => mode === raw) ?? fallback;
    case "idList":
      return typeof raw === "string" ? parseIdList(raw).join(",") : "";
  }
}

/**
 * The values the server stores for a `PUT /developer/settings` body. A key that is present is validated
 * with the site's rules — a blank or non-numeric number falls back to the DEFAULT of the key (not to the
 * value saved before), out-of-range numbers are clamped, texts are trimmed and cut.
 */
export function applySettingsPatch(current: SiteSettings, defaults: SiteSettings, values: unknown): SiteSettings {
  const input = values && typeof values === "object" && !Array.isArray(values) ? (values as Record<string, unknown>) : {};
  const next: Record<string, unknown> = { ...current };
  for (const key of SETTING_KEYS) {
    const raw = input[key];
    // SPEC-GAP: the site's form always posts all 29 fields; the mobile body is `Partial<SiteSettings>`
    // (00 §2.12), so a key that is absent keeps its stored value instead of being reset.
    if (raw === undefined) continue;
    next[key] = parseSetting(SETTING_RULES[key], raw, defaults[key]);
  }
  return next as unknown as SiteSettings;
}

/**
 * A body with none of the known keys is a broken request, not «reset everything»: the site refuses a form
 * without its fields (95-sync-developer C5).
 */
const hasSettingKey = (values: unknown): boolean =>
  typeof values === "object" && values !== null && !Array.isArray(values) && SETTING_KEYS.some((key) => (values as Record<string, unknown>)[key] !== undefined);

const asText = (value: unknown): string | undefined => (value === undefined || value === null ? undefined : String(value));

/** `costRub.toFixed(2)`, with a decimal comma for a Russian CSV; null without a cost. */
function costCell(costRub: string | null, decimalComma: boolean): string | null {
  if (costRub === null) return null;
  const value = Number(costRub);
  if (!Number.isFinite(value)) return null;
  const fixed = value.toFixed(2);
  return decimalComma ? fixed.replace(".", ",") : fixed;
}

const cloneMeta = (meta: Record<string, unknown> | null): Record<string, unknown> | null =>
  meta ? (JSON.parse(JSON.stringify(meta)) as Record<string, unknown>) : null;

/**
 * The mocked provider of the connection test: it serves the model families the site prices (`gpt-…`,
 * o-series) and answers 404 for any other name, so a mistyped model in Settings shows the failed result.
 */
const providerKnowsModel = (model: string): boolean => /^(gpt-|o\d)/.test(normalizeModelName(model));

/** `isReasoningModel` of the site's `lib/ai-chat.ts` — the parameter mode the ping reports in `meta`. */
function chatParamMode(model: string): "reasoning" | "classic" {
  const name = normalizeModelName(model);
  if (/^o\d/.test(name)) return "reasoning";
  const gpt = /^gpt-(\d+)/.exec(name);
  if (!gpt || Number(gpt[1]) < 5) return "classic";
  return /-chat(-|$)/.test(name) ? "classic" : "reasoning";
}

// ───────────────────────────── the member ─────────────────────────────

export function createDeveloper(ctx: MockContext): DeveloperApi {
  const { store, auth, q } = ctx;

  /** Result without a journal row: the template in the developer's language (`panelResult`). */
  const panelResult = (ok: boolean, text: AuditText): PanelActionResult => ({ ok, message: renderAuditText(text, ctx.locale()) });

  /**
   * The site's `reportAiVendorMismatch`: an error of the server in the journal, at most one in five minutes. Nothing of it is on the screen, and nobody
   * is its author: the site writes it down without a person, whoever has saved the settings.
   */
  const reportVendorMismatch = (): void => {
    const event = "legal.ai_vendor_mismatch";
    ctx.audit.throttled(`server.error:${event}`, 5 * MINUTE_MS, (suppressed) => {
      ctx.audit.write({
        category: "DATA",
        action: "server.error",
        outcome: "failed",
        actor: null,
        targetType: "Event",
        targetId: event,
        text: { key: "server.error", params: { title: "legal: ai vendor mismatch", event } },
        error: null,
        meta: { event, suppressed },
      });
    });
  };

  /** Writes the journal row and answers with the same template (`auditReturn`). */
  const auditReturn = (
    developer: Developer | null,
    action: string,
    ok: boolean,
    text: AuditText,
    options: { category?: AuditCategory; meta?: Record<string, unknown>; target?: { type: string; label: string | null } } = {},
  ): PanelActionResult => {
    ctx.audit.write({
      category: options.category ?? "DATA",
      action,
      outcome: ok ? "ok" : "failed",
      actor: developer,
      targetType: options.target?.type ?? null,
      targetLabel: options.target?.label ?? null,
      text,
      meta: options.meta ?? null,
    });
    return panelResult(ok, text);
  };

  // ── status tab ──

  /**
   * `internal.retentionLastRunAt`. The mock store has no internal settings, so the moment is read from the
   * journal: the newest successful `developer.retention_run` row (the action writes both at the same time).
   */
  const lastRetentionAt = (): IsoDateTime | null => {
    let latest: IsoDateTime | null = null;
    for (const row of store.auditLogs.filter((entry) => entry.action === "developer.retention_run" && entry.outcome === "ok")) {
      if (latest === null || row.createdAt > latest) latest = row.createdAt;
    }
    return latest;
  };

  /**
   * A check is stuck when it is older than 15 minutes AND nothing here works on it. One that still has its deferred
   * step waits in the queue, whatever its age (the site's `staleCheckWhere` skips what the process holds, 875fb96).
   */
  const isStuck = (row: { id: string; status: string }, startedAt: IsoDateTime, before: IsoDateTime): boolean =>
    (row.status === "PENDING" || row.status === "CHECKING") && startedAt < before && ctx.jobs.pending(row.id).length === 0;

  const panelStats = (): DeveloperPanelStats => {
    const now = ctx.now();
    const dayAgo = new Date(now - DAY_MS).toISOString();
    const monthAgo = new Date(now - MONTH_MS).toISOString();
    const staleBefore = new Date(now - STALE_CHECK_UNFREEZE_MS).toISOString();
    const files = store.files.all();
    // SPEC-GAP: both queues are in-memory on the site and have no stored counterpart. The mock counts the
    // rows whose deferred job is still queued: waiting (PENDING) checks of both kinds — the site's check
    // queue is shared by homework checks and lesson submissions — and every AI job not finished yet.
    const isQueued = (row: { id: string; status: string }) => row.status === "PENDING" && ctx.jobs.pending(row.id).length > 0;
    let aiCostDayRub = 0;
    let aiCostMonthRub = 0;
    for (const row of store.auditLogs.filter((entry) => entry.category === "AI" && entry.costRub !== null && entry.createdAt >= monthAgo)) {
      const cost = Number(row.costRub);
      if (!Number.isFinite(cost)) continue;
      aiCostMonthRub += cost;
      if (row.createdAt >= dayAgo) aiCostDayRub += cost;
    }
    const round = (value: number) => Math.round(value * 100) / 100;
    return {
      queueLength: store.homeworkChecks.count(isQueued) + store.submissions.count(isQueued),
      aiQueueLength: store.jobs.count((job) => job.kind === "planGeneration" || job.kind === "homeworkEdit" || job.kind === "studentPortrait"),
      liveLessons: store.lessons.count((lesson) => lesson.kind === "LESSON" && deriveLessonStatus(lesson, now) === "ACTIVE"),
      staleChecks:
        store.homeworkChecks.count((check) => isStuck(check, check.createdAt, staleBefore)) +
        store.submissions.count((submission) => isStuck(submission, submission.submittedAt, staleBefore)),
      aiCostDayRub: round(aiCostDayRub),
      aiCostMonthRub: round(aiCostMonthRub),
      studentsCount: store.users.by("role", "STUDENT").length,
      teachersCount: store.users.by("role", "TEACHER").length,
      topicsCount: store.topics.count(),
      numbersCount: store.numbers.count(),
      filesCount: files.length,
      filesSizeBytes: files.reduce((total, file) => total + file.size, 0),
      lastRetentionAt: lastRetentionAt(),
    };
  };

  /** The real buckets that decide a refusal (`getAiBudgets`): `used` is 0 once the window has passed. */
  const aiBudgets = (): AiBudgetUsage[] => {
    const buckets = ctx.limits.list();
    const resetAt = new Date(Math.floor(ctx.now() / AI_BUDGET_WINDOW_MS) * AI_BUDGET_WINDOW_MS + AI_BUDGET_WINDOW_MS).toISOString();
    return AI_BUDGET_SCOPES.map((scope) => {
      const bucket = buckets.find((row) => row.scope === scope && row.identifier === AI_BUDGET_IDENTIFIER && row.kind === "fixed");
      return { key: AI_BUDGET_KEY_BY_SCOPE[scope], scope, limit: aiBudgetLimit(scope, ctx.settings()), used: bucket?.hits ?? 0, resetAt };
    });
  };

  // ── service actions (07 §3.13) ──

  /** `pingModel`: the mocked provider answers every model it knows after a fixed delay, 404 for the rest. */
  type Ping =
    | { ok: true; elapsedMs: number; meta: Record<string, unknown> }
    | { ok: false; reason: string; failure: AuditText; meta: Record<string, unknown> };
  const pingModel = (model: string, elapsedMs: number): Ping => {
    if (providerKnowsModel(model)) return { ok: true, elapsedMs, meta: { model, elapsedMs, mode: chatParamMode(model) } };
    const status = 404;
    const rawBody = `{"error":{"message":"The model \`${model}\` does not exist"}}`;
    const reason = `HTTP ${status} ${rawBody.slice(0, 140)}`.trim();
    return { ok: false, reason, failure: { key: "developer.ai_ping_failed", params: { reason } }, meta: { model, status } };
  };

  const testAi = (developer: Developer): PanelActionResult => {
    const settings = ctx.settings();
    const model = settings.aiModel.trim();
    // The API key is not a setting; in the mock it counts as configured, so the switch and the model decide.
    // No journal row for this refusal.
    if (!settings.aiEnabled || !model) return panelResult(false, { key: "developer.ai_disabled" });

    const main = pingModel(model, MOCK_AI_PING_MS);
    if (!main.ok) return auditReturn(developer, "developer.ai_ping", false, main.failure, { category: "AI", meta: main.meta });

    // The solution checks and the first stage of the selection have models of their own: tested too, side by side, when
    // they are set and differ from the main one. A blank check model means the main one.
    const checkModel = settings.aiCheckModel.trim() || model;
    const shortlistModel = settings.aiShortlistModel.trim();
    const others = Array.from(new Set([checkModel, shortlistModel])).filter((name) => name && name !== model);
    if (others.length === 0) {
      return auditReturn(developer, "developer.ai_ping", true, { key: "developer.ai_ping", params: { model, elapsedMs: main.elapsedMs } }, { category: "AI", meta: main.meta });
    }

    const pings = others.map((name) => ({ name, ping: pingModel(name, name === checkModel ? MOCK_CHECK_PING_MS : MOCK_SHORTLIST_PING_MS) }));
    const meta = { main: main.meta, others: pings.map(({ ping }) => ping.meta) };
    const failed = pings.flatMap(({ name, ping }) => (ping.ok ? [] : [{ name, reason: ping.reason }]));
    // Without the check model no check works; without the shortlist model the selection falls back to the main one: the
    // first failure is the one to say.
    const failure = failed.find((entry) => entry.name === checkModel) ?? failed[0];
    if (failure) {
      const text: AuditText =
        failure.name === checkModel
          ? { key: "developer.ai_ping_check_failed", params: { model, elapsedMs: main.elapsedMs, checkModel, reason: failure.reason } }
          : { key: "developer.ai_ping_shortlist_failed", params: { model, elapsedMs: main.elapsedMs, shortlistModel, reason: failure.reason } };
      return auditReturn(developer, "developer.ai_ping", false, text, { category: "AI", meta });
    }

    const models = [`${model} — ${main.elapsedMs}`, ...pings.flatMap(({ name, ping }) => (ping.ok ? [`${name} — ${ping.elapsedMs}`] : []))].join(", ");
    return auditReturn(developer, "developer.ai_ping", true, { key: "developer.ai_ping_all", params: { models } }, { category: "AI", meta });
  };

  /**
   * `countExpiredHomeworkPhotos`: how many solution photos a clean-up with this term would delete. Files are counted,
   * not rows: one photo is attached to a homework and to its checks, and it stays while its newest use is younger
   * than the term.
   */
  const countExpiredPhotos = (days: number): number => {
    if (!(days > 0)) return 0;
    const newestUse = new Map<string, IsoDateTime>();
    const countUse = (fileId: string, at: IsoDateTime | undefined) => {
      if (at === undefined) return;
      const known = newestUse.get(fileId);
      if (known === undefined || at > known) newestUse.set(fileId, at);
    };
    for (const photo of store.homeworkPhotos.all()) countUse(photo.fileId, photo.createdAt);
    for (const photo of store.homeworkCheckPhotos.all()) countUse(photo.fileId, store.homeworkChecks.get(photo.checkId)?.createdAt);
    for (const photo of store.submissionPhotos.all()) countUse(photo.fileId, store.submissions.get(photo.submissionId)?.submittedAt);
    const cutoff = new Date(ctx.now() - days * DAY_MS).toISOString();
    let expired = 0;
    for (const at of newestUse.values()) if (at < cutoff) expired += 1;
    return expired;
  };

  /** Nothing has been done: the developer is asked first (data, not an error — 96 R32). */
  const retentionQuestion = (retention: PhotoRetentionQuestion): PanelActionResult => ({ ok: false, message: "", retention });

  /** `pruneExpiredHomeworkPhotos`: photo links older than `photoRetentionDays` go, then the files nothing uses. */
  const pruneExpiredPhotos = (): { submissionPhotos: number; checkPhotos: number; lessonPhotos: number; files: number } => {
    const total = { submissionPhotos: 0, checkPhotos: 0, lessonPhotos: 0, files: 0 };
    const retentionDays = ctx.settings().photoRetentionDays;
    // 0 = auto-delete is off.
    if (!(retentionDays > 0)) return total;
    const cutoff = new Date(ctx.now() - retentionDays * DAY_MS).toISOString();

    store.transaction(() => {
      const attached = store.homeworkPhotos.deleteWhere((photo) => photo.createdAt < cutoff);
      const snapshots = store.homeworkCheckPhotos.deleteWhere((photo) => {
        const check = store.homeworkChecks.get(photo.checkId);
        return check !== undefined && check.createdAt < cutoff;
      });
      const lesson = store.submissionPhotos.deleteWhere((photo) => {
        const submission = store.submissions.get(photo.submissionId);
        return submission !== undefined && submission.submittedAt < cutoff;
      });
      total.submissionPhotos = attached.length;
      total.checkPhotos = snapshots.length;
      total.lessonPhotos = lesson.length;
      const fileIds = new Set([...attached, ...snapshots, ...lesson].map((photo) => photo.fileId));
      for (const fileId of fileIds) {
        if (ctx.files.removeIfUnreferenced(fileId)) total.files += 1;
      }
    });
    return total;
  };

  const runRetention = (developer: Developer, confirmation?: RetentionConfirmation): PanelActionResult => {
    const days = ctx.settings().photoRetentionDays;
    const photos = countExpiredPhotos(days);
    // Deleted photos cannot be brought back: while there is something to delete the first call only asks.
    if (photos > 0 && confirmation?.confirmedRetentionDays !== days) return retentionQuestion({ photos, days, previousDays: null });

    const result = pruneExpiredPhotos();
    // Homework photos, their check snapshots and the photos of lesson solutions.
    return auditReturn(
      developer,
      "developer.retention_run",
      true,
      { key: "developer.retention_run", params: { photos: result.submissionPhotos + result.checkPhotos + result.lessonPhotos, files: result.files } },
      { meta: { ...result } },
    );
  };

  const resetAiBudget = (developer: Developer): PanelActionResult => {
    // All four daily budgets and every personal daily share (`resetAiBudgets`): whoever ran out of his own would wait
    // till morning otherwise. The per-student hourly buckets stay as they were.
    for (const scope of AI_BUDGET_SCOPES) ctx.limits.reset(scope, AI_BUDGET_IDENTIFIER);
    ctx.limits.resetPersonalShares();
    return auditReturn(developer, "developer.ai_budget_reset", true, { key: "developer.ai_budgets_reset" });
  };

  const unfreezeChecks = (developer: Developer): PanelActionResult => {
    // `failStaleChecks`: homework checks and lesson submissions share one queue and freeze the same way.
    const threshold = new Date(ctx.now() - STALE_CHECK_UNFREEZE_MS).toISOString();
    const checkedAt = ctx.nowIso();
    const { homework, lesson } = store.transaction(() => {
      const staleChecks = store.homeworkChecks.filter((check) => isStuck(check, check.createdAt, threshold));
      for (const check of staleChecks) {
        store.homeworkChecks.update(check.id, { status: "FAILED", activeSlot: null, error: UNFROZEN_CHECK_ERROR, checkedAt });
        // The check is terminal now (it had no deferred step left, or it would not be stuck). No budget slot is given
        // back — only the per-student stale sweep of the student routes refunds (90-addendum-3 §3).
        store.rowScripts.delete(check.id);
      }
      const staleSubmissions = store.submissions.filter((submission) => isStuck(submission, submission.submittedAt, threshold));
      // Through the one way to FAILED (96 R13): a resubmission after «не решил» goes back to the teacher, and a
      // solution that never reached the model gives its AI slots back.
      for (const submission of staleSubmissions) ctx.submissions.failSubmission(submission.id, UNFROZEN_CHECK_ERROR);
      return { homework: staleChecks.length, lesson: staleSubmissions.length };
    });
    const count = homework + lesson;
    return auditReturn(developer, "developer.checks_unfrozen", true, { key: "developer.checks_unfrozen", params: { count } }, { meta: { count, homework, lesson } });
  };

  const flushCaches = (developer: Developer): PanelActionResult =>
    // The mock has no caches: every read is computed from the store. Only the journal row remains.
    auditReturn(developer, "developer.caches_flushed", true, { key: "developer.caches_flushed" });

  /**
   * `testTelegramAction` (93-sync-developer §3.3.2): "not configured" answers without a journal row; otherwise
   * the control `telegramOutcome` decides after `telegramTestMs` on the mock clock.
   */
  const testTelegram = async (developer: Developer): Promise<PanelActionResult> => {
    if (!store.controls.telegramConfigured) return panelResult(false, { key: "developer.telegram_not_configured" });
    // The send takes a moment, so the button's spinner can be seen; with the simulated latency off (tests) it is
    // instant, like the upload progress of `content`.
    if (store.controls.latency.maxMs > 0) await ctx.clock.sleep(ctx.timings.telegramTestMs);
    const outcome = store.controls.telegramOutcome;
    const at = ctx.nowIso();
    if (outcome === "fail") {
      const reason = "timeout";
      store.patchMonitor({ telegram: { ...store.monitor.telegram, lastFailure: { at, error: reason } } });
      return auditReturn(developer, "developer.telegram_test", false, { key: "developer.telegram_test_failed", params: { reason } }, { meta: { error: reason } });
    }
    const route = outcome;
    store.patchMonitor({ telegram: { ...store.monitor.telegram, lastSuccess: { at, route } } });
    return auditReturn(developer, "developer.telegram_test", true, { key: `developer.telegram_test_${route}` }, { meta: { route } });
  };

  /**
   * The end of a manual availability check (`checkAvailabilityNowAction` after `runAvailabilityCheck`): what the two
   * sources of the control `availabilityOutcome` saw, judged together like the site's, stored as a manual check of the
   * monitor and written to the journal. Neither answered — UNKNOWN — is a failed row with the reason of each.
   */
  const finishAvailabilityCheck = (developer: Developer | null): PanelActionResult => {
    const now = ctx.now();
    const check = mockAvailabilityCheck(store.controls.availabilityOutcome, now, true);
    store.patchMonitor({ checks: withManualCheck(store.monitor, check, now) });
    if (check.status === "UNKNOWN") {
      return auditReturn(
        developer,
        "developer.availability_check",
        false,
        { key: "developer.availability_check_failed", params: { reason: check.error ?? AVAILABILITY_NO_ANSWER } },
        { meta: { status: check.status } },
      );
    }
    return auditReturn(
      developer,
      "developer.availability_check",
      check.status === "UP",
      {
        key: "developer.availability_check",
        params: {
          ok: check.okCount,
          total: check.totalCount,
          ruOk: check.ruOk,
          ruTotal: check.ruTotal,
          abroadOk: check.abroadOk,
          abroadTotal: check.abroadTotal,
        },
      },
      // [MOBILE] `reportUrl` is always null: the app never talks to check-host or Globalping.
      { meta: { status: check.status, reportUrl: check.reportUrl, sources: sourcesLine(check.sources) } },
    );
  };

  /** Results of checks a later call's job run finished while their own call was still waiting (see below). */
  const finishedChecks = new Map<string, PanelActionResult>();
  // A check whose call is gone (the app was closed while it ran) still ends at its due time, with its row.
  ctx.jobs.handle(AVAILABILITY_JOB, (job) => {
    const actorId = typeof job.payload.actorId === "string" ? job.payload.actorId : null;
    const actor = actorId ? (q.user(actorId) ?? null) : null;
    finishedChecks.set(job.id, finishAvailabilityCheck(actor));
  });

  /**
   * `checkAvailabilityNowAction` (93-sync-developer §3.3.2): switched off and «already running» answer without a
   * journal row; otherwise the check takes `availabilityCheckMs` on the mock clock (the site's ~30 s, shortened).
   * The running check is an `availabilityCheck` job — the «busy» marker of every other call. With the simulated
   * latency off (tests) it ends at once, like the Telegram test.
   */
  const checkAvailability = async (developer: Developer): Promise<PanelActionResult> => {
    if (!store.controls.availabilityEnabled) return panelResult(false, { key: "developer.availability_disabled" });
    if (ctx.jobs.pending(AVAILABILITY_CHECK_REF, AVAILABILITY_JOB).length > 0) {
      return panelResult(false, { key: "developer.availability_busy" });
    }
    const job = ctx.jobs.schedule(AVAILABILITY_JOB, AVAILABILITY_CHECK_REF, ctx.timings.availabilityCheckMs, { actorId: developer.id });
    if (store.controls.latency.maxMs > 0) await ctx.clock.sleep(ctx.timings.availabilityCheckMs);
    // Another call may have run the due job meanwhile (every call runs due jobs first): its result is this one.
    const finished = finishedChecks.get(job.id);
    if (finished) {
      finishedChecks.delete(job.id);
      return finished;
    }
    ctx.jobs.cancel(AVAILABILITY_CHECK_REF, AVAILABILITY_JOB);
    return finishAvailabilityCheck(developer);
  };

  const ACTIONS: Record<PanelAction, (developer: Developer, confirmation?: RetentionConfirmation) => PanelActionResult | Promise<PanelActionResult>> = {
    "test-ai": testAi,
    "run-retention": runRetention,
    "reset-ai-budget": resetAiBudget,
    "unfreeze-checks": unfreezeChecks,
    "flush-caches": flushCaches,
    "check-availability": checkAvailability,
    "test-telegram": testTelegram,
  };

  // ── journal ──

  const toJournalEntry = (row: AuditLog, locale: Locale, actionLabels: Record<string, string>): JournalEntry => {
    const isProgress = row.action === "progress.status";
    // The bold line of a `progress.status` row exists only while its history event still does.
    const event = isProgress && row.targetId ? store.progressEvents.get(row.targetId) : undefined;
    const student = event ? q.user(event.studentId) : undefined;
    const number = event ? q.number(event.homeworkNumberId) : undefined;
    const topic = number ? q.topic(number.topicId) : undefined;
    const progressTarget =
      student && number && topic ? `${student.name} · ${format(ctx.dict().common.numberSign, { n: number.number })} · ${topic.title}` : null;

    let progressRef: JournalEntry["progressRef"] = null;
    if (isProgress) {
      const studentId = row.meta?.studentId;
      const homeworkNumberId = row.meta?.homeworkNumberId;
      if (typeof studentId === "string" && typeof homeworkNumberId === "string") {
        progressRef = { studentId, homeworkNumberId };
      } else if (event) {
        // SPEC-GAP: the site reads the pair from `meta` only. A row whose meta lacks it (written before
        // the ids were stored there) but whose history event still exists opens the same widget here.
        progressRef = { studentId: event.studentId, homeworkNumberId: event.homeworkNumberId };
      }
    }

    return {
      id: row.id,
      createdAt: row.createdAt,
      category: row.category,
      action: row.action,
      actionLabel: Object.prototype.hasOwnProperty.call(actionLabels, row.action) ? (actionLabels[row.action] ?? null) : null,
      outcome: row.outcome,
      actorId: row.actorId,
      // System actors («Автопроверка») are stored as a Russian snapshot and shown in the UI language.
      actorName: auditActorNameFor(row.actorName, locale),
      actorRole: row.actorRole,
      targetType: row.targetType,
      targetLabel: row.targetLabel,
      progressTarget,
      // The rendered text only: the client joins the target in (`journalSubline`, 93-sync-developer R6).
      summary: auditSummaryFor(row, locale),
      progressRef,
      meta: cloneMeta(row.meta),
      error: row.error,
      model: row.model,
      durationMs: row.durationMs,
      clientIp: row.clientIp,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      costRub: row.costRub,
      planner: plannerMetaOf(row.meta),
    };
  };

  /** The same parsing as the page: the query arrives as strings in the address on the site. */
  const journalParams = (query: JournalQuery | undefined) => ({
    q: asText(query?.q),
    // The wire form is `section=a,b`; an array of the client arrives joined the same way.
    section: Array.isArray(query?.section) ? query.section.join(",") : asText(query?.section),
    category: asText(query?.category),
    actor: asText(query?.actor),
    action: asText(query?.action),
    outcome: asText(query?.outcome),
    days: asText(query?.days),
  });

  /** `journalWhere` over the store, newest first (rows of the same instant in reverse order of writing). */
  const matchingRows = (filters: JournalFilters) => {
    // `resolveUserSearchIds`: accounts whose name or login fits the search.
    const matchedUserIds = filters.query ? store.users.filter((user) => matchesUserSearch(user, filters.query ?? "")).map((user) => user.id) : [];
    const where = journalWhere(filters, ctx.now(), matchedUserIds);
    return store.auditLogs
      .all()
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => where({ ...row, summary: row.summary ?? null }))
      .sort((left, right) => right.row.createdAt.localeCompare(left.row.createdAt) || right.index - left.index);
  };

  return {
    async getServerMonitor() {
      auth.requireDeveloper();
      return buildServerMonitorView({
        now: ctx.now(),
        monitor: store.monitor,
        availabilityEnabled: store.controls.availabilityEnabled,
        telegramConfigured: store.controls.telegramConfigured,
        videoServer: store.controls.videoServer,
        calls: ctx.lessonCalls.running(),
      });
    },

    async getPanel() {
      auth.requireDeveloper();
      return {
        stats: panelStats(),
        settings: { ...ctx.settings() },
        // Recipients of the broadcast tab: every student, by name.
        students: q.allStudents().map((student) => ({ id: student.id, name: student.name, login: student.email })),
        teachers: store.users
          .by("role", "TEACHER")
          .sort((left, right) => left.name.localeCompare(right.name, "ru"))
          .map((teacher) => ({ id: teacher.id, name: teacher.name })),
        // The video server of the site's environment; in the mock a switch of the Demo data screen (96 R9).
        callsConfigured: store.controls.videoServer !== "off",
        aiBudgets: aiBudgets(),
      };
    },

    async saveSettings(values, confirmation) {
      const developer = auth.requireDeveloper();
      if (!hasSettingKey(values)) return { ...panelResult(false, { key: "developer.settings_failed" }), settings: { ...ctx.settings() } };
      // "The default of the key" is the env default on the site; the mock's environment is the seeded defaults.
      const before = { ...ctx.settings() };
      const next = applySettingsPatch(before, defaultSiteSettings(), values);
      // A shorter term deletes solution photos for good, and a slip in the field («36» for «365») is easy to miss:
      // first the question with the number of photos, then the save with the term the developer confirmed.
      const days = next.photoRetentionDays;
      if (values.photoRetentionDays !== undefined && isShorterPhotoRetention(before.photoRetentionDays, days) && confirmation?.confirmedRetentionDays !== days) {
        return { ...retentionQuestion({ photos: countExpiredPhotos(days), days, previousDays: before.photoRetentionDays }), settings: before };
      }
      // Saving always writes all 29 keys. `500 saveFailed` (a missing `SiteSetting` table) cannot happen here.
      store.patchSettings(next);
      // The journal row says what changed («aiModel: a → b»); the developer gets the panel's usual answer.
      const changes = diffSiteSettings<Record<string, unknown>>({ ...before }, { ...next });
      ctx.audit.write({
        category: "DATA",
        action: "developer.settings_saved",
        outcome: "ok",
        actor: developer,
        text: changes.length > 0 ? { key: "developer.settings_changed", params: { changes: formatSettingChanges(changes) } } : { key: "developer.settings_unchanged" },
        meta: { changes },
      });
      // The policy and the consent name the vendor of the models: another one is saved, and the journal gets the site's error row (100 R25).
      if (!aiVendorMatches(next)) reportVendorMismatch();
      const result = panelResult(true, { key: "developer.settings_saved" });
      // The clamped values, so the form can show what was really stored.
      return { ...result, settings: { ...ctx.settings() } };
    },

    async runAction(action, confirmation) {
      const developer = auth.requireDeveloper();
      // SPEC-GAP: the contract lists no error for an unknown `{action}` path value; the generic 400 is used.
      if (!ctx.validate.oneOf(action, PANEL_ACTIONS)) throw ctx.errors.invalidData();
      return ACTIONS[action](developer, confirmation);
    },

    async broadcast(input) {
      const developer = auth.requireDeveloper();
      const title = ctx.validate.clip(input?.title, LIMITS.broadcast.titleMaxLength);
      const body = ctx.validate.clip(input?.body, LIMITS.broadcast.bodyMaxLength);
      const toAll = input?.toAll === true;
      const selectedIds = ctx.validate.ids(input?.recipientIds);

      // No journal row for a refused form.
      if (title.length < LIMITS.broadcast.titleMinLength || (!toAll && selectedIds.length === 0)) {
        return panelResult(false, { key: "developer.broadcast_invalid" });
      }

      // Students only: ids of teachers, developers and unknown ids are dropped silently.
      const selected = new Set(selectedIds);
      const recipients = q.allStudents().filter((student) => toAll || selected.has(student.id));
      for (const student of recipients) {
        // Free text, stored and shown as typed (no params → never translated); no link, no realtime push.
        ctx.notify.create({ userId: student.id, type: "broadcast", title, body: body || null, href: null });
      }

      const count = recipients.length;
      const sent = auditReturn(
        developer,
        "developer.broadcast_sent",
        true,
        { key: "developer.broadcast_sent_titled", params: { count, title } },
        {
          meta: { recipients: count, toAll, title },
          // Who got it is the row's target, so the journal's people search finds it (QA 10.12.2026); a send to
          // everyone carries no list of names — the text already has the number.
          target: toAll ? undefined : { type: "User", label: auditNamesLabel(recipients.map((student) => student.name)) },
        },
      );
      const result: BroadcastResult = { ...sent, count };
      return result;
    },

    async getJournal(query) {
      auth.requireDeveloper();
      const locale = ctx.locale();
      const filters = parseJournalFilters(journalParams(query));
      const show = parseJournalShow(asText(query?.show));
      const rows = matchingRows(filters);

      const total = rows.length;
      const actionLabels = ctx.dict().planner.journal.actions;
      const entries = rows.slice(0, show).map(({ row }) => toJournalEntry(row, locale, actionLabels));
      // The «Кто: {name}» chip: the account's name, else the snapshot of a shown row, else «…».
      const actorName = filters.actorId
        ? (q.user(filters.actorId)?.name ?? entries.find((entry) => entry.actorId === filters.actorId)?.actorName ?? "…")
        : null;

      return {
        entries,
        total,
        show,
        nextShow: nextJournalShow(show, total),
        filters,
        actorName,
        retentionDays: AUDIT_RETENTION_DAYS,
      };
    },

    async exportJournal(query, format) {
      auth.requireDeveloper();
      ctx.limits.enforce("journal-export");
      const locale = ctx.locale();
      const kind = format === "json" ? "json" : "csv";
      const filters = parseJournalFilters(journalParams(query));
      const rows = matchingRows(filters).slice(0, JOURNAL_EXPORT_MAX_ROWS);
      const t = ctx.dict().planner.journal;
      const categoryLabels: Record<string, string> = t.categories;
      const roleLabels: Record<string, string> = t.roles;
      const exportRows: JournalExportRow[] = rows.map(({ row }) => ({
        id: row.id,
        createdAt: new Date(row.createdAt),
        // SPEC-GAP: the site formats in the reader's cookie zone; the mock uses the device zone (R20).
        when: formatInZone(row.createdAt, "dateTime", locale, DEVICE_ZONE) ?? row.createdAt,
        actorName: auditActorNameFor(row.actorName, locale),
        actorRole: row.actorRole ? (roleLabels[row.actorRole] ?? row.actorRole) : null,
        category: categoryLabels[row.category] ?? row.category,
        actionLabel: t.actions[row.action] ?? row.action,
        action: row.action,
        outcome: row.outcome === "failed" ? t.export.outcomeFailed : t.export.outcomeOk,
        targetLabel: row.targetLabel,
        summary: auditSummaryFor(row, locale),
        model: row.model,
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
        // Russian Excel reads «1.05» as the 1st of May: a decimal comma in a Russian CSV.
        costRub: costCell(row.costRub, kind === "csv" && locale === "ru"),
        durationMs: row.durationMs,
        error: row.error,
        clientIp: row.clientIp,
        meta: cloneMeta(row.meta),
      }));
      const body = kind === "json" ? buildJournalJson(exportRows) : buildJournalCsv(exportRows, t.export.headers);
      const mimeType = kind === "json" ? "application/json" : "text/csv";
      // SPEC-GAP: the mock cannot write bytes (the device layer owns them), so the generated text travels as a
      // `data:` URI; an HttpApiClient would download the server's file into the cache instead.
      return { uri: `data:${mimeType};charset=utf-8,${encodeURIComponent(body)}`, fileName: journalExportFileName(kind, new Date(ctx.now())) };
    },
  };
}
