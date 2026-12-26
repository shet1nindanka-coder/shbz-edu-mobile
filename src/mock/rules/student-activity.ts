/**
 * When a student was active — ONE definition for the platform (99 §5.1; the site's `lib/student-last-activity.ts`, owner
 * 21 and 24.12.2026): a mark of a number, a homework sent for a check and its photos, a hand-in at a lesson, presence at a
 * lesson. A lesson that closes itself is not work of the student: while the lists counted it, one who had not come stood there
 * as «занималась вчера». Nobody counts it by himself: a list, a filter, the overview and «Об ученике» read `q.lastActivityAt`,
 * the statistics and the days with activity — `activityRows`.
 */
import type { IsoDateTime } from "@/api/types";

import type { MockStore } from "../store/store";

export type ActivityRow = { studentId: string; /** Epoch ms. */ at: number };

/** Every moment of activity of a student, whenever it was; an unparsable instant is left out. */
function momentsOf(store: MockStore, studentId: string): number[] {
  const moments: number[] = [];
  const add = (iso: IsoDateTime | null | undefined) => {
    const at = iso ? Date.parse(iso) : Number.NaN;
    if (Number.isFinite(at)) moments.push(at);
  };
  for (const event of store.progressEvents.by("studentId", studentId)) {
    if (event.source !== "lesson_end") add(event.createdAt);
  }
  for (const homework of store.homeworks.by("studentId", studentId)) {
    for (const check of store.homeworkChecks.by("assignmentId", homework.id)) add(check.createdAt);
    for (const photo of store.homeworkPhotos.by("assignmentId", homework.id)) add(photo.createdAt);
  }
  for (const participant of store.participants.by("studentId", studentId)) {
    for (const item of store.lessonItems.by("participantId", participant.id)) {
      for (const submission of store.submissions.by("itemId", item.id)) add(submission.submittedAt);
    }
    if (participant.attendance === "PRESENT" || participant.attendance === "LATE") add(store.lessons.get(participant.lessonId)?.startsAt);
  }
  return moments;
}

/** The moments of one student in `[from, until)`, epoch ms: the days with activity of «Об ученике». */
export function activityTimesOf(store: MockStore, studentId: string, from: number, until: number): number[] {
  return momentsOf(store, studentId).filter((at) => at >= from && at < until);
}

/** The activity of every student in `[from, until)`, epoch ms (`studentActivityRows` of the site). */
export function activityRows(store: MockStore, from: number, until: number): ActivityRow[] {
  return store.users.by("role", "STUDENT").flatMap(({ id }) => activityTimesOf(store, id, from, until).map((at) => ({ studentId: id, at })));
}

/**
 * The last time a student was active, `now` included; null — never. The coloured marks whose number has no history at all count
 * here too, as on the site for the marks made before the history appeared (05.09.2026) — in the mock these are seeded rows (99 R20).
 */
export function lastActivityAt(store: MockStore, studentId: string, now: number): IsoDateTime | null {
  const withHistory = new Set(store.progressEvents.by("studentId", studentId).map((event) => event.homeworkNumberId));
  const marks = store.statuses
    .by("studentId", studentId)
    .filter((row) => row.status !== null && !withHistory.has(row.homeworkNumberId))
    .map((row) => Date.parse(row.statusChangedAt ?? row.updatedAt));
  let last = Number.NEGATIVE_INFINITY;
  for (const at of [...momentsOf(store, studentId), ...marks]) {
    if (at <= now && at > last) last = at;
  }
  return Number.isFinite(last) ? new Date(last).toISOString() : null;
}
