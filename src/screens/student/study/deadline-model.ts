// Pure rules of the homework deadline blocks (docs/spec/02-student-study.md S1, S4, §4.5): which homeworks
// are "upcoming" and the state of a homework row of a calendar day. The month of the schedule lives in
// `schedule-model.ts` (device-zone days, 91-sync-student §2.12). No React.
import type { HomeworkDeadlineSummary } from "@/api/types";
import { isHomeworkOverdue } from "@/domain/statuses";
import { mapStudentHomeworksToDeadlineItems } from "@/domain/student-deadline-groups";
import type { Locale } from "@/lib/i18n";

/** One homework with a deadline: `{ id, label, assignmentId, deadlineAt, totalNumbers, solvedNumbers, status }`. */
export type DeadlineItem = ReturnType<typeof mapStudentHomeworksToDeadlineItems>[number];

/** The site's `UpcomingDeadlinesCard limit={4}`: one hero + up to three list cards. */
export const UPCOMING_LIMIT = 4;

/** Homeworks that have a deadline, sorted by it; the label «ДЗ 2 · Тема» is built in the UI language. */
export function toDeadlineItems(items: readonly HomeworkDeadlineSummary[], locale: Locale): DeadlineItem[] {
  return mapStudentHomeworksToDeadlineItems([...items], locale);
}

/** Unfinished homeworks by deadline, nearest first. Overdue ones are included and therefore lead. */
export function selectUpcoming(items: readonly DeadlineItem[], limit: number = UPCOMING_LIMIT): DeadlineItem[] {
  return items
    .filter((item) => item.status !== "DONE")
    .sort((left, right) => new Date(left.deadlineAt).getTime() - new Date(right.deadlineAt).getTime())
    .slice(0, limit);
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
