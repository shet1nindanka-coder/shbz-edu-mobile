/**
 * «Ученик прислал решение ДЗ» — the pure half of the mock `lib/homework-submission-notify.ts` (98 §6, R22, 99 §5.2): what the row
 * says about a homework, from what is stored now. `ctx.notify.homeworkSubmitted` reads the facts from the store, the
 * fixtures from the seeded tables — one function writes both, so a seeded row cannot disagree with its homework.
 */
import type { NotificationParamsByType, UserRole } from "@/api/types";
import { homeworkReviewHref } from "@/domain/homework-anchor";
import { foundNothing, summarizeChecks, type FinishedCheck, type SubmissionCheckSummary } from "@/domain/homework-submission-notice";
import { arePhotosReviewed, teacherReviewOf, type TeacherMark } from "@/domain/teacher-marks";

export const HOMEWORK_SUBMITTED_TYPE = "homework-submitted";

export type HomeworkSubmittedParams = NotificationParamsByType["homework-submitted"];

/** What is stored about one homework and its solution. */
export type SubmissionFacts = {
  assignmentId: string;
  studentName: string;
  /** The teacher's own title. */
  title: string | null;
  /** N of «ДЗ N» inside the main topic. */
  order: number;
  /** Every topic of the homework joined with ", ". */
  topics: string;
  /** The numbers of the homework. */
  numberIds: readonly string[];
  /** When each photo attached now was attached: after a check they live in its history. */
  attachedAt: readonly Date[];
  /** The teachers' own marks on these numbers, newest first (`q.teacherMarks`). */
  teacherMarks: readonly TeacherMark[];
  /** DONE checks, newest first; `checkedAt` of the first one is the end of the last check. */
  checks: readonly FinishedCheck[];
  /** homeworkNumberId → when its mark was last changed. */
  markedAt: ReadonlyMap<string, Date | null>;
};

/** The id is known in advance: one row per homework and recipient. */
export function homeworkNoticeId(assignmentId: string, userId: string): string {
  return `${HOMEWORK_SUBMITTED_TYPE}:${assignmentId}:${userId}`;
}

/** Site path of the row: the card of the homework in the recipient's own section. */
export function homeworkNoticeHref(recipientRole: UserRole, studentId: string, assignmentId: string): string {
  return homeworkReviewHref(recipientRole === "DEVELOPER" ? "/developer" : "/teacher", studentId, assignmentId);
}

/**
 * The verdicts of the last check alone (they decide whether to disturb) and the params of the row (the whole homework).
 * `reviewed` — a teacher has seen every attached photo; none attached (they went into a check) — he marked a number after it.
 */
export function describeSubmission(facts: SubmissionFacts): { lastCheck: SubmissionCheckSummary | null; params: HomeworkSubmittedParams } {
  const checked = facts.checks.length > 0;
  const lastCheck = checked ? summarizeChecks(facts.checks.slice(0, 1)) : null;
  const lastCheckAt = facts.checks[0]?.checkedAt ?? null;
  const review = teacherReviewOf(facts.teacherMarks, facts.assignmentId, facts.numberIds);
  const reviewed =
    facts.attachedAt.length > 0
      ? arePhotosReviewed(facts.attachedAt, review)
      : review !== null && lastCheckAt !== null && review.markedAt.getTime() > lastCheckAt.getTime();
  return {
    lastCheck,
    params: {
      assignmentId: facts.assignmentId,
      name: facts.studentName,
      title: facts.title,
      order: facts.order,
      topics: facts.topics,
      // How many photos wait for the teacher: none after his marks, as on the card of the homework.
      photos: reviewed ? 0 : facts.attachedAt.length,
      ...(checked ? summarizeChecks(facts.checks, facts.markedAt) : {}),
      nothingFound: lastCheck !== null && foundNothing(lastCheck) && !reviewed,
      reviewed,
    },
  };
}
