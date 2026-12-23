/**
 * The single point that creates a `HomeworkAssignment` — the mock port of the site's `lib/homework-issue.ts`.
 * Both issue operations call it: `teacherStudents.issueHomework` (manual assign) and
 * `planner.issueHomeworkPlan` (per participant of a draft) — docs/spec/90-addendum-6.md §6.1, §6.2, §12.
 *
 * Order of checks (the site's): (1) shape → `invalidData`, more than 100 numbers → `tooManyHomeworkNumbers`;
 * (2) student exists and is a STUDENT (students are shared — any teacher may issue), AND every id is an existing number
 * of ANY topic → `studentOrNumberNotFound`;
 * the main topic is `pickMainTopicId(numbers' topics, preferred topicId)`; (3) any requested number the student
 * already solved (GREEN / YELLOW) → `solvedConflict` with the labels in numeric order; (4) the transaction
 * (records `issuedById`). A refusal creates nothing: no assignment, no status rows, no notification, no event.
 * A success notifies the student with a link to the homework card and writes the journal row `homework.assign`
 * (`homework.assigned` / `homework.assigned_from_plan` — 93-sync-developer §3.3.5).
 *
 * The same homework issued twice within a minute — a second press after a lost answer, a second tab — gives the one
 * already issued (`repeated: true`): no copy, no second notification, event or journal row (95-sync-teacher-students
 * §3.5 rule 9). The draft participant is stamped all the same.
 */
import type { ApiError } from "@/api/errors";
import type { HomeworkAssignment, IsoDateTime } from "@/api/types";
import { LIMITS } from "@/api/types";
import { computeMirroredDeadlines } from "@/domain/homework-deadline-mirror";
import { HOMEWORK_REPEAT_WINDOW_MS, MAX_HOMEWORK_NUMBERS, isSameNumberSet } from "@/domain/homework-repeat";
import { assignmentTopics, pickMainTopicId } from "@/domain/homework-topics";
import { compareHomeworkNumbers } from "@/domain/numbers";
import { isStorableDate } from "@/domain/storable";
import { format } from "@/lib/i18n/format";

import type { MockUser } from "../store/schema";
import type { MockAudit } from "./audit";
import type { MockCore } from "./core";
import { homeworkHref, type MockNotifications } from "./notifications";
import type { MockQueries } from "./queries";
import type { RealtimeEventInput } from "./realtime";

export type IssueHomeworkInput = {
  studentId: string;
  /** Who issues (stored as `issuedById`); null / omitted for trusted internal calls. */
  issuedBy?: Pick<MockUser, "id" | "role">;
  /** Preferred main topic; ignored when no number belongs to it. */
  topicId?: string | null;
  homeworkNumberIds: readonly string[];
  /** A `Date` or an ISO string; must parse to an instant of the years 2000 – 2100. */
  deadlineAt: Date | IsoDateTime | null | undefined;
  /** Trimmed and cut to 200 characters; empty → null (shown as «ДЗ N»). */
  title: string | null | undefined;
  /**
   * Issue from a homework draft: the participant is stamped (`issuedAssignmentId`, `issuedAt`) in the same
   * transaction, and only if it carries no stamp yet — otherwise everything is rolled back (`alreadyIssued`).
   */
  planParticipantId?: string;
};

export type IssueHomeworkFailureCode = "invalidData" | "tooManyHomeworkNumbers" | "studentOrNumberNotFound" | "solvedConflict" | "alreadyIssued";

export type IssueHomeworkResult =
  | {
      ok: true;
      assignmentId: string;
      deadlineAt: IsoDateTime;
      homeworkNumberIds: string[];
      /** The same homework was issued a moment ago: `assignmentId` is that one, nothing new was created or announced. */
      repeated: boolean;
    }
  | {
      ok: false;
      code: IssueHomeworkFailureCode;
      /** HTTP status of the manual route for this failure. */
      status: number;
      /** Localised for the request language, ready to show. */
      message: string;
      /** With `solvedConflict`: labels in numeric order (leading zeros kept). */
      conflictNumbers?: string[];
    };

export interface MockHomework {
  /**
   * Issues a homework. Never throws for a business refusal — inspect `ok` (the draft loop collects failures,
   * the manual route throws `toError(result)`). On success it has created the assignment and its number links,
   * the status rows, recomputed the mirrored deadlines, created the `homework-assigned` notification and
   * published `student-deadlines-changed` — or, for a repeat within a minute, nothing of it (`repeated`).
   */
  issue(input: IssueHomeworkInput): IssueHomeworkResult;
  /**
   * The `ApiError` the manual route answers with for a failed `issue()` (`409 solvedConflict` carries `params.numbers` and
   * `details.conflictNumbers`, `400 tooManyHomeworkNumbers` — `params.max`).
   */
  toError(failure: Extract<IssueHomeworkResult, { ok: false }>): ApiError;
  /**
   * Brings `StudentTopicNumberStatus.deadlineAt` of the given numbers to "the nearest deadline among the
   * student's assignments that contain the number" (null when there is none). Call it after issuing AND after
   * cancelling a homework. Creates no rows: issuing creates them.
   */
  recomputeDeadlines(studentId: string, homeworkNumberIds: readonly string[]): void;
}

