/**
 * «Ученик прислал решение ДЗ» — the pure half of the mock `lib/homework-submission-notify.ts` (98 §6, R22): what the row
 * says about a homework, from what is stored now. `ctx.notify.homeworkSubmitted` reads the facts from the store, the
 * fixtures from the seeded tables — one function writes both, so a seeded row cannot disagree with its homework.
 */
import type { NotificationParamsByType, UserRole } from "@/api/types";
import { homeworkReviewHref } from "@/domain/homework-anchor";
import { foundNothing, summarizeChecks, type FinishedCheck, type SubmissionCheckSummary } from "@/domain/homework-submission-notice";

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
  /** Photos attached now: after a check they live in its history. */
  waitingPhotos: number;
  /** DONE checks, newest first. */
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

/** The verdicts of the last check alone (they decide whether to disturb) and the params of the row (the whole homework). */
export function describeSubmission(facts: SubmissionFacts): { lastCheck: SubmissionCheckSummary | null; params: HomeworkSubmittedParams } {
  const checked = facts.checks.length > 0;
  const lastCheck = checked ? summarizeChecks(facts.checks.slice(0, 1)) : null;
  return {
    lastCheck,
    params: {
      assignmentId: facts.assignmentId,
      name: facts.studentName,
      title: facts.title,
      order: facts.order,
      topics: facts.topics,
      photos: facts.waitingPhotos,
      ...(checked ? summarizeChecks(facts.checks, facts.markedAt) : {}),
      nothingFound: lastCheck !== null && foundNothing(lastCheck),
    },
  };
}
