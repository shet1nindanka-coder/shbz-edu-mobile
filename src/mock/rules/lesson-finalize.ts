/**
 * Lazy closing of the results of a finished lesson — the mock port of the site's `lib/lesson-finalize.ts`
 * (docs/spec/05-teacher-lessons-plans.md §4.6, 09 §2.8 `les_g_unfinalized`; 96 R15) — and the presence of a student at
 * a lesson, the port of `lib/lesson-presence.ts` (96 R12, 95-sync-student M13).
 *
 * Start and end of a lesson follow the schedule, so there is no "finished" event. Every read that shows
 * lessons (the teacher's list and board, the student's Lesson tab, the student card, attendance) first calls
 * `finalizeDue(scope)`: for lessons that ended within the last 48 hours and are not closed yet, an unmarked
 * item with a submission becomes NOT_SOLVED, one without becomes SKIPPED, an unmarked participant gets PRESENT /
 * ABSENT by activity, and the stored `Lesson.status` becomes FINISHED — the "results are closed" mark.
 *
 * Two kinds of items get no result here:
 * - a check is still running: its verdict decides. The lesson is then NOT marked as closed — a check may end
 *   «не распознано» or fail, and the next lazy call within the 48 hours closes the rest;
 * - the solution waits for the teacher (`needsTeacherVerdict`: accepted without an AI check, or an inscription for the
 *   AI on the photo): «не решил» would not be true, so it stays without a result for good.
 */
import type { AttendanceStatus, Lesson, LessonItemResult } from "@/api/types";
import { LIMITS } from "@/api/types";
import { decideEndOfLessonAttendance } from "@/domain/attendance";
import { decideEndOfLessonResult, needsTeacherVerdict } from "@/domain/lesson-live";
import { LESSON_OPEN_AFTER_MS, deriveLessonStatus, lessonClosesAt } from "@/domain/lesson-status";

import type { MockAudit } from "./audit";
import type { MockCore } from "./core";
import type { MockProgress } from "./progress";
import type { MockQueries } from "./queries";
import type { RealtimeEventInput } from "./realtime";

export type FinalizeScope = {
  /** Only this lesson. */
  lessonId?: string;
  /** Lessons this teacher leads or co-leads (`lessonLedBy`). */
  teacherId?: string;
  /** Lessons this student takes part in. */
  studentId?: string;
};

/** `finalized` — this pass marked something or closed the lesson; false for a pass that found nothing to do. */
export type FinalizeResult = { finalized: boolean; notSolved: number; skipped: number; attendance: number };

/** Outcome of a presence mark: `not_found` — not a participant of such a LESSON; `not_active` — not open for work now. */
export type PresenceResult = "ok" | "not_found" | "not_active";

export interface MockLessons {
  /**
   * Closes the results of every recently finished lesson in the scope (an empty scope = all lessons — what a
   * developer's read uses). Idempotent; call it at the start of each method that returns lessons.
   */
  finalizeDue(scope?: FinalizeScope): void;
  /** Closes the results of one lesson if it is finished and not closed yet. Idempotent. */
  finalize(lessonId: string): FinalizeResult;
  /**
   * «Ученик на занятии» — said by the «Занятие» tab and by a hand-in: `joinedAt` when it was null and UNKNOWN → PRESENT,
   * with one `lesson-activity` on the first mark. An attendance set by the teacher is never overwritten, and
   * `LessonParticipant.updatedAt` does not move (it is the time of the last AI selection request).
   */
  markPresence(studentId: string, lessonId: string): PresenceResult;
  /**
   * The same along the way of another action — the whiteboard (each successful call, the stream every 20 s) and a pass
   * into the video call: silent, for STUDENTs and for a lesson that is open for work only. Cheap to call on every action:
   * once the student is marked it writes nothing (the site remembers the mark for 5 minutes to spare its database).
   * Never called for the scripted people of the board and of the call.
   */
  notePresence(userId: string, lessonId: string): void;
}

/** Upper bound of a lesson's duration (`MAX_DURATION_MINUTES`), used to pre-filter candidates. */
const MAX_LESSON_DURATION_MS = LIMITS.lessonDurationMinutes.max * 60_000;
const NOTHING: FinalizeResult = { finalized: false, notSolved: 0, skipped: 0, attendance: 0 };

