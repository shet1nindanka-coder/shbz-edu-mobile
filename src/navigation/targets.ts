/**
 * Link targets: the only thing the app navigates by is a `NavTarget`.
 * Sources: 99 §3.2 and docs/spec/96-sync-contract.md §4.5 on top of 94-sync-contract.md §4.5 and 92-sync-contract.md §4 (on top
 * of 90-addendum-2 B.6 and 00 §3.3).
 *
 * `resolveHrefTarget` is the one pure mapping from a stored site path to a target, shared by the (future)
 * server and the mock: `NotificationItem.target` is computed with it, so the app itself never parses site
 * paths. The other two sources of targets get structured fields instead of an href — number search
 * (`NumberSuggestion`) and progress-history references — and have their own tiny builders below.
 *
 * Pure: no React, no expo-router, no `URL` (not reliable on every runtime).
 */
import type { DeveloperPanelTab, NavTarget, NumberSuggestion, ProgressHistoryReference, UserRole } from "@/api/types";
import { homeworkIdFromHash } from "@/domain/homework-anchor";
import { parseJournalSections } from "@/domain/journal-query";

import { DEVELOPER_PANEL_TABS, isScreenRegisteredFor } from "./registry";
import { callsScopeParam, journalOutcomeParam, legalSlugParam, statsPeriodParams, statsSearchParam, teacherSortParam } from "./routes";

export type { NavTarget };

/** Default `days` filter of the journal (the site page falls back to it for a missing or invalid value). */
export const JOURNAL_DEFAULT_DAYS = 7;
const JOURNAL_MAX_DAYS = 365;

/** `hash` as it stands in the link, still encoded: `homeworkIdFromHash` decodes it. */
type ParsedHref = { segments: string[]; query: ReadonlyMap<string, string>; hash: string };

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** Splits a site path into decoded path segments, query and hash. null = not a site path or malformed encoding. */
function parseHref(href: string): ParsedHref | null {
  // Only site-relative paths are targets; absolute and protocol-relative URLs are never opened.
  if (!href.startsWith("/") || href.startsWith("//")) return null;

  const hashAt = href.indexOf("#");
  const rawHash = hashAt === -1 ? "" : href.slice(hashAt + 1);
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const queryAt = beforeHash.indexOf("?");
  const rawQuery = queryAt === -1 ? "" : beforeHash.slice(queryAt + 1);
  const rawPath = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);

  const segments: string[] = [];
  for (const raw of rawPath.split("/")) {
    if (raw === "") continue;
    const segment = decode(raw);
    if (segment === null) return null;
    segments.push(segment);
  }

  const query = new Map<string, string>();
  for (const pair of rawQuery.split("&")) {
    if (pair === "") continue;
    const equalsAt = pair.indexOf("=");
    const key = decode((equalsAt === -1 ? pair : pair.slice(0, equalsAt)).replace(/\+/g, " "));
    const value = decode((equalsAt === -1 ? "" : pair.slice(equalsAt + 1)).replace(/\+/g, " "));
    if (key === null || value === null) return null;
    // The first occurrence wins, as with a single-valued search parameter.
    if (!query.has(key)) query.set(key, value);
  }

  // A broken anchor («#homework-%») loses the card, not the link: the page still opens (98 §5.2).
  return { segments, query, hash: rawHash };
}

/** Port of the site's `parseDeveloperPanelTab`: a known tab, anything else → "status". */
export function parseDeveloperPanelTab(raw: string | undefined): DeveloperPanelTab {
  return DEVELOPER_PANEL_TABS.find((tab) => tab === raw) ?? "status";
}

/** Port of the journal page's `parseDays`: a finite number in 0..365 (floored), anything else → 7. */
export function parseJournalDays(raw: string | undefined): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= JOURNAL_MAX_DAYS ? Math.floor(parsed) : JOURNAL_DEFAULT_DAYS;
}

function studentTarget(rest: readonly string[]): NavTarget | null {
  const [section, id] = rest;
  // `lesson-join-decided` (approve) leads to the lesson tab (94 §5).
  if (section === "lesson" && rest.length === 1) return { screen: "student.lesson" };
  if (section === "homeworks" && rest.length === 1) return { screen: "student.homeworks" };
  if (section === "deadlines" && rest.length === 1) return { screen: "student.deadlines" };
  if (section === "homeworks" && rest.length === 2 && id) return { screen: "student.homework", assignmentId: id };
  if (section === "numbers" && rest.length === 2 && id) return { screen: "student.number", number: id };
  return null;
}

