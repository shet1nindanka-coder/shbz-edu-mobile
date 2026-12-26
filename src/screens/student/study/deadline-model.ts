// Pure rules of the homework deadline blocks (docs/spec/02-student-study.md S1, S4, §4.5): which homeworks
// are "upcoming" and the state of a homework row of a calendar day. The month of the schedule lives in
// `schedule-model.ts` (device-zone days, 91-sync-student §2.12). No React.
import type { HomeworkDeadlineSummary } from "@/api/types";
import { sortHomeworksForStudent } from "@/domain/homework-attention";
import { isHomeworkOverdue } from "@/domain/statuses";
import { mapStudentHomeworksToDeadlineItems } from "@/domain/student-deadline-groups";
import type { Locale } from "@/lib/i18n";

/** One homework with a deadline: `{ id, label, assignmentId, deadlineAt, totalNumbers, solvedNumbers, status }`. */
export type DeadlineItem = ReturnType<typeof mapStudentHomeworksToDeadlineItems>[number];

/** The site's `UpcomingDeadlinesCard limit={4}`: one hero + up to three list cards. */
export const UPCOMING_LIMIT = 4;

/**
 * Homeworks that have a deadline, sorted by it; the label «ДЗ 2 · Тема» is built in the UI language. The server sends them in
 * the order they were set; of two with one deadline the newer stands first, as in the list of homeworks (`splitHomeworks`).
 */
export function toDeadlineItems(items: readonly HomeworkDeadlineSummary[], locale: Locale): DeadlineItem[] {
  return mapStudentHomeworksToDeadlineItems([...items].reverse(), locale);
}

const pendingOf = (items: readonly DeadlineItem[]): DeadlineItem[] => items.filter((item) => item.status !== "DONE");

/**
 * Unfinished homeworks in the student's order: what is to be handed in next first, the overdue ones after it (the site's
 * `UpcomingDeadlinesCard`, 95-sync-student §2.1) — four old overdue ones used to push tomorrow's off the home screen.
 */
export function selectUpcoming(items: readonly DeadlineItem[], now: number, limit: number = UPCOMING_LIMIT): DeadlineItem[] {
  return sortHomeworksForStudent(pendingOf(items), now).slice(0, limit);
}

/**
 * The row «Все ДЗ» under a list that does not hold every unfinished homework: how many of them ALL are overdue, not only
 * of the hidden ones. Null when every one fits.
 */
export function moreHomeworks(items: readonly DeadlineItem[], now: number, limit: number = UPCOMING_LIMIT): { overdue: number } | null {
  const pending = pendingOf(items);
  if (pending.length <= limit) return null;
  return { overdue: pending.filter((item) => isHomeworkOverdue(item.deadlineAt, false, now)).length };
}

// ───────────────────────────── a day of the calendar ─────────────────────────────

/**
 * The state of one homework row of a calendar day: `late` — not done and the deadline has passed (red), `due` —
 * not done, still ahead (ink), `done` (muted).
 */
export type DayMarkTone = "late" | "due" | "done";

/** The instant decides, like the caption of a homework row: due today at 20:00 is overdue at 20:01. */
export function markToneOf(item: DeadlineItem, now: number): DayMarkTone {
  if (item.status === "DONE") return "done";
  return isHomeworkOverdue(item.deadlineAt, false, now) ? "late" : "due";
}
