/**
 * Mock member `calls` — parent calls (owner spec 06 §3, changed by docs/spec/91-sync-teacher-students.md,
 * 91-sync-developer C11 and 93-sync-teacher-students §2.12 / §3.4 rules 9–11; 94 R4, R12). Both staff roles read
 * every student with the scope «★ Избранные и занятия на неделе» (the viewer's own favorites ∪ students of the
 * lessons he leads this week) or all; only a TEACHER records calls, a DEVELOPER reads. Split out of the former
 * `groups-calls-stats` member (92 R1).
 */
import type { ParentCallsApi } from "@/api/client";
import type { IsoDateTime, ParentCallEntry, ParentCallLog, ParentCallReminder, ParentCallStudentOverview, StudentListScope } from "@/api/types";
import { LIMITS, PARENT_CALL_OUTCOMES } from "@/api/types";
import { calendarDaysBetween, resolveParentCallDate, resolveParentCallReminder } from "@/domain/parent-call-state";
import { matchesStudentListFilters, matchesUserSearch } from "@/domain/student-list";
import { normalizeMultilineText, normalizeSingleLineText } from "@/domain/text";

import type { MockContext } from "../context";
import type { MockUser } from "../store/schema";

const REMINDER_ORDER = { overdue: 0, due: 1, ok: 2 } as const;

export function createCalls(ctx: MockContext): ParentCallsApi {
  const { store, errors, auth, q, limits } = ctx;

  /**
   * Journal of a student, newest first: `calledAt` desc, ties by `createdAt` desc, then the later insert first
   * (the site's `id desc` on monotonic ids). A call recorded for an earlier day lands below a newer one.
   */
  const callsNewestFirst = (studentId: string): ParentCallLog[] =>
    store.parentCalls
      .by("studentId", studentId)
      .map((row, index) => ({ row, index }))
      .sort(
        (left, right) =>
          right.row.calledAt.localeCompare(left.row.calledAt) ||
          right.row.createdAt.localeCompare(left.row.createdAt) ||
          right.index - left.index,
      )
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

  /** Reminder of a student: the anchor is the newest REACHED call by `calledAt`, else the creation of the account. */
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
      studentLogin: student.email,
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
      // «★ Избранные и занятия на неделе» for BOTH staff roles (93-sync-teacher-students §3.4 rule 9, 94 R4): the
      // viewer's own favorites ∪ students of the lessons he leads or co-leads now … +7 days. Not
      // `q.focusStudentIds`, which stays «every student» for a developer (home, realtime).
      const focus = q.callsFocusIds(user);
      const requested: StudentListScope | null = query?.scope === "favorites" || query?.scope === "all" ? query.scope : null;
      // A search always looks through everybody; without a choice the list opens on the focus while it has anyone.
      const scope: StudentListScope = search ? "all" : (requested ?? (focus.size > 0 ? "favorites" : "all"));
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
        scopeCounts: { favorites: focus.size, all: all.length },
        students,
        counts: {
          overdue: students.filter((row) => row.reminder.state === "overdue").length,
          due: students.filter((row) => row.reminder.state === "due").length,
          total: students.length,
        },
        // SYNC-TODO(teacher-students): portions of `show`, the linked student, `counts` over the selection (95 §3.5).
        nextShow: null,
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
      // A developer is read-only for calls (`403 unauthorized`, 94 R4).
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
      // The day of the call (owner 09.12.2026; 94 R12): omitted = now, never in the future (a few minutes of
      // clock skew are clamped to now), at most 60 days back (+1 day of slack for the device's zone). The site
      // checks it before it looks the student up.
      const callDate = resolveParentCallDate(input?.calledAt, ctx.nowDate());
      if (!callDate.ok) {
        if (callDate.code === "future") {
          return errors.fail({ status: 400, code: "callDateFuture", message: (dict) => dict.apiPlanner.parentCalls.dateFuture });
        }
        if (callDate.code === "too_old") {
          return errors.fail({ status: 400, code: "callDateTooOld", message: (dict) => dict.apiPlanner.parentCalls.dateTooOld });
        }
        return errors.fail({ status: 400, code: "callDateInvalid", message: (dict) => dict.apiPlanner.parentCalls.dateInvalid });
      }
      const student = ctx.guard.student(user, studentId);

      // Append-only: there is no edit and no delete. `createdAt` is the moment of the write, `calledAt` the
      // moment the teacher chose.
      const now = ctx.nowIso();
      const calledAt = callDate.calledAt.toISOString();
      const call = store.transaction(() => {
        const row = store.parentCalls.insert({ id: store.nextId("call"), studentId: student.id, teacherId: user.id, outcome, comment, calledAt, createdAt: now });
        // Only a successful call closes the reminders about this student; NO_ANSWER keeps the countdown.
        // …for every recipient (91-sync-developer C11).
        if (outcome === "REACHED") ctx.notify.markParentCallRemindersRead(student.id);
        // The journal names the student and the outcome; the comment is personal data and never goes there.
        ctx.audit.write({
          category: "DATA",
          action: "parent_call.record",
          actor: user,
          targetType: "User",
          targetId: student.id,
          targetLabel: student.name,
          text: { key: outcome === "REACHED" ? "parent_call.reached" : "parent_call.no_answer", params: { name: student.name } },
          meta: { studentId: student.id, callId: row.id, outcome, calledAt },
        });
        return row;
      });

      return { call: toCallEntry(call), student: overviewOf(student, ctx.nowDate()) };
    },
  };
}
