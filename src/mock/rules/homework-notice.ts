/**
 * «Ученик прислал решение ДЗ» — the pure half of the mock `lib/homework-submission-notify.ts` (98 §6, R22, 99 §5.2): what the row
 * says about a homework, from what is stored now. `ctx.notify.homeworkSubmitted` reads the facts from the store, the
 * fixtures from the seeded tables — one function writes both, so a seeded row cannot disagree with its homework.
 *
 * And «Учитель проверил ДЗ», the row of the pupil (`lib/homework-reviewed-notify.ts`, 100 §7.4): `describeReview`, for `ctx.notify.homeworkReviewed`
 * and the fixtures alike.
 */
import type { NotificationParamsByType, UserRole } from "@/api/types";
import { homeworkReviewHref } from "@/domain/homework-anchor";
import { foundNothing, summarizeChecks, type FinishedCheck, type SubmissionCheckSummary } from "@/domain/homework-submission-notice";
import { arePhotosReviewed, marksOnSentWork, teacherReviewOf, type TeacherMark } from "@/domain/teacher-marks";

export const HOMEWORK_SUBMITTED_TYPE = "homework-submitted";

export const HOMEWORK_REVIEWED_TYPE = "homework-reviewed";

export type HomeworkReviewedParams = NotificationParamsByType["homework-reviewed"];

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

/** One row per homework: its id is known in advance. */
export function reviewedNoticeId(assignmentId: string): string {
  return `${HOMEWORK_REVIEWED_TYPE}:${assignmentId}`;
}

/**
 * What the teacher has answered to the work that was sent: his marks set when the photos were before him, and on the numbers whose last
 * verdict of the AI was «не уверен» (`marksOnSentWork`). null — no such mark is left: the row has nothing to say.
 */
export function describeReview(facts: SubmissionFacts): HomeworkReviewedParams | null {
  const referred = new Map<string, Date>();
  const judged = new Set<string>();
  // Newest check first: the last word of the AI about a number.
  for (const { checkedAt, results } of facts.checks) {
    for (const { homeworkNumberId, verdict } of results) {
      if (judged.has(homeworkNumberId)) continue;
      judged.add(homeworkNumberId);
      if (verdict === "UNCERTAIN" && checkedAt !== null) referred.set(homeworkNumberId, checkedAt);
    }
  }
  const statuses = marksOnSentWork(facts.teacherMarks, facts.assignmentId, facts.numberIds, facts.attachedAt, referred);
  if (statuses.length === 0) return null;
  const count = (status: (typeof statuses)[number]) => statuses.filter((entry) => entry === status).length;
  return {
    title: facts.title,
    order: facts.order,
    topics: facts.topics,
    solved: count("GREEN"),
    mistakes: count("YELLOW"),
    unsolved: count("RED"),
  };
}
