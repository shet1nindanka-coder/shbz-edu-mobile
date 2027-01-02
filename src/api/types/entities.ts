/**
 * Stored entities — rows of the mock store / database.
 * Source: docs/spec/00-unified-contract.md §1.2 (field comments, limits, delete rules: 09 §1.2 – §1.3;
 * visibility per role: 09 §1.5); changed by 96-sync-contract.md §2.2 and 100-sync-contract.md §7.3.
 *
 * NEVER returned as is: responses are projections (the DTO / Response / Model / Item types of the owner
 * files). An entity name is never reused for a projection, and a field the caller's role may not see is
 * absent from the DTO type.
 *
 * Schema-only tables with no code and no screens stay out of the mobile domain layer: `Test*`, `TopicMastery`.
 */
import type { LessonCallsMode } from "@/domain/lesson-call";

import type { ConsentGivenBy, SchoolOffReason } from "./consent";
import type { LegalDocumentSlug } from "./legal";
import type {
  AssignmentReason,
  AttendanceStatus,
  AuditCategory,
  ErrorKind,
  HomeworkNumberStatus,
  IsoDateTime,
  JoinRequestStatus,
  LessonItemResult,
  LessonKind,
  LessonStatus,
  Locale,
  NotificationType,
  ParentCallOutcome,
  PlanErrorCode,
  PlanErrorRaw,
  ProgressDecisionReason,
  ProgressSource,
  ReasoningEffort,
  SolutionCheckStatus,
  SolutionVerdict,
  Subject,
  UserRole,
} from "./primitives";

// ───────────────────────────── people ─────────────────────────────