export function createHomework(
  core: MockCore,
  deps: { q: MockQueries; notify: MockNotifications; audit: MockAudit; emit: (event: RealtimeEventInput) => void },
): MockHomework {
  const { store, errors } = core;
  const { q, notify, audit, emit } = deps;

  class AlreadyIssued extends Error {}

  const recomputeDeadlines = (studentId: string, homeworkNumberIds: readonly string[]): void => {
    if (homeworkNumberIds.length === 0) return;
    const facts = store.homeworks.by("studentId", studentId).map((assignment) => ({
      deadlineAt: assignment.deadlineAt ? new Date(assignment.deadlineAt) : null,
      numbers: store.homeworkNumbers.by("assignmentId", assignment.id),
    }));
    const mirrored = computeMirroredDeadlines([...homeworkNumberIds], facts);
    const now = core.nowIso();
    for (const [homeworkNumberId, deadline] of mirrored) {
      const row = q.status(studentId, homeworkNumberId);
      const next = deadline ? deadline.toISOString() : null;
      if (row && row.deadlineAt !== next) store.statuses.update(row.id, { deadlineAt: next, updatedAt: now });
    }
  };

  /** The same homework issued to the student a moment ago: the same numbers (in any order) and deadline. */
  const findRepeatedHomework = (studentId: string, homeworkNumberIds: readonly string[], deadlineAt: IsoDateTime): HomeworkAssignment | undefined => {
    const since = new Date(core.now() - HOMEWORK_REPEAT_WINDOW_MS).toISOString();
    return store.homeworks
      .by("studentId", studentId)
      .find(
        (assignment) =>
          assignment.deadlineAt === deadlineAt &&
          assignment.createdAt >= since &&
          isSameNumberSet(
            homeworkNumberIds,
            store.homeworkNumbers.by("assignmentId", assignment.id).map((link) => link.homeworkNumberId),
          ),
      );
  };

  const issue = (input: IssueHomeworkInput): IssueHomeworkResult => {
    const texts = core.dict().apiPlanner.homeworkIssue;
    const studentId = String(input.studentId ?? "").trim();
    const preferredTopicId = String(input.topicId ?? "").trim() || null;
    const homeworkNumberIds = Array.from(new Set((input.homeworkNumberIds ?? []).map((value) => String(value ?? "").trim()).filter(Boolean)));
    const title = input.title ? input.title.trim().slice(0, LIMITS.maxTitleLength) : "";
    const deadline = input.deadlineAt instanceof Date ? input.deadlineAt : input.deadlineAt ? new Date(input.deadlineAt) : null;

    if (!studentId || homeworkNumberIds.length === 0 || !deadline || Number.isNaN(deadline.getTime()) || !isStorableDate(deadline)) {
      return { ok: false, code: "invalidData", status: 400, message: texts.invalidData };
    }
    if (homeworkNumberIds.length > MAX_HOMEWORK_NUMBERS) {
      return { ok: false, code: "tooManyHomeworkNumbers", status: 400, message: format(texts.tooManyNumbers, { max: MAX_HOMEWORK_NUMBERS }) };
    }

    const student = q.student(studentId);
    const numbers = homeworkNumberIds.map((id) => q.number(id)).filter((number) => number !== undefined);
    if (!student || numbers.length !== homeworkNumberIds.length) {
      return { ok: false, code: "studentOrNumberNotFound", status: 404, message: core.dict().apiCommon.studentOrNumberNotFound };
    }
    const topicId = pickMainTopicId(
      numbers.map((number) => number!.topicId),
      preferredTopicId,
    );
    if (!topicId) return { ok: false, code: "invalidData", status: 400, message: texts.invalidData };

    // Only SOLVED numbers are refused (GREEN — solved at once, YELLOW — solved after a self-check). A RED or
    // unmarked number can be issued again even when it already belongs to another assignment.
    const statuses = q.statusMap(studentId);
    const solved = Array.from(
      new Set(
        numbers
          .filter((number) => {
            const status = statuses.get(number!.id);
            return status === "GREEN" || status === "YELLOW";
          })
          .map((number) => number!.number),
      ),
    ).sort(compareHomeworkNumbers);
    if (solved.length > 0) {
      const template = solved.length > 1 ? texts.solvedConflictMany : texts.solvedConflictOne;
      return { ok: false, code: "solvedConflict", status: 409, conflictNumbers: solved, message: format(template, { numbers: solved.join(", ") }) };
    }

    const deadlineAt = deadline.toISOString();
    let assignmentId: string;
    let repeated: boolean;
    try {
      ({ assignmentId, repeated } = store.transaction(() => {
        const now = core.nowIso();
        const stamp = (issuedId: string): void => {
          if (!input.planParticipantId) return;
          const participant = store.participants.get(input.planParticipantId);
          // The STORED stamp decides, even when the assignment it names no longer exists.
          if (!participant || participant.issuedAssignmentId !== null) throw new AlreadyIssued();
          store.participants.update(participant.id, { issuedAssignmentId: issuedId, issuedAt: now, updatedAt: now });
        };
        const earlier = findRepeatedHomework(studentId, homeworkNumberIds, deadlineAt);
        if (earlier) {
          stamp(earlier.id);
          return { assignmentId: earlier.id, repeated: true };
        }

        const assignment = store.homeworks.insert({
          id: store.nextId("hw"),
          studentId,
          topicId,
          title: title || null,
          deadlineAt,
          issuedById: input.issuedBy?.id ?? null,
          aiEdit: null,
          createdAt: now,
          updatedAt: now,
        });
        for (const homeworkNumberId of homeworkNumberIds) {
          store.homeworkNumbers.insert({ id: store.nextId("hwn"), assignmentId: assignment.id, homeworkNumberId });
          // The status row must exist before the mirror is recomputed: recomputation creates nothing.
          if (!q.status(studentId, homeworkNumberId)) {
            store.statuses.insert({
              id: store.nextId("st"),
              studentId,
              homeworkNumberId,
              status: null,
              note: null,
              deadlineAt,
              statusChangedAt: null,
              createdAt: now,
              updatedAt: now,
            });
          }
        }
        recomputeDeadlines(studentId, homeworkNumberIds);
        stamp(assignment.id);
        return { assignmentId: assignment.id, repeated: false };
      }));
    } catch (error) {
      if (error instanceof AlreadyIssued) return { ok: false, code: "alreadyIssued", status: 409, message: texts.alreadyIssued };
      throw error;
    }
    if (repeated) return { ok: true, assignmentId, deadlineAt, homeworkNumberIds, repeated };

    // The text is rendered from params in the student's language when it is shown. All topics of the homework
    // in one line; `topicCount` picks «по теме» / «по темам».
    const topicRow = (id: string) => {
      const topic = q.topic(id);
      return topic ? { id: topic.id, title: topic.title } : null;
    };
    const topics = assignmentTopics(
      topicRow(topicId),
      numbers.map((number) => topicRow(number!.topicId)).filter((topic) => topic !== null),
    );
    notify.create({
      userId: studentId,
      type: "homework-assigned",
      params: {
        variant: "assigned",
        topic: topics.map((entry) => entry.title).join(", ") || null,
        topicCount: topics.length,
        numbers: numbers.map((number) => number!.number).sort(compareHomeworkNumbers).join(", "),
        count: homeworkNumberIds.length,
        deadlineAt,
      },
      // Straight into the homework card, not the «Мои ДЗ» list (owner 09.12.2026).
      href: homeworkHref(assignmentId),
    });
    emit({ kind: "student-deadlines-changed", studentId, topicId });
    // The site's `auditCurrentUser`: the issuing user (none for a trusted internal call).
    const actor = input.issuedBy ? q.user(input.issuedBy.id) : undefined;
    audit.write({
      category: "DATA",
      action: "homework.assign",
      actor: actor ?? null,
      targetType: "HomeworkAssignment",
      targetId: assignmentId,
      targetLabel: student.name,
      text: {
        key: input.planParticipantId ? "homework.assigned_from_plan" : "homework.assigned",
        params: { name: student.name, count: homeworkNumberIds.length, deadlineAt },
      },
      meta: { studentId, topicId, planParticipantId: input.planParticipantId ?? null },
    });

    return { ok: true, assignmentId, deadlineAt, homeworkNumberIds, repeated };
  };

  return {
    issue,
    toError(failure) {
      if (failure.code === "solvedConflict") {
        const numbers = failure.conflictNumbers ?? [];
        return errors.make({
          status: failure.status,
          code: failure.code,
          message: failure.message,
          params: { numbers: numbers.join(", ") },
          details: { conflictNumbers: numbers },
        });
      }
      return errors.make({
        status: failure.status,
        code: failure.code === "alreadyIssued" ? "homeworkAlreadyIssued" : failure.code,
        message: failure.message,
        ...(failure.code === "tooManyHomeworkNumbers" ? { params: { max: MAX_HOMEWORK_NUMBERS } } : {}),
      });
    },
    recomputeDeadlines,
  };
}
