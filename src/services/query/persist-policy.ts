/**
 * What the query cache may keep on disk (pure rules, unit-tested).
 *
 * The persisted cache is what makes already-opened theory, statements and homework lists readable without
 * a connection. It is NOT a place for everything:
 * - personal data (parent-call comments, 06 §1.4; the answers of the parents and their links, 100 R23) and developer tooling (journal, panel, accounts) never
 *   leave memory;
 * - polled, short-lived states (check progress, live lesson state, plan status, who is in a video call) would
 *   only restore stale spinners and people;
 * - queries that have nothing to show are not worth restoring. One whose LAST read has met no server still has what the read before it
 *   brought, and that is worth the most just then (`isWorthKeeping`).
 */
import type { ApiMember } from "@/api/client";

import { isPassingFailure } from "./background-retry";
import { isServerAnswer } from "./clear-answers";

/**
 * Lifetime of the persisted cache on disk: of the snapshot (TanStack's `maxAge`), and of every answer in it by its own age (`isPastItsTime`). The policy
 * promises it: what the server erases after a «no» about the AI is gone from every phone within it as well (100 R32). Do not raise it.
 */
export const PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * An answer of the server that was read longer ago than that: it is neither written nor restored. The time of the snapshot is renewed by every write, so
 * by `maxAge` alone an answer nobody asked for again — the card of a student with what the AI had written about him — was copied from day to day
 * without end (the review of the sync 100). What only this device knows (`isServerAnswer`) can be got from nowhere and stays as long as the snapshot does.
 */
export function isPastItsTime(queryKey: readonly unknown[], dataUpdatedAt: number | undefined, now: number): boolean {
  // Either way: a clock that stood a year ahead when it was read would keep it for a year.
  return isServerAnswer(queryKey) && Math.abs(now - (dataUpdatedAt ?? 0)) > PERSIST_MAX_AGE_MS;
}

/** Unused queries stay in memory this long (so a restored query survives until its screen opens). */
export const QUERY_GC_TIME_MS = 24 * 60 * 60 * 1000;

/** Data younger than this is shown without a refetch on mount. */
export const QUERY_STALE_TIME_MS = 15_000;

/** Bump to discard every persisted cache written by an older build (shape changes of responses). */
export const PERSIST_BUSTER = "shbz-query-v6";

export const PERSIST_STORAGE_KEY = "shbz-query-cache";

/**
 * Size budget of the persisted cache, UTF-8 bytes. Android's legacy AsyncStorage database holds 6 MB in
 * total (shared with the mock store and the preferences), so the cache never takes more than this; a single
 * query above `PERSIST_MAX_QUERY_BYTES` (a huge imported topic) stays in memory only.
 */
export const PERSIST_MAX_BYTES = 1536 * 1024;
export const PERSIST_MAX_QUERY_BYTES = 768 * 1024;

/**
 * Members whose data never goes to disk. `consent`: a parent's link is his right to answer, and his name is his — in memory, for as long as the page
 * is there (100 R23).
 */
const MEMORY_ONLY_MEMBERS: ReadonlySet<ApiMember> = new Set<ApiMember>(["accounts", "developer", "lessonCalls", "consent"]);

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