export function createLessons(
  core: MockCore,
  deps: {
    q: MockQueries;
    progress: MockProgress;
    audit: MockAudit;
    emit: (event: RealtimeEventInput) => void;
    /** `ctx.submissions.dropLostChecks`: a check nobody works on would hold the lesson open for good. */
    dropLostChecks: (lessonId: string) => void;
    /** `ctx.lessonCalls.refresh`: who comes into the class comes into its call. */
    refreshCall: (lessonId: string) => void;
  },
): MockLessons {
  const { store } = core;
  const { q, progress, audit, emit } = deps;

  const finalize = (lessonId: string): FinalizeResult => {
    const before = store.lessons.get(lessonId);
    if (!before || before.kind !== "LESSON" || before.status === "FINISHED") return NOTHING;
    if (deriveLessonStatus(before, core.now()) !== "FINISHED") return NOTHING;
    deps.dropLostChecks(lessonId);
    const lesson = store.lessons.get(lessonId) ?? before;

    let notSolved = 0;
    let skipped = 0;
    let attendanceCount = 0;
    let waitingForCheck = false;

    store.transaction(() => {
      for (const participant of store.participants.by("lessonId", lesson.id)) {
        const items = q.items(participant.id);
        const submissionsByItem = new Map(items.map((item) => [item.id, q.submissions(item.id)] as const));
        // Not marked by the teacher: "present" on any activity (opened the Lesson tab, handed something in), else "absent".
        const hadActivity = participant.joinedAt !== null || items.some((item) => (submissionsByItem.get(item.id)?.length ?? 0) > 0);
        const attendance: AttendanceStatus | null = decideEndOfLessonAttendance({ current: participant.attendance, hadActivity });

        for (const item of items) {
          const submissions = submissionsByItem.get(item.id) ?? [];
          const latest = submissions[submissions.length - 1];
          const hasPendingCheck = submissions.some((submission) => submission.status === "PENDING" || submission.status === "CHECKING");
          const decision = decideEndOfLessonResult({
            currentResult: item.result,
            hasSubmission: submissions.length > 0,
            hasPendingCheck,
            needsTeacher: latest !== undefined && needsTeacherVerdict(latest),
          });
          waitingForCheck ||= item.result === null && hasPendingCheck;
          if (!decision) continue;
          const result: LessonItemResult = decision === "SKIPPED" ? "SKIPPED" : "NOT_SOLVED";
          store.lessonItems.update(item.id, { result });
          progress.write({
            source: "lesson_end",
            result,
            studentId: participant.studentId,
            homeworkNumberId: item.homeworkNumberId,
            references: { lessonId: lesson.id, itemId: item.id },
          });
          if (result === "NOT_SOLVED") notSolved += 1;
          else skipped += 1;
        }

        if (attendance) {
          store.participants.update(participant.id, { attendance });
          attendanceCount += 1;
        }
      }
      if (!waitingForCheck) store.lessons.update(lesson.id, { status: "FINISHED", updatedAt: core.nowIso() });
    });

    const changed = notSolved + skipped > 0 || attendanceCount > 0;
    // While a check runs the lazy closing repeats on every read: a pass that did nothing leaves no journal row.
    if (!changed && waitingForCheck) return NOTHING;

    if (changed) {
      emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId });
      // Each student sees his «не успел» / «не решил» without a reload (a student's event carries his id).
      for (const participant of store.participants.by("lessonId", lesson.id)) {
        emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });
      }
    }
    audit.write({
      category: "DATA",
      action: "lesson.auto_results",
      // No actor, as on the site (lib/lesson-finalize.ts): the system name is written only on the
      // per-number progress.status rows, so the journal shows «—» here.
      targetType: "Lesson",
      targetId: lesson.id,
      targetLabel: lesson.title,
      text: { key: "lesson.auto_results", params: { notSolved, skipped, attendance: attendanceCount } },
      meta: { notSolved, skipped, attendance: attendanceCount },
    });

    return { finalized: true, notSolved, skipped, attendance: attendanceCount };
  };

  const markPresence = (studentId: string, lessonId: string): PresenceResult => {
    const lesson = store.lessons.get(lessonId);
    const participant = lesson?.kind === "LESSON" ? q.participantOf(lesson.id, studentId) : undefined;
    if (!lesson || !participant) return "not_found";
    if (deriveLessonStatus(lesson, core.now()) !== "ACTIVE") return "not_active";
    if (participant.joinedAt !== null) return "ok";
    store.participants.update(participant.id, {
      joinedAt: core.nowIso(),
      ...(participant.attendance === "UNKNOWN" ? { attendance: "PRESENT" as const } : {}),
    });
    emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId });
    deps.refreshCall(lesson.id);
    return "ok";
  };

  return {
    finalize,
    markPresence,
    notePresence(userId, lessonId) {
      if (store.users.get(userId)?.role === "STUDENT") markPresence(userId, lessonId);
    },
    finalizeDue(scope = {}) {
      const now = core.now();
      const windowStart = now - LIMITS.lessonFinalizeWindowMs;
      const candidates = (scope.lessonId ? [store.lessons.get(scope.lessonId)] : store.lessons.all()).filter(
        (lesson): lesson is Lesson => {
          if (!lesson || lesson.kind !== "LESSON" || lesson.status === "FINISHED") return false;
          if (scope.teacherId && !q.isLessonLedBy(lesson, scope.teacherId)) return false;
          if (scope.studentId && !q.participantOf(lesson.id, scope.studentId)) return false;
          const finished = lesson.finishedAt ? new Date(lesson.finishedAt).getTime() : Number.NaN;
          const starts = lesson.startsAt ? new Date(lesson.startsAt).getTime() : Number.NaN;
          // The window keeps historical lessons, marked (or not) before live lessons existed, from getting red statuses retroactively.
          return finished >= windowStart || (starts <= now && starts >= windowStart - MAX_LESSON_DURATION_MS - LESSON_OPEN_AFTER_MS);
        },
      );

      for (const lesson of candidates.slice(0, 50)) {
        if (deriveLessonStatus(lesson, now) !== "FINISHED") continue;
        // The 48 hours run from the moment the lesson stopped taking solutions.
        if ((lessonClosesAt(lesson)?.getTime() ?? 0) < windowStart) continue;
        finalize(lesson.id);
      }
    },
  };
}
