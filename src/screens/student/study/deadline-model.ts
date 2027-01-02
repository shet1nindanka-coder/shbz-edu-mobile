// Pure rules of the homework deadlines of the schedule (docs/spec/02-student-study.md S4, §4.5): the homeworks as items with a
// deadline, which of them are still his to do, and the state of a homework row. The month of the schedule lives in `schedule-model.ts` (device-zone
// days, 91-sync-student §2.12), the rows of the overview in `home-model.ts`. No React.
import type { HomeworkDeadlineSummary } from "@/api/types";
import { homeworkAssignmentLabel, homeworkLabelTopics } from "@/domain/homework-label";
import { pickNextDeadline } from "@/domain/schedule-view";
import { isHomeworkOverdue } from "@/domain/statuses";
import { mapStudentHomeworksToDeadlineItems } from "@/domain/student-deadline-groups";
import { zonedDayKey, type DisplayZone } from "@/domain/time-zone";
import type { Locale } from "@/lib/i18n";

/**
 * One homework with a deadline: `{ id, label, assignmentId, deadlineAt, totalNumbers, solvedNumbers, status }`. A row shows `name` and,
 * small under it, `topics` — of a homework the teacher has named himself, else null: «Логарифмы: работа над ошибками · Логарифмические
 * уравнения» in one weight was two homeworks (Полина). `label` is the two of them in one line, to be spoken.
 */
export type DeadlineItem = ReturnType<typeof mapStudentHomeworksToDeadlineItems>[number] & { name: string; topics: string | null };

/**
 * Homeworks that have a deadline, sorted by it; the label «ДЗ 2 · Тема» is built in the UI language. The server sends them in
 * the order they were set; of two with one deadline the newer stands first, as in the list of homeworks (`splitHomeworks`).
 */
export function toDeadlineItems(items: readonly HomeworkDeadlineSummary[], locale: Locale): DeadlineItem[] {
  const homeworks = new Map(items.map((homework) => [homework.id, homework]));
  return mapStudentHomeworksToDeadlineItems([...items].reverse(), locale).map((item) => {
    const homework = homeworks.get(item.id);
    const own = homework?.title?.trim() ? homework : null;
    return { ...item, name: own ? homeworkAssignmentLabel(own, locale) : item.label, topics: own && homeworkLabelTopics(own) };
  });
}

/**
 * The homework the top of «Расписание» shows (site `pickNextDeadline`), and the ones it was picked from: those that are his to do. One that says
 * «сдано, ждёт проверки» (`settled`) calls to nobody, in time or late, before its deadline too: it stands there only when nothing else is left —
 * its row is true. CORRECTION (test people, round 9): until its deadline it stood in the way of the next one, and was counted in «и ещё 1 ДЗ».
 * `states` — what the rows say (`useHomeworkStates`).
 */
export function nextDeadlineOf(
  items: readonly DeadlineItem[],
  states: ReadonlyMap<string, { settled: boolean }> | undefined,
  now: number,
): { next: { item: DeadlineItem; overdue: boolean } | null; asking: DeadlineItem[] } {
  const asking = items.filter((item) => states?.get(item.assignmentId)?.settled !== true);
  // The rows know more than the server: a photo that is on this phone alone is not handed in, whatever went before it.
  const known = asking.map((item) => ({ ...item, handedIn: states === undefined && item.handedIn }));
  return { next: pickNextDeadline(known, now) ?? pickNextDeadline(items, now), asking };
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

/**
 * [MOBILE] The homeworks that stand among his lessons ahead (102 · 4.11): due yet, not done, and not «сдано, ждёт проверки» as a whole (`settled`) — one
 * of which only a part is sent is still his (102 · 9.13). Overdue ones do not: the list is what is ahead, «дз» begins with them. A check that runs
 * leaves its homework there. In the order of `items`; `states` — what the rows say (`useHomeworkStates`).
 */
export function homeworksToDo<T extends Pick<DeadlineItem, "status" | "deadlineAt" | "assignmentId">>(
  items: readonly T[],
  states: ReadonlyMap<string, { settled: boolean }>,
  now: number,
): T[] {
  return items.filter((item) => markToneOf(item, now) === "due" && states.get(item.assignmentId)?.settled !== true);
}

// ───────────────────────────── a day of the calendar ─────────────────────────────

/**
 * The state of one homework row of a calendar day: `late` — not done and the deadline has passed (red), `due` —
 * not done, still ahead (ink), `done` (muted).
 */
export type DayMarkTone = "late" | "due" | "done";

/** The instant decides, like the caption of a homework row: due today at 20:00 is overdue at 20:01. */
export function markToneOf(item: Pick<DeadlineItem, "status" | "deadlineAt">, now: number): DayMarkTone {
  if (item.status === "DONE") return "done";
  return isHomeworkOverdue(item.deadlineAt, false, now) ? "late" : "due";
}
