/**
 * Parent calls (owner spec 06 §1.4 as changed by 91-sync-teacher-students.md §2.8, 91-sync-developer.md C11,
 * 93-sync-teacher-students.md §3.1 and 94 R4 / R12).
 * Member `calls` (92-sync-contract.md R1). The journal is one per student, shared by all teachers.
 *
 * Privacy: `ParentCallEntry.comment` is personal data — visible to TEACHER and DEVELOPER only; never logged,
 * never placed in notifications, never sent to a student.
 */
import type { IsoDateTime, ParentCallOutcome, ParentCallReminderState } from "./primitives";
import type { StudentActivityFilter, StudentHomeworkFilter, StudentListScope, StudentScopeCounts } from "./teacher-students";

export type ParentCallReminder = {
  state: ParentCallReminderState;
  /** Moscow calendar days since the last REACHED call (or since the student was created). */
  daysSinceAnchor: number;
  daysUntilDue: number;
  hasReachedCall: boolean;
};

export type ParentCallEntry = {
  id: string;
  outcome: ParentCallOutcome;
  /** PERSONAL DATA. */
  comment: string | null;
  calledAt: IsoDateTime;
  /** Shown to every reader («— {teacherName}»); null = the teacher was deleted. */
  teacherName: string | null;
};

export type ParentCallStudentOverview = {
  studentId: string;
  studentName: string;
  reminder: ParentCallReminder;
  studentCreatedAt: IsoDateTime;
  lastReachedAt: IsoDateTime | null;
  /** The latest entry is NO_ANSWER and is newer than the last REACHED call (or there is none). */
  attemptAfterLastReached: boolean;
  attemptDaysAgo: number | null;
  totalCalls: number;
  /** Newest first, ≤ 20. */
  history: ParentCallEntry[];
};

/**
 * Query of `GET /teacher/parent-calls` (92 R18, 94 R4). TEACHER and DEVELOPER: `scope` "favorites" = the viewer's
 * favorites ∪ students of the lessons he leads in the coming week (`withUpcomingLessons`); a non-empty `q`
 * searches all.
 */
export type ParentCallsQuery = {
  scope?: StudentListScope;
  q?: string;
  activity?: StudentActivityFilter;
  hw?: StudentHomeworkFilter;
};

/** `GET /teacher/parent-calls`. Rows sorted by urgency; `counts` over the returned rows. */
export type ParentCallsOverviewResponse = {
  /** TEACHER true; DEVELOPER false (read-only). */
  canRecord: boolean;
  /** The resolved scope, for both roles. */
  scope: StudentListScope;
  /** `favorites` is real for a DEVELOPER too (his own favorites). */
  scopeCounts: StudentScopeCounts;
  students: ParentCallStudentOverview[];
  counts: { overdue: number; due: number; total: number };
};

/** `GET /teacher/parent-calls/students/{studentId}/history?limit=100&before=<callId>` ([MOBILE] paging). */
export type ParentCallHistoryResponse = { studentId: string; calls: ParentCallEntry[]; hasMore: boolean };

/** `POST /teacher/parent-calls` (TEACHER, any student). `comment` ≤ 4000 chars. */
export type RecordCallRequest = {
  studentId: string;
  outcome: ParentCallOutcome;
  comment?: string;
  /** ISO instant from `parentCallMomentFor` (today / yesterday / another day ≤ 60 days back); omitted = now. */
  calledAt?: IsoDateTime;
};
/** `reminder` is a [MOBILE] convenience (the site answers `{ call }`). */
export type RecordCallResponse = { call: ParentCallEntry; reminder: ParentCallReminder };