export interface User {
  id: string;
  name: string;
  /** The LOGIN (not necessarily a mailbox). */
  email: string;
  role: UserRole;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface StudentProfile {
  id: string;
  userId: string;
  subject: Subject | null;
  grade: number | null;
  levelScore: number | null;
  placedAt: IsoDateTime | null;
  /** 1..10, set by the teacher; hint for the AI planner. Never to STUDENT. */
  speed: number | null;
  /** Teacher's hint for the AI planner (≤ 300 chars). Never to STUDENT. */
  aiNote: string | null;
  /** AI summary for «Об ученике» (three short paragraphs). Staff only. */
  aiPortrait: string | null;
  portraitUpdatedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/**
 * A teacher's star on a student (students are shared by the platform; favorites only scope the teacher's
 * lists). Primary key (teacherId, studentId); deleted with either user. A created student lands in the
 * creator's favorites.
 */
export interface TeacherFavoriteStudent {
  teacherId: string;
  studentId: string;
  createdAt: IsoDateTime;
}

/**
 * One answer about the pupil's data and the AI (100 §4; site model `ConsentAnswer`, field by field): his own, his parent's by the personal
 * link, or the school's. Append-only — a new answer closes the open one of the SAME side —, outlives the pupil (name and login are a
 * snapshot) and is deleted three years after it ended. Staff only; a pupil never gets a name of another side.
 */
export interface ConsentAnswer {
  id: string;
  studentId: string | null;
  studentName: string;
  studentLogin: string;
  givenBy: ConsentGivenBy;
  signerName: string;
  aiAllowed: boolean;
  /** The parent has withdrawn the whole consent. */
  withdrawal: boolean;
  /** Only of the school. */
  reason: SchoolOffReason | null;
  /** The version of the text that was shown. */
  version: string;
  /** Answered by the parent's link in a browser the pupil has signed in in. */
  studentDevice: boolean;
  createdAt: IsoDateTime;
  /** Who had sent the link this answer came by, and when: a snapshot, the mark on the link itself is overwritten. */
  linkSentAt: IsoDateTime | null;
  linkSentByName: string | null;
  endedAt: IsoDateTime | null;
  endedReason: "replaced" | "withdrawn" | "cancelled" | "account-deleted" | null;
  endedByName: string | null;
}

/** The parent's personal link, one per pupil. `parentToken` is the right to answer for him: never logged, never in a journal row. */
export interface ConsentLink {
  studentId: string;
  parentToken: string;
  sentAt: IsoDateTime | null;
  sentByName: string | null;
  remindedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

/** A teacher or a developer has accepted a document of the platform (100 §8.1). Append-only, outlives the account. */
export interface LegalAcceptance {
  id: string;
  userId: string | null;
  userName: string;
  userLogin: string;
  document: LegalDocumentSlug;
  version: string;
  acceptedAt: IsoDateTime;
  userGoneAt: IsoDateTime | null;
}

/** Append-only journal of calls to parents. */
export interface ParentCallLog {
  id: string;
  studentId: string;
  teacherId: string | null;
  outcome: ParentCallOutcome;
  /** PERSONAL DATA: any TEACHER and DEVELOPER only; never to a student, never logged, never in notifications. */
  comment: string | null;
  calledAt: IsoDateTime;
  createdAt: IsoDateTime;
}

// ───────────────────────────── content ─────────────────────────────

/** File metadata. `storageKey` is server-only and not part of the mobile model. */
export interface StoredFile {
  id: string;
  originalName: string;
  mimeType: string;
  /** bytes */
  size: number;
  uploadedAt: IsoDateTime;
  uploadedById: string;
}

/** Shared topic — never attached to a single student. */
export interface Topic {
  id: string;
  title: string;
  description: string;
  displayOrder: number;
  subject: Subject;
  grade: number | null;
  theoryFileId: string | null;
  homeworkFileId: string | null;
  /** Never to STUDENT. */
  answersFileId: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/** A problem inside a topic. Unique on (topicId, number). */
export interface TopicHomeworkNumber {
  id: string;
  topicId: string;
  /** Digits; leading zeros are significant ("010203"). Compared by the normalised form. */
  number: string;
  displayOrder: number;
  conditionLatex: string | null;
  /** Never to STUDENT. */
  answerLatex: string | null;
  answerFileId: string | null;
  estimatedMinutes: number | null;
  usableInDiagnostic: boolean;
}

// ───────────────────────────── per-student progress ─────────────────────────────

/** Per-student state of one number. Unique on (studentId, homeworkNumberId). */
export interface StudentTopicNumberStatus {
  id: string;
  studentId: string;
  homeworkNumberId: string;
  status: HomeworkNumberStatus | null;
  note: string | null;
  deadlineAt: IsoDateTime | null;
  /** Set on every status write, including a manual clear; rows with it are never deleted. */
  statusChangedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface ProgressEventContext {
  lessonId?: string;
  itemId?: string;
  assignmentId?: string;
  checkId?: string;
  submissionId?: string;
  verdict?: SolutionVerdict;
  lessonResult?: LessonItemResult | null;
  checkStartedAt?: IsoDateTime;
  /** Source `teacher`, marked on the card of `assignmentId`: up to which photo the teacher had seen the solution (99 §5.2). */
  photosSeenAt?: IsoDateTime;
}

/** One entry of the per-number progress history (kept until the student / number is deleted). */
export interface ProgressStatusEvent {
  id: string;
  createdAt: IsoDateTime;
  studentId: string;
  homeworkNumberId: string;
  source: ProgressSource;
  previousStatus: HomeworkNumberStatus | null;
  requestedStatus: HomeworkNumberStatus | null;
  status: HomeworkNumberStatus | null;
  decision: ProgressDecisionReason;
  actorId: string | null;
  actorName: string | null;
  actorRole: UserRole | null;
  context: ProgressEventContext;
}

// ───────────────────────────── homework ─────────────────────────────

/** Stored JSON `HomeworkAssignment.aiEdit` — state of the last AI edit requested by a teacher (lib/homework-edit.ts). Never sent as is. */
export type HomeworkAiEditState = {
  status: "pending" | "done" | "failed";
  requestedAt: IsoDateTime;
  finishedAt?: IsoDateTime;
  instruction: string;
  topicIds: string[];
  error?: PlanErrorCode;
  summary?: string | null;
  removed?: number;
  added?: number;
};

export interface HomeworkAssignment {
  id: string;
  studentId: string;
  /** MAIN topic = the topic of most numbers (`pickMainTopicId`); numbers may come from several topics. */
  topicId: string;
  /** Own title; null = the label «ДЗ N · Тема» (of the first one of a topic «ДЗ · Тема», 102 · 1.10) is built when shown. */
  title: string | null;
  deadlineAt: IsoDateTime | null;
  /** Who issued it (SetNull on delete). A TEACHER may cancel / AI-edit only his own (or a null-issuer) homework. */
  issuedById: string | null;
  aiEdit: HomeworkAiEditState | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface HomeworkAssignmentNumber {
  id: string;
  assignmentId: string;
  homeworkNumberId: string;
}

/** A solution photo attached to a homework right now (not yet consumed by a DONE check). */
export interface HomeworkSubmissionPhoto {
  id: string;
  assignmentId: string;
  fileId: string;
  createdAt: IsoDateTime;
}

export interface HomeworkCheck {
  id: string;
  assignmentId: string;
  status: SolutionCheckStatus;
  /** 1 while the check is PENDING / CHECKING (at most one running check per assignment), else null. */
  activeSlot: 1 | null;
  modelUsed: string | null;
  /** Raw provider / server text. Staff only; a student receives `CheckErrorCode` instead. */
  error: string | null;
  createdAt: IsoDateTime;
  checkedAt: IsoDateTime | null;
}

/** Snapshot of a photo that a check consumed. */
export interface HomeworkCheckPhoto {
  id: string;
  checkId: string;
  fileId: string;
  order: number;
}

export interface HomeworkCheckResult {
  id: string;
  checkId: string;
  homeworkNumberId: string;
  verdict: SolutionVerdict;
  recognizedAnswer: string | null;
  comment: string | null;
  /** Diagnostics below: never to STUDENT. */
  confidence: number | null;
  copySuspected: boolean;
  copyReason: string | null;
  errorKind: ErrorKind | null;
  errorNote: string | null;
  injectionSuspected: boolean;
  injectionNote: string | null;
}

// ───────────────────────────── lessons and homework drafts ─────────────────────────────

/** Stored JSON of a kind=LESSON row; never part of any response. `outputLocale` is OPTIONAL (rows without it exist; readers default to "ru"). */
export interface LessonPlanParams {
  title: string;
  durationMinutes: number;
  topicIds: string[];
  teacherNote: string;
  outputLocale?: Locale;
  /** participantId → when its set was last edited by hand (`withManualEdit`, 93-sync-lessons §3.1). Mock-internal. */
  manualEdits?: Record<string, IsoDateTime>;
}

/** Stored JSON of a kind=HOMEWORK row; never part of any response. `title` = own title only ("" when auto). */
export interface HomeworkPlanParams {
  title: string;
  /** Main topic; null until the first generation sets it. */
  topicId: string | null;
  /** Legacy explicit topics (≤ 6, the first is main); [] = the AI resolves topics from the comment. */
  topicIds: string[];
  deadlineAt: IsoDateTime;
  teacherNote: string;
  sourceLessonId: string | null;
  dailyMinutes: number;
  outputLocale?: Locale;
  /** participantId → when its set was last edited by hand, as on a lesson (98 §4.2). Mock-internal. */
  manualEdits?: Record<string, IsoDateTime>;
}

/** Personal AI params of one participant, set on the board (lib/lesson-plan.ts); override the lesson's topics and note. */
export type ParticipantPlanParams = { topicIds: string[]; teacherNote: string; addCount?: number; edit?: true };

/** A lesson plan OR a homework draft, told apart by `kind`. */
export interface Lesson {
  id: string;
  title: string;
  /** The title was generated («Математика, суббота 18:00» / «ДЗ · Тема»); recomputed on reschedule / topic. */
  autoTitle: boolean;
  subject: Subject;
  /** Primary leader; null = no leader (open lesson not taken yet, or its teacher was deleted). Co-leaders: `LessonCoTeacher`. */
  teacherId: string | null;
  /** Open lesson with sign-up (kind LESSON only). */
  isOpen: boolean;
  /** Seats of an open lesson; null = unlimited. */
  capacity: number | null;
  /** Drafts: the main topic (null until the first generation). */
  topicId: string | null;
  /** STORED status; the wire carries `DerivedLessonStatus`. */
  status: LessonStatus;
  kind: LessonKind;
  /** Drafts only. */
  deadlineAt: IsoDateTime | null;
  /** 15..240, default 60 */
  durationMinutes: number;
  planParams: LessonPlanParams | HomeworkPlanParams | null;
  startsAt: IsoDateTime | null;
  startedAt: IsoDateTime | null;
  /** Early finish by the teacher. */
  finishedAt: IsoDateTime | null;
  /** Attendance marks of students deleted after the lesson: it stays held, the teachers' hours do not change. Never on the wire. */
  goneAttendance: AttendanceStatus[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface LessonParticipant {
  id: string;
  lessonId: string;
  studentId: string;
  attendance: AttendanceStatus;
  speed: number | null;
  /** Personal AI params from the board; null = the lesson's params. */
  planParams: ParticipantPlanParams | null;
  /** Drafts: id of the issued `HomeworkAssignment` (no FK — cancelling the homework keeps the draft). */
  issuedAssignmentId: string | null;
  issuedAt: IsoDateTime | null;
  planSummary: string | null;
  planGeneratedAt: IsoDateTime | null;
  planError: PlanErrorRaw;
  joinedAt: IsoDateTime | null;
  queueOrder: number | null;
  helpedAt: IsoDateTime | null;
  /** A leader removed the student from the video call; no pass for 12 h or until he is let back. Never on the wire. */
  callRemovedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface LessonAssignmentItem {
  id: string;
  participantId: string;
  homeworkNumberId: string;
  order: number;
  reason: AssignmentReason;
  forReview: boolean;
  minutes: number | null;
  comment: string | null;
  /** Part of the additional (extra) section of a lesson plan. */
  isExtra: boolean;
  result: LessonItemResult | null;
  createdAt: IsoDateTime;
}

export interface LessonItemSubmission {
  id: string;
  itemId: string;
  status: SolutionCheckStatus;
  activeSlot: 1 | null;
  verdict: SolutionVerdict | null;
  recognizedAnswer: string | null;
  comment: string | null;
  confidence: number | null;
  errorKind: ErrorKind | null;
  errorNote: string | null;
  injectionSuspected: boolean;
  injectionNote: string | null;
  modelUsed: string | null;
  error: string | null;
  submittedAt: IsoDateTime;
  checkedAt: IsoDateTime | null;
}

/** A second leader of a lesson; order of joining = `createdAt`. Unique (lessonId, teacherId). */
export interface LessonCoTeacher {
  lessonId: string;
  teacherId: string;
  createdAt: IsoDateTime;
}

/** A student asking to join an open lesson that has already started. Unique (lessonId, studentId). */
export interface LessonJoinRequest {
  id: string;
  lessonId: string;
  studentId: string;
  status: JoinRequestStatus;
  createdAt: IsoDateTime;
  decidedAt: IsoDateTime | null;
}

/** At most 3 per submission. */
export interface LessonSubmissionPhoto {
  id: string;
  submissionId: string;
  fileId: string;
  order: number;
}

// ───────────────────────────── notifications, audit, settings, session ─────────────────────────────

export type NotificationParams = Record<string, string | number | boolean | null>;

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType | string;
  /** Russian snapshot; the wire item is rendered for the request language. */
  title: string;
  body: string | null;
  /** Site path. */
  href: string | null;
  params: NotificationParams | null;
  readAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface AuditLog {
  id: string;
  createdAt: IsoDateTime;
  category: AuditCategory;
  action: string;
  outcome: "ok" | "failed";
  actorId: string | null;
  actorName: string | null;
  actorRole: UserRole | null;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  summary: string | null;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Decimal as a string. */
  costRub: string | null;
  durationMs: number | null;
  error: string | null;
  meta: Record<string, unknown> | null;
  clientIp: string | null;
}

/** Runtime settings managed from the developer panel. DEVELOPER only. */
export interface SiteSettings {
  aiEnabled: boolean;
  aiModel: string;
  aiShortlistModel: string;
  aiReasoningEffort: ReasoningEffort;
  aiMinConfidence: number;
  aiDailyLimit: number;
  aiPerStudentHourlyLimit: number;
  aiCheckConcurrency: number;
  photoRetentionDays: number;
  maxPhotosPerAssignment: number;
  completedChecksKept: number;
  lessonPlanEnabled: boolean;
  lessonPlanShortlistSize: number;
  lessonPlanMaxItems: number;
  lessonPlanConcurrency: number;
  aiPlanDailyLimit: number;
  homeworkPlanEnabled: boolean;
  homeworkPlanMaxItems: number;
  homeworkPlanShortlistSize: number;
  lessonCheckEnabled: boolean;
  lessonCheckDailyLimit: number;
  lessonCheckPerStudentHourlyLimit: number;
  lessonIdleWarnMinutes: number;
  lessonIdleAlertMinutes: number;
  loginHelpContact: string;
  /** Model of the solution checks; blank = `aiModel` (owner 22.12.2026). */
  aiCheckModel: string;
  aiCheckReasoningEffort: ReasoningEffort;
  /** Who has the lesson video call: nobody, the lessons of the picked teachers, everybody. */
  lessonCallsMode: LessonCallsMode;
  /** Ids of the picked teachers joined with «,» (`parseIdList`), as the site stores them. */
  lessonCallTeacherIds: string;
}

/** Mock session row (server: `Session` table, token stored hashed). TTL 30 days from the last visit (owner 22.12.2026). */
export interface Session {
  id: string;
  token: string;
  userId: string;
  expiresAt: IsoDateTime;
  createdAt: IsoDateTime;
}
