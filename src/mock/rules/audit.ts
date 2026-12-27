/**
 * Audit journal writer — the mock `writeAuditLog` (docs/spec/09-data-i18n-math.md §1.4, §2.12). A row keeps
 * a Russian snapshot in `summary` and `{ key, params }` in `meta.i18n`, so the journal renders in the UI
 * language. Never pass personal data (parent-call comments, notes, solution content) into a journal row.
 *
 * Two helpers of the site's `lib/audit.ts` / `lib/audit-throttle.ts` (94 R17; 93-sync-developer §3.3.5):
 * - `write({ …, merge })` is `writeOrMergeAuditLog`: a row of the same actor, action and target written within
 *   `merge.windowMs` is updated in place (text, meta, outcome, time) instead of adding a new one — attendance
 *   chips toggled in a row (2 min), the AI profile saved as it is typed (10 min).
 * - `throttled(key, cooldownMs, write)` is `takeAuditSlot`: the same event is written at most once per cooldown;
 *   the repeats in between are counted and handed to the next write (`meta.suppressed`).
 * No member writes its own merge or throttle.
 *
 * Two rows of the site's `lib/audit-events.ts` that several members write go through here as well:
 * `aiRefused` (`auditAiRefusal`: an AI task not started — budget or queue; throttled 10 min per kind + reason) and
 * `planFailed` (`auditPlanError`: a lesson / homework pick ended with an error the teacher sees).
 */
import type { AuditCategory, AuditLog, UserRole } from "@/api/types";
import { createAuditThrottle, takeAuditSlot, type AuditThrottle } from "@/domain/audit-throttle";
import { MINUTE_MS } from "@/domain/moscow-time";
import { planErrorCodeOf } from "@/domain/plan-error";
import { renderAuditText, resolveAuditText, withAuditText, type AuditText, type AuditTextParams } from "@/domain/audit-text";
import { clippedText } from "@/domain/storable";
import { SCHOOL_ZONE } from "@/domain/time-zone";

import { MOCK_CLIENT_IP } from "../controls";
import type { MockUser } from "../store/schema";
import type { MockCore } from "./core";

export type AuditInput = {
  category: AuditCategory;
  /** Dotted action name = key of `dict.audit.templates` (e.g. `"auth.login"`, `"student.created"`). */
  action: string;
  outcome?: "ok" | "failed";
  /** The acting user; omit for a system action and pass `actorName` (a Russian snapshot such as «Автопроверка»). */
  actor?: Pick<MockUser, "id" | "name" | "role"> | null;
  actorName?: string | null;
  actorRole?: UserRole | null;
  targetType?: string | null;
  targetId?: string | null;
  targetLabel?: string | null;
  /** Template key + params: produces the Russian `summary` and `meta.i18n`. */
  text?: AuditText;
  /** A ready Russian summary, when there is no template. */
  summary?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  costRub?: string | null;
  durationMs?: number | null;
  /** Raw error text (≤ 500 chars are kept). */
  error?: string | null;
  meta?: Record<string, unknown> | null;
};

/**
 * Merge a write into the newest row of the same actor (`actorId`), action and target (`targetId`) created within
 * `windowMs` — the site's `writeOrMergeAuditLog` options. `mergeParams` gets the previous row's text params and
 * the new ones (e.g. to keep «было» from the first save of a series). Applies only to a write with an actor id,
 * a target id and a `text`; otherwise a new row is written.
 */
export type AuditMerge = {
  windowMs: number;
  mergeParams?: (previous: AuditTextParams, next: AuditTextParams) => AuditTextParams;
};

/** `AiRefusalKind` of the site: which AI task was not started. */
export type AiRefusalKind = "homeworkChecks" | "lessonChecks" | "plans" | "portraits";
/** `AiRefusalReason` of the site. */
export type AiRefusalReason = "budgetExhausted" | "queueFull";
/** `AI_REFUSAL_COOLDOWN_MS`: one `ai.refused` row per kind + reason in 10 minutes; the repeats go to `meta.suppressed`. */
export const AI_REFUSAL_COOLDOWN_MS = 10 * MINUTE_MS;

type AuditActorInput = Pick<MockUser, "id" | "name" | "role"> | null | undefined;

export interface MockAudit {
  /**
   * Appends a journal row and returns it — or, with `merge`, updates the matching recent row and returns it.
   * Best effort on the site; in the mock it always succeeds.
   */
  write(input: AuditInput & { merge?: AuditMerge }): AuditLog;
  /**
   * Runs `write` unless the same `key` was written less than `cooldownMs` ago (mock time). Returns whether it
   * ran. `write` receives how many repeats were swallowed since the last write — put it into `meta.suppressed`.
   * The state lives in memory (one process on the site) and is cleared with the dataset (`resetThrottle`).
   */
  throttled(key: string, cooldownMs: number, write: (suppressed: number) => void): boolean;
  /** Forgets the throttle state (after a reset of the dataset). */
  resetThrottle(): void;
  /**
   * `auditAiRefusal`: the row `ai.refused` (category AI, failed) for an AI task that was not started, throttled
   * per kind + reason. `actor` = the requester (`ctx.auth.currentUser()`); `meta` = e.g. `{ count, limit }`.
   */
  aiRefused(kind: AiRefusalKind, reason: AiRefusalReason, actor: AuditActorInput, meta?: Record<string, unknown>): void;
  /**
   * `auditPlanError`: the row `ai.plan_failed` for a participant whose pick ended with `planError`. Not written for
   * the code `failed` (the model call already has its own row) nor for a participant that no longer exists.
   */
  planFailed(participantId: string, planError: string, kind: "lesson" | "homework", actor?: AuditActorInput): void;
}

