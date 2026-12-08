/**
 * Mock member `calls` — parent calls (owner spec 06 §3, changed by docs/spec/91-sync-teacher-students.md and
 * 91-sync-developer C11). TEACHER: any student, scope «★ Избранные и занятия на неделе» or all, records calls.
 * DEVELOPER: every student, read-only. Split out of the former `groups-calls-stats` member (92 R1).
 */
import type { ParentCallsApi } from "@/api/client";
import type { IsoDateTime, ParentCallEntry, ParentCallLog, ParentCallReminder, ParentCallStudentOverview, StudentListScope } from "@/api/types";
import { LIMITS, PARENT_CALL_OUTCOMES } from "@/api/types";
import { calendarDaysBetween, resolveParentCallReminder } from "@/domain/parent-call-state";
import { matchesStudentListFilters, matchesUserSearch } from "@/domain/student-list";
import { normalizeMultilineText, normalizeSingleLineText } from "@/domain/text";

import type { MockContext } from "../context";
import type { MockUser } from "../store/schema";

const REMINDER_ORDER = { overdue: 0, due: 1, ok: 2 } as const;

export function createCalls(ctx: MockContext): ParentCallsApi {
  const { store, errors, auth, q, limits } = ctx;

  /**
   * Journal of a student, newest first: `calledAt` desc, then the later insert first (the site's `id desc`
   * on monotonic ids) — two calls saved in the same instant keep a stable order.
   */
  const callsNewestFirst = (studentId: string): ParentCallLog[] =>
    store.parentCalls
      .by("studentId", studentId)
      .map((row, index) => ({ row, index }))
      .sort((left, right) => right.row.calledAt.localeCompare(left.row.calledAt) || right.index - left.index)
      .map((entry) => entry.row);

  /** The only projection that carries the comment. */
  const toCallEntry = (call: ParentCallLog): ParentCallEntry => ({
    id: call.id,
    outcome: call.outcome,
    comment: call.comment,
    calledAt: call.calledAt,
    // null when the teacher who called was deleted.
    teacherName: q.user(call.teacherId)?.name ?? null,
  });

  /** Reminder of a student: the anchor is the newest REACHED call, else the creation of the account. */
  const reminderOf = (student: MockUser, calls: ParentCallLog[], now: Date): { reminder: ParentCallReminder; lastReachedAt: IsoDateTime | null } => {
    const lastReached = calls.find((call) => call.outcome === "REACHED");
    const reminder = resolveParentCallReminder({
      lastReachedAt: lastReached ? new Date(lastReached.calledAt) : null,
      studentCreatedAt: new Date(student.createdAt),
      now,
    });
    return { reminder, lastReachedAt: lastReached?.calledAt ?? null };
  };

  const overviewOf = (student: MockUser, now: Date): ParentCallStudentOverview => {
    const calls = callsNewestFirst(student.id);
    const { reminder, lastReachedAt } = reminderOf(student, calls, now);
    const lastAttempt = calls[0];
    // The newest entry is an unanswered attempt made after the last successful call (or there was none).
    const attemptAfterLastReached =
      lastAttempt !== undefined &&
      lastAttempt.outcome === "NO_ANSWER" &&
      (lastReachedAt === null || new Date(lastAttempt.calledAt).getTime() > new Date(lastReachedAt).getTime());

    return {
      studentId: student.id,
      studentName: student.name,
      reminder,
      studentCreatedAt: student.createdAt,
      lastReachedAt,
      attemptAfterLastReached,
      attemptDaysAgo: attemptAfterLastReached && lastAttempt ? Math.max(0, calendarDaysBetween(new Date(lastAttempt.calledAt), now)) : null,
      // The whole journal is counted; the overview carries only the newest entries.
      totalCalls: calls.length,
      history: calls.slice(0, LIMITS.parentCallHistoryShown).map(toCallEntry),
    };
  };

  return {
    async getParentCallsOverview(query) {
      const user = auth.requireStaff();
      // Opening the calls section generates the lazy reminders — DEVELOPER readers only (throttled inside).
      if (user.role === "DEVELOPER") ctx.notify.ensureParentCallReminders(user.id);

      const now = ctx.nowDate();
      const search = normalizeSingleLineText(String(query?.q ?? "")).slice(0, LIMITS.listSearchMaxLength);
      const filters = {
        activity: query?.activity === "active" || query?.activity === "inactive" ? query.activity : null,
        homework: query?.hw === "has" || query?.hw === "none" ? query.hw : null,
      };
      const all = q.allStudents();
      // TEACHER: «★ Избранные и занятия на неделе» = favorites ∪ students of his lessons for the next 7 days.
      const focus = user.role === "TEACHER" ? q.focusStudentIds(user) : new Set<string>();
      const requested: StudentListScope | null = query?.scope === "favorites" || query?.scope === "all" ? query.scope : null;
      const scope: StudentListScope =
        user.role !== "TEACHER" || search ? "all" : (requested ?? (focus.size > 0 ? "favorites" : "all"));
      const pool = scope === "favorites" ? all.filter((student) => focus.has(student.id)) : all;

      // Name order first; the sort below is stable, so equal rows keep it.
      const students = pool
        .filter((student) => matchesUserSearch(student, search))
        .filter((student) => matchesStudentListFilters(q.filterFacts(student.id), filters, now.getTime()))
        .map((student) => overviewOf(student, now))
        .sort(
          (left, right) =>
            REMINDER_ORDER[left.reminder.state] - REMINDER_ORDER[right.reminder.state] || right.reminder.daysSinceAnchor - left.reminder.daysSinceAnchor,
        );

      return {
        canRecord: user.role === "TEACHER",
        scope,
        scopeCounts: { favorites: user.role === "TEACHER" ? focus.size : 0, all: all.length },
        students,
        counts: {
          overdue: students.filter((row) => row.reminder.state === "overdue").length,
          due: students.filter((row) => row.reminder.state === "due").length,
          total: students.length,
        },
      };
    },

    async getParentCallHistory(studentId, page) {
      const user = auth.requireStaff();
      const id = ctx.validate.id(studentId);
      if (id === null) {
        return errors.fail({ status: 400, code: "studentRequired", message: (dict) => dict.apiPlanner.parentCalls.studentRequired });
      }
      // A teacher must not learn whether a foreign student exists.
      const student = ctx.guard.student(user, id);

      const calls = callsNewestFirst(student.id);
      const limit = ctx.validate.clampInteger(page?.limit, 1, LIMITS.parentCallHistoryPageSize, LIMITS.parentCallHistoryPageSize);
      let start = 0;
      const before = ctx.validate.id(page?.before);
      if (before !== null) {
        const index = calls.findIndex((call) => call.id === before);
        // SPEC-GAP: a cursor that is not a call of this student is undifferentiated bad input.
        if (index === -1) throw errors.invalidData();
        start = index + 1;
      }

      return { studentId: student.id, calls: calls.slice(start, start + limit).map(toCallEntry), hasMore: start + limit < calls.length };
    },

    async recordParentCall(input) {
      // A developer is read-only for calls (`403 unauthorized`).
      const user = auth.requireTeacher();
      limits.enforce("api:parent-calls");

      const studentId = String(input?.studentId ?? "").trim();
      const outcome: unknown = typeof input?.outcome === "string" ? input.outcome.trim() : input?.outcome;
      // Cut silently; an empty comment is stored as null.
      const comment = normalizeMultilineText(String(input?.comment ?? "")).slice(0, LIMITS.parentCallCommentMaxLength) || null;

      if (!studentId) {
        return errors.fail({ status: 400, code: "studentRequired", message: (dict) => dict.apiPlanner.parentCalls.studentRequired });
      }
      if (!ctx.validate.oneOf(outcome, PARENT_CALL_OUTCOMES)) {
        return errors.fail({ status: 400, code: "outcomeRequired", message: (dict) => dict.apiPlanner.parentCalls.outcomeRequired });
      }
      const student = ctx.guard.student(user, studentId);

      // Append-only: `calledAt` is always "now", there is no edit and no delete.
      const now = ctx.nowIso();
      const call = store.transaction(() => {
        const row = store.parentCalls.insert({ id: store.nextId("call"), studentId: student.id, teacherId: user.id, outcome, comment, calledAt: now, createdAt: now });
        // Only a successful call closes the reminders about this student; NO_ANSWER keeps the countdown.
        // …for every recipient (91-sync-developer C11).
        if (outcome === "REACHED") ctx.notify.markParentCallRemindersRead(student.id);
        return row;
      });

      return { call: toCallEntry(call), reminder: reminderOf(student, callsNewestFirst(student.id), ctx.nowDate()).reminder };
    },

  };
}
