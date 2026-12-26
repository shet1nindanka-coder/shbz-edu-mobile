/**
 * What the query cache may keep on disk (pure rules, unit-tested).
 *
 * The persisted cache is what makes already-opened theory, statements and homework lists readable without
 * a connection. It is NOT a place for everything:
 * - personal data (parent-call comments, 06 §1.4) and developer tooling (journal, panel, accounts) never
 *   leave memory;
 * - polled, short-lived states (check progress, live lesson state, plan status, who is in a video call) would
 *   only restore stale spinners and people;
 * - queries that have nothing to show are not worth restoring. One whose LAST read has met no server still has what the read before it
 *   brought, and that is worth the most just then (`isWorthKeeping`).
 */
import type { ApiMember } from "@/api/client";

import { isPassingFailure } from "./background-retry";

/** Lifetime of the persisted cache on disk; older snapshots are dropped at start. */
export const PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Unused queries stay in memory this long (so a restored query survives until its screen opens). */
export const QUERY_GC_TIME_MS = 24 * 60 * 60 * 1000;

/** Data younger than this is shown without a refetch on mount. */
export const QUERY_STALE_TIME_MS = 15_000;

/** Bump to discard every persisted cache written by an older build (shape changes of responses). */
export const PERSIST_BUSTER = "shbz-query-v4";

export const PERSIST_STORAGE_KEY = "shbz-query-cache";

/**
 * Size budget of the persisted cache, UTF-8 bytes. Android's legacy AsyncStorage database holds 6 MB in
 * total (shared with the mock store and the preferences), so the cache never takes more than this; a single
 * query above `PERSIST_MAX_QUERY_BYTES` (a huge imported topic) stays in memory only.
 */
export const PERSIST_MAX_BYTES = 1536 * 1024;
export const PERSIST_MAX_QUERY_BYTES = 768 * 1024;

/** Members whose data never goes to disk. */
const MEMORY_ONLY_MEMBERS: ReadonlySet<ApiMember> = new Set<ApiMember>(["accounts", "developer", "lessonCalls"]);

/** `member.method` pairs that never go to disk. */
const MEMORY_ONLY_METHODS: ReadonlySet<string> = new Set([
  // Personal data: parent-call comments.
  "calls.getParentCallsOverview",
  "calls.getParentCallHistory",
  // Volatile, polled.
  "studentWork.getLatestHomeworkCheck",
  "studentWork.getLiveLessonState",
  "planner.getLessonStatus",
  "planner.getHomeworkPlanStatus",
  "planner.getLessonLive",
  // A generated file: its local copy lives in the file cache, its address does not outlive the run.
  "board.downloadPdf",
  // Session and public config are restored by their own paths.
  "shell.getMe",
  "shell.getMeta",
  "shell.suggestNumbers",
]);

/**
 * Whether the state of a query is written. TanStack writes the successful ones alone: a homework the student was reading, asked for again
 * at the moment the connection went, was wiped off the disk by that failure, and after a restart the page with his unsent photo said
 * «Нет интернета» (Илья, the check of round 5).
 */
export function isWorthKeeping(state: { status: string; data: unknown; error: unknown }): boolean {
  return state.status === "success" || (state.status === "error" && state.data !== undefined && isPassingFailure(state.error));
}

/** Whether a query with this key is written to the persisted cache. */
export function isPersistableQueryKey(queryKey: readonly unknown[]): boolean {
  const [member, method] = queryKey;
  // Only keys of the API layer (`qk(...)`) are persisted; ad-hoc keys stay in memory.
  if (typeof member !== "string" || typeof method !== "string") return false;
  if (MEMORY_ONLY_MEMBERS.has(member as ApiMember)) return false;
  return !MEMORY_ONLY_METHODS.has(`${member}.${method}`);
}
