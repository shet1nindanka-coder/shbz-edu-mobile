/**
 * The fingerprint of a lesson board — the mock port of the site's `lib/lesson-live-signature.ts` (docs/spec/95-sync-lessons.md
 * §2.4.8, §3.5 rule 9). `getLessonBoard` carries it next to the data and `getLessonLive` returns a fresh one: when they
 * differ, the board is read again. Everything the board SHOWS and another person can change belongs here — a new visible
 * field of the board too.
 *
 * The site hashes the string (`node:crypto`); in one process the string itself is enough — it is opaque to the client
 * and never leaves the device.
 */
import type { AttendanceStatus, IsoDateTime, LessonItemResult, SolutionCheckStatus } from "@/api/types";

export type LessonSignatureInput = {
  finishedAt: IsoDateTime | null;
  participants: readonly {
    id: string;
    joinedAt: IsoDateTime | null;
    attendance: AttendanceStatus;
    items: readonly {
      id: string;
      result: LessonItemResult | null;
      /** The latest hand-in of the number. */
      submission: { status: SolutionCheckStatus; submittedAt: IsoDateTime; checkedAt: IsoDateTime | null } | null;
    }[];
  }[];
  /** Requests of late students that wait for an answer. */
  joinRequestIds: readonly string[];
};

const ms = (value: IsoDateTime | null): number => (value ? new Date(value).getTime() : 0);
const byId = (left: { id: string }, right: { id: string }): number => (left.id < right.id ? -1 : 1);

/** Rows come in a different order from the two reads, so everything is compared by id. */
export function lessonLiveSignature(lesson: LessonSignatureInput): string {
  return JSON.stringify([
    ms(lesson.finishedAt),
    [...lesson.participants].sort(byId).map((participant) => [
      participant.id,
      ms(participant.joinedAt),
      participant.attendance,
      [...participant.items]
        .sort(byId)
        .map(({ id, result, submission }) => [id, result, submission ? [submission.status, ms(submission.submittedAt), ms(submission.checkedAt)] : null]),
    ]),
    [...lesson.joinRequestIds].sort(),
  ]);
}
