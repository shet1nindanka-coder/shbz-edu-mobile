/**
 * Which queries a realtime event makes stale (docs/spec/01-shell-auth.md §5.4, §5.7; 00 §2.3 "Channel per
 * feature"). The site refreshes the whole page on an event; the app invalidates query-key PREFIXES instead
 * (`[member]` or `[member, method]`), debounced by 1500 ms.
 *
 * Pure: no React, no QueryClient — the bridge hook applies the result.
 */
import type { ApiMember, ApiMethodName } from "@/api/client";
import type { RealtimeEvent, UserRole } from "@/api/types";

/** A query-key prefix: every query of a member, or every query of one method. */
export type InvalidationPrefix = readonly [ApiMember] | readonly [ApiMember, string];

function key<M extends ApiMember>(member: M, method?: ApiMethodName<M>): InvalidationPrefix {
  return method === undefined ? [member] : [member, method];
}

/** The bell: refreshed on every event addressed to the user (the site lacks this; 01 §5.7, 00 §2.3). */
const NOTIFICATIONS = key("shell", "listNotifications");

const STUDENT_HOMEWORK: readonly InvalidationPrefix[] = [
  key("studentWork", "listHomeworks"),
  key("studentWork", "getHomework"),
  key("studentStudy", "getHomeworkDeadlines"),
];

// Every key below mirrors what the site's `router.refresh()` re-reads on the student page that shows it
// (components/dashboard-realtime-listener.tsx): a key is listed when the event's change reaches its
// response, whichever screen is open.
const STUDENT_KEYS: Record<RealtimeEvent["kind"], readonly InvalidationPrefix[]> = {
  // Never delivered to a student; listed so the table is total.
  "students-changed": [],
  // A topic rename / delete or a number / condition edit reaches every student response: titles and
  // conditions in the theory, number, homework, check and lesson views; counts in the homework list;
  // assignments and lesson items that cascade away with a deleted topic. Content edits are rare, so the
  // whole of both student members is re-read, as the site re-renders the whole page.
  "topic-content-changed": [key("studentStudy"), key("studentWork")],
  // The home's progress card reads the student's marks per topic (93-sync-student R-RT3).
  "student-progress-changed": [
    key("shell", "getStreak"),
    key("studentStudy", "getNumberDetail"),
    ...STUDENT_HOMEWORK,
    key("studentStudy", "getProgressTopics"),
  ],
  // Issuing / cancelling homework mirrors `deadlineAt` onto the number rows, which the number card shows.
  "student-deadlines-changed": [...STUDENT_HOMEWORK, key("studentStudy", "getNumberDetail")],
  // The home's next-up card reads the schedule (93-sync-student R-RT3).
  "lesson-activity": [key("studentWork", "getLiveLesson"), key("studentWork", "getLiveLessonState"), key("studentStudy", "getSchedule")],
  // The open-lesson schedule changed (91-sync-shell §2.5): only the schedule-bearing screens — the site's
  // `SCHEDULE_PATHS` (the student's «Расписание», `/student/deadlines`). The live lesson tab follows the
  // `lesson-activity` that accompanies every schedule change addressed to the student.
  "schedule-changed": [key("studentStudy", "getSchedule"), key("studentStudy", "getHomeworkDeadlines")],
};

/**
 * Staff screens a `schedule-changed` reaches (the site's `SCHEDULE_PATHS`: `/teacher/schedule`,
 * `/teacher/lessons` with its drafts segment). Any other staff page is left alone — the event goes to every
 * user of the platform, so re-reading everything would refetch every open staff screen on each sign-up.
 */
const STAFF_SCHEDULE_KEYS: readonly InvalidationPrefix[] = [
  key("planner", "getSchedule"),
  key("planner", "listLessons"),
  key("planner", "listHomeworkPlans"),
];

/**
 * Staff members whose screens show live data. The site re-renders the current page on ANY delivered
 * event; here every staff query is marked stale and only the mounted ones refetch.
 */
const STAFF_MEMBERS: readonly ApiMember[] = ["teacherStudents", "accounts", "planner", "calls", "stats", "content", "developer"];

/** Prefixes to invalidate for one delivered event. The result never contains duplicates. */
export function invalidationPrefixesFor(event: RealtimeEvent, role: UserRole): InvalidationPrefix[] {
  const prefixes: InvalidationPrefix[] = [NOTIFICATIONS];
  if (role === "STUDENT") prefixes.push(...STUDENT_KEYS[event.kind]);
  else if (event.kind === "schedule-changed") prefixes.push(...STAFF_SCHEDULE_KEYS);
  else prefixes.push(...STAFF_MEMBERS.map((member) => key(member)));
  return dedupePrefixes(prefixes);
}

/** Everything that depends on the server: used once after a reconnect, when events may have been missed. */
export function invalidationPrefixesAfterGap(role: UserRole): InvalidationPrefix[] {
  const members: readonly ApiMember[] = role === "STUDENT" ? ["studentStudy", "studentWork"] : STAFF_MEMBERS;
  const prefixes: InvalidationPrefix[] = [NOTIFICATIONS, ...members.map((member) => key(member))];
  if (role === "STUDENT") prefixes.push(key("shell", "getStreak"));
  return prefixes;
}

export function prefixId(prefix: InvalidationPrefix): string {
  return prefix.join("/");
}

/** Drops repeats and method prefixes already covered by their member prefix. */
export function dedupePrefixes(prefixes: readonly InvalidationPrefix[]): InvalidationPrefix[] {
  const wholeMembers = new Set(prefixes.filter((prefix) => prefix.length === 1).map((prefix) => prefix[0]));
  const seen = new Set<string>();
  const result: InvalidationPrefix[] = [];
  for (const prefix of prefixes) {
    if (prefix.length === 2 && wholeMembers.has(prefix[0])) continue;
    const id = prefixId(prefix);
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(prefix);
  }
  return result;
}
