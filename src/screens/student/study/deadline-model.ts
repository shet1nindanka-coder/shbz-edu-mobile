// Pure rules of the homework deadlines of the schedule (docs/spec/02-student-study.md S4, §4.5): the homeworks as items with a
// deadline and the state of a homework row of a calendar day. The month of the schedule lives in `schedule-model.ts` (device-zone
// days, 91-sync-student §2.12), the rows of the overview in `home-model.ts`. No React.
import type { HomeworkDeadlineSummary } from "@/api/types";
import { isHomeworkOverdue } from "@/domain/statuses";
import { mapStudentHomeworksToDeadlineItems } from "@/domain/student-deadline-groups";
import { zonedDayKey, type DisplayZone } from "@/domain/time-zone";
import type { Locale } from "@/lib/i18n";

/** One homework with a deadline: `{ id, label, assignmentId, deadlineAt, totalNumbers, solvedNumbers, status }`. */
export type DeadlineItem = ReturnType<typeof mapStudentHomeworksToDeadlineItems>[number];

/**
 * Homeworks that have a deadline, sorted by it; the label «ДЗ 2 · Тема» is built in the UI language. The server sends them in
 * the order they were set; of two with one deadline the newer stands first, as in the list of homeworks (`splitHomeworks`).
 */
export function toDeadlineItems(items: readonly HomeworkDeadlineSummary[], locale: Locale): DeadlineItem[] {
  return mapStudentHomeworksToDeadlineItems([...items].reverse(), locale);
}

/**
 * How many unfinished homeworks stand behind the one the top of «Расписание» shows: of an overdue one every other overdue one, else
 * those that are due on its very day (Артём had two for Tuesday, and saw one).
 */
export function alsoPending(items: readonly DeadlineItem[], shown: DeadlineItem, overdue: boolean, now: number, zone: DisplayZone): number {
  const day = zonedDayKey(shown.deadlineAt, zone);
  return items.filter((item) => {
    if (item.id === shown.id || item.status === "DONE") return false;
    const late = isHomeworkOverdue(item.deadlineAt, false, now);
    return overdue ? late : !late && zonedDayKey(item.deadlineAt, zone) === day;
  }).length;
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
