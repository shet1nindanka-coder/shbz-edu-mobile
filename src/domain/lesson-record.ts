/**
 * [MOBILE] What a lesson has said of a student's hand-ins. The answer of the live lesson is the only place where it stands, and when
 * the lesson closes there is no live lesson any more: «Посмотрит учитель», «Неверно: …» went with it, and at home the student did not
 * know what had become of the photo. The checks of a homework have such a memory (`check-record.ts`), the server gives a student no
 * lesson that is over. No React; tests/domain-lesson-record.test.ts.
 */
import type { LessonItemResult, SolutionCheckStatus, SolutionVerdict } from "@/domain/enums";
import { DAY_MS } from "@/domain/moscow-time";

/** What the student already receives of a hand-in, and nothing else. */
export type RecordedSubmission = {
  id: string;
  itemId: string;
  status: SolutionCheckStatus;
  verdict: SolutionVerdict | null;
  comment: string | null;
  errorCode: string | null;
  submittedAt: string;
  checkedAt: string | null;
  checkSkipped: boolean;
};

export type LessonRecordOf<S extends RecordedSubmission> = {
  lessonId: string;
  submittedAt: string;
  /** The mark of the item when the lesson was last seen. */
  result: LessonItemResult | null;
  submission: S;
  /** When the phone saw it, epoch ms. */
  seenAt: number;
};

/** By the number of the homework (`homeworkNumberId`). */
export type LessonRecordsOf<S extends RecordedSubmission> = Readonly<Record<string, LessonRecordOf<S>>>;

type SeenItem<S> = { homeworkNumberId: string; result: LessonItemResult | null; submission: S | null };

/** As long as the app keeps anything it has read. */
const KEPT_MS = 7 * DAY_MS;

/** The fields one by one: an answer that carries more (a note of the checker) leaves nothing of it on the phone. */
function plain<S extends RecordedSubmission>({ id, itemId, status, verdict, comment, errorCode, submittedAt, checkedAt, checkSkipped }: S): S {
  return { id, itemId, status, verdict, comment, errorCode, submittedAt, checkedAt, checkSkipped } as S;
}

/**
 * The records after a look at the live lesson; the same object while nothing changes. One a number, of its latest hand-in: a second
 * photo, on this lesson or the next one, takes the place of the first. A lesson that is over (`null`) changes nothing.
 */
export function keepLessonRecords<S extends RecordedSubmission>(kept: LessonRecordsOf<S>, active: { lessonId: string; items: readonly SeenItem<S>[] } | null, now: number): LessonRecordsOf<S> {
  const next: Record<string, LessonRecordOf<S>> = {};
  let changed = false;
  for (const [id, record] of Object.entries(kept)) {
    if (now - Date.parse(record.submittedAt) < KEPT_MS) next[id] = record;
    else changed = true;
  }
  for (const { homeworkNumberId, result, submission } of active?.items ?? []) {
    if (!active || !submission) continue;
    const before = next[homeworkNumberId];
    if (before && Date.parse(before.submittedAt) > Date.parse(submission.submittedAt)) continue;
    const seen = { lessonId: active.lessonId, submittedAt: submission.submittedAt, result, submission: plain(submission) };
    if (before && JSON.stringify({ ...before, seenAt: 0 }) === JSON.stringify({ ...seen, seenAt: 0 })) continue;
    next[homeworkNumberId] = { ...seen, seenAt: now };
    changed = true;
  }
  return changed ? next : kept;
}