function staffTarget(rest: readonly string[], query: ReadonlyMap<string, string>, hash: string): NavTarget | null {
  const [section, id, sub, subId] = rest;

  if (section === "calls" && rest.length === 1) {
    const studentId = query.get("studentId");
    if (studentId) return { screen: "calls.list", studentId };
    // The one summary reminder leads to the whole list (95-sync-shell §2.7); a bare `/calls` stays without a target.
    const scope = callsScopeParam(query.get("scope"));
    return scope ? { screen: "calls.list", scope } : null;
  }

  if (section === "panel" && rest.length === 1) {
    return { screen: "developer.panel", tab: parseDeveloperPanelTab(query.get("tab")) };
  }

  if (section === "schedule" && rest.length === 1) return { screen: "planner.schedule" };

  if (section === "panel" && id === "statistics" && rest.length === 2) return statisticsTarget(query);
  // The old address redirects to the panel page with no params: the old `?view=` / `?studentId=` are gone.
  if (section === "statistics" && rest.length === 1) return { screen: "stats.main" };

  if (section === "panel" && id === "journal" && rest.length === 2) return journalTarget(query);

  if (section === "accounts" && rest.length === 1) {
    return query.get("activity") === "inactive" ? { screen: "developer.accounts", activity: "inactive" } : { screen: "developer.accounts" };
  }

  if (section === "topics" && sub === "numbers" && rest.length === 4 && id && subId) {
    return { screen: "content.number", topicId: id, number: subId };
  }

  // "/lessons/new" is the compose form, not a lesson id.
  if (section === "lessons" && rest.length === 2 && id && id !== "new") {
    return { screen: "planner.lessonBoard", lessonId: id };
  }

  // «Согласия родителей» is a page beside the students, not a student.
  if (section === "students" && id === "consents") return null;

  // The card opens on «Об ученике»; homework review moved to `/students/{id}/review` (links «к проверке»).
  if (section === "students" && rest.length === 2 && id) {
    const assignmentId = homeworkIdFromHash(hash);
    return assignmentId ? { screen: "teacher.student.review", studentId: id, assignmentId } : { screen: "teacher.student.about", studentId: id };
  }
  if (section === "students" && sub === "review" && rest.length === 3 && id) {
    const assignmentId = query.get("assignmentId") || homeworkIdFromHash(hash);
    return assignmentId ? { screen: "teacher.student.review", studentId: id, assignmentId } : { screen: "teacher.student.review", studentId: id };
  }

  return null;
}

/** `/board/{id}/pdf` — the PDF of a closed board. The board itself has no target (94 §4.5). */
function boardTarget(rest: readonly string[]): NavTarget | null {
  const [lessonId, page] = rest;
  return rest.length === 2 && lessonId && page === "pdf" ? { screen: "board.pdf", lessonId } : null;
}

/** `/call/{id}` — the shared link of a lesson's video call. */
function callTarget(rest: readonly string[]): NavTarget | null {
  const [lessonId] = rest;
  return rest.length === 1 && lessonId ? { screen: "lessonCall.main", lessonId } : null;
}

/**
 * `/legal/{slug}` — a document named inside the text of another one; for whoever reads, signed in or not. A path without a document — null (the list
 * has no target: nothing links to it).
 */
export function legalTarget(href: string): (NavTarget & { screen: "legal.document" }) | null {
  const [prefix, slug, ...more] = parseHref(href)?.segments ?? [];
  const known = prefix === "legal" && more.length === 0 ? legalSlugParam(slug) : null;
  return known && { screen: "legal.document", slug: known };
}

/**
 * `/panel/statistics`. On the site one page holds the figures and the students' list; here the list is a screen of its
 * own, so a link that names a list opens it: `q` wins over `topic`, `topic` over `filter=attention`, as on the site.
 * Otherwise the page itself, with the period and the sort but their defaults (this month, homework), so a target equals
 * the link the app builds. The params of the old pages (`view`, `studentId`, `period=30d`) are ignored.
 */