/** The site's `clip`: trimmed, empty → null, longer than `max` → cut with «…». */
function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

const SUMMARY_MAX = 300;
const ERROR_MAX = 500;

export function createAudit(core: MockCore): MockAudit {
  const { store } = core;
  let throttle: AuditThrottle = createAuditThrottle();

  // The stored snapshot is Russian in the school's zone, like the site's server-rendered summary.
  const summaryOf = (text: AuditText) => clip(renderAuditText(text, "ru", SCHOOL_ZONE), SUMMARY_MAX);

  const insert = (input: AuditInput): AuditLog => {
    const meta = input.text ? (withAuditText(input.meta ?? null, input.text) as Record<string, unknown>) : (input.meta ?? null);
    return store.auditLogs.insert({
      id: store.nextId("aud"),
      createdAt: core.nowIso(),
      category: input.category,
      action: input.action.trim(),
      outcome: input.outcome ?? "ok",
      actorId: input.actor?.id ?? null,
      actorName: input.actor?.name ?? input.actorName ?? null,
      actorRole: input.actor?.role ?? input.actorRole ?? null,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel ?? null,
      summary: input.summary !== undefined && input.summary !== null ? clip(input.summary, SUMMARY_MAX) : input.text ? summaryOf(input.text) : null,
      model: input.model ?? null,
      inputTokens: input.inputTokens ?? null,
      outputTokens: input.outputTokens ?? null,
      costRub: input.costRub ?? null,
      durationMs: input.durationMs ?? null,
      error: input.error ? clippedText(input.error, ERROR_MAX) : null,
      meta,
      clientIp: MOCK_CLIENT_IP,
    });
  };

  /** The newest row of the same actor, action and target within the window (`createdAt ≥ now − windowMs`). */
  const mergeTarget = (input: AuditInput, actorId: string, targetId: string, windowMs: number): AuditLog | undefined => {
    const since = new Date(core.now() - windowMs).toISOString();
    const action = input.action.trim();
    let newest: AuditLog | undefined;
    for (const row of store.auditLogs.all()) {
      if (row.action !== action || row.actorId !== actorId || row.targetId !== targetId || row.createdAt < since) continue;
      if (!newest || row.createdAt >= newest.createdAt) newest = row;
    }
    return newest;
  };

  const audit: MockAudit = {
    write(input) {
      const { merge, ...entry } = input;
      const actorId = entry.actor?.id ?? null;
      if (merge && actorId && entry.targetId && entry.text) {
        const previous = mergeTarget(entry, actorId, entry.targetId, merge.windowMs);
        if (previous) {
          const previousParams = resolveAuditText(previous.meta)?.params ?? {};
          const nextParams = entry.text.params ?? {};
          const text: AuditText = { key: entry.text.key, params: merge.mergeParams ? merge.mergeParams(previousParams, nextParams) : nextParams };
          return store.auditLogs.update(previous.id, {
            createdAt: core.nowIso(),
            outcome: entry.outcome ?? "ok",
            summary: summaryOf(text),
            meta: (withAuditText(entry.meta ?? null, text) as Record<string, unknown> | null) ?? null,
          });
        }
      }
      return insert(entry);
    },
    throttled(key, cooldownMs, write) {
      const decision = takeAuditSlot(throttle, key, core.now(), cooldownMs);
      if (!decision.write) return false;
      write(decision.suppressed);
      return true;
    },
    resetThrottle() {
      throttle = createAuditThrottle();
    },
    aiRefused(kind, reason, actor, meta = {}) {
      audit.throttled(`ai.refused:${kind}:${reason}`, AI_REFUSAL_COOLDOWN_MS, (suppressed) => {
        audit.write({
          category: "AI",
          action: "ai.refused",
          outcome: "failed",
          actor: actor ?? null,
          text: { key: "ai.refused", params: { kind, reason } },
          meta: { kind, reason, suppressed, ...meta },
        });
      });
    },
    planFailed(participantId, planError, kind, actor) {
      const code = planErrorCodeOf(planError);
      if (code === "failed") return;
      const participant = store.participants.get(participantId);
      const student = participant ? store.users.get(participant.studentId) : undefined;
      // The participant left with its lesson: nobody to write about.
      if (!participant || !student) return;
      const reason = code ?? planError;
      audit.write({
        category: "AI",
        action: "ai.plan_failed",
        outcome: "failed",
        actor: actor ?? null,
        targetType: "LessonParticipant",
        targetId: participantId,
        targetLabel: student.name,
        text: { key: "ai.plan_failed", params: { name: student.name, reason } },
        meta: { kind, lessonId: participant.lessonId, studentId: participant.studentId, reason },
      });
    },
  };
  return audit;
}