function statisticsTarget(query: ReadonlyMap<string, string>): NavTarget {
  const q = statsSearchParam(query.get("q"));
  if (q) return { screen: "stats.students", q };
  const topic = query.get("topic");
  if (topic) return { screen: "stats.students", topic };
  if (query.get("filter") === "attention") return { screen: "stats.students" };
  const sort = teacherSortParam(query.get("sort"));
  return {
    screen: "stats.main",
    ...statsPeriodParams({ period: query.get("period"), from: query.get("from"), to: query.get("to") }),
    ...(sort ? { sort } : {}),
  };
}

/**
 * `/panel/journal?outcome=&days=&section=a,b&actor=`: `days` → `parseJournalDays`, `outcome` only "failed" or "broken",
 * `section` through `parseJournalSections` (re-joined with «,»), `actor` trimmed like the site.
 */
function journalTarget(query: ReadonlyMap<string, string>): NavTarget {
  const sections = parseJournalSections(query.get("section"));
  const actor = query.get("actor")?.trim();
  const outcome = journalOutcomeParam(query.get("outcome"));
  return {
    screen: "developer.journal",
    ...(outcome ? { outcome } : {}),
    days: parseJournalDays(query.get("days")),
    ...(sections.length > 0 ? { section: sections.join(",") } : {}),
    ...(actor ? { actor } : {}),
  };
}

/** Rule 3: a target whose screen is not registered for `role` may not be opened → null. */
export function targetForRole(target: NavTarget | null, role: UserRole): NavTarget | null {
  return target !== null && isScreenRegisteredFor(target.screen, role) ? target : null;
}

/**
 * Maps a stored site path (`Notification.href`, a history-reference href) to a `NavTarget`.
 * Returns null when nothing may be opened.
 *
 * 1. The first segment picks the rules: `student`, `teacher` / `developer` (the same path, a site rewrite), `board`,
 *    `call`, `legal`. Path segments are URL-decoded.
 * 2. `tab` → `parseDeveloperPanelTab`; `days` → `parseJournalDays`; `outcome` is honoured only when it
 *    equals "failed" or "broken"; `section` → `parseJournalSections`; `period` / `from` / `to` → `statsPeriodParams`, `sort` a
 *    known column but the default; `activity` only "inactive"; `scope` only "all".
 * 3. A resolved screen that is not registered for `role` → null (e.g. a lesson reference for a DEVELOPER).
 * 4. Any other href → null. The app does not open unknown paths in a browser.
 */
export function resolveHrefTarget(href: string | null, role: UserRole): NavTarget | null {
  if (href === null) return null;
  const parsed = parseHref(href);
  if (parsed === null) return null;

  const [prefix, ...rest] = parsed.segments;
  let target: NavTarget | null = null;
  if (prefix === "student") {
    target = studentTarget(rest);
  } else if (prefix === "teacher" || prefix === "developer") {
    target = staffTarget(rest, parsed.query, parsed.hash);
  } else if (prefix === "board") {
    target = boardTarget(rest);
  } else if (prefix === "call") {
    target = callTarget(rest);
  } else if (prefix === "legal") {
    target = legalTarget(href);
  }
  return targetForRole(target, role);
}

/**
 * Target of a number under the search field: STUDENT → `student.number { number }`;
 * TEACHER / DEVELOPER → `content.number { topicId, number }`.
 */
export function numberFindTarget(result: Pick<NumberSuggestion, "number" | "topicId">, role: UserRole): NavTarget | null {
  const target: NavTarget =
    role === "STUDENT"
      ? { screen: "student.number", number: result.number }
      : { screen: "content.number", topicId: result.topicId, number: result.number };
  return targetForRole(target, role);
}

/**
 * Target of a progress-history reference: `lesson` → `planner.lessonBoard { lessonId }`; `homework` →
 * `teacher.student.review { studentId, assignmentId }` — both for TEACHER and DEVELOPER (94 R4).
 * `studentId` is the student whose history is shown.
 */
export function historyReferenceTarget(
  reference: ProgressHistoryReference | null,
  studentId: string,
  role: UserRole,
): NavTarget | null {
  if (reference === null) return null;
  const target: NavTarget =
    reference.kind === "lesson"
      ? { screen: "planner.lessonBoard", lessonId: reference.lessonId }
      : { screen: "teacher.student.review", studentId, assignmentId: reference.assignmentId };
  return targetForRole(target, role);
}
