/**
 * Student homework, photos, AI check and live lesson (owner spec 03, typed by 90-addendum-5 Part A).
 * Source: docs/spec/00-unified-contract.md §1.4.3; changed by 93-sync-student §3.1, 93-sync-whiteboard C1, 94 §2.2,
 * 95-sync-student §3.1 and 96 §2.2.
 *
 * Privacy: none of these types carries `errorKind`, `errorNote`, `injectionSuspected`, `injectionNote`,
 * `confidence`, `copySuspected` or the raw provider error — a student never receives them.
 */
import type { LessonCallView } from "./lesson-calls";
import type {
  CheckErrorCode,
  DerivedLessonStatus,
  HomeworkNumberStatus,
  IsoDateTime,
  LessonItemResult,
  SolutionCheckStatus,
  SolutionVerdict,
} from "./primitives";
import type { AttachedPhoto, PhotoRef, StoredFileRef } from "./shared";
import type { HomeworkDeadlineSummary } from "./student-study";

// ───────────────────────────── homeworks ─────────────────────────────

/** Full homework list item; extends the light {@link HomeworkDeadlineSummary}. */
export type HomeworkSummaryDto = HomeworkDeadlineSummary & {
  topicId: string;
  createdAt: IsoDateTime;
  /** 0..100 */
  solvedPercent: number;
  /** Photos attached right now. */
  photosCount: number;
  /** Server-computed attention order (03 §4.1); the list arrives already sorted by it. */
  attentionRank: 0 | 1 | 2 | 3 | 4 | 5;
  latestCheckStatus: SolutionCheckStatus | null;
  numbers: { homeworkNumberId: string; number: string; status: HomeworkNumberStatus | null }[];
};

export type StudentCheckResultDto = {
  number: string;
  homeworkNumberId: string;
  verdict: SolutionVerdict;
  /** null for UNCERTAIN. */
  recognizedAnswer: string | null;
  /** UNCERTAIN: the neutral `dict.student.uncertainComment` in the request language. */
  comment: string | null;
};

export type StudentCheckDto = {
  id: string;
  status: SolutionCheckStatus;
  /** Non-null iff `status === "FAILED"`. */
  errorCode: CheckErrorCode | null;
  createdAt: IsoDateTime;
  /** Set for DONE and FAILED. */
  checkedAt: IsoDateTime | null;
  /** Sorted by number; may be [] when DONE (no solution found on the photos — a normal outcome). */
  results: StudentCheckResultDto[];
};

/** `GET /student/homeworks`. */
export type GetHomeworksResponse = {
  serverNow: IsoDateTime;
  /** false only when the homework table is missing on the server — not an error. */
  available: boolean;
  limits: { maxPhotosPerAssignment: number };
  /** Attention-sorted by the server. */
  assignments: HomeworkSummaryDto[];
};

export type StudentHomeworkNumberDto = {
  homeworkNumberId: string;
  number: string;
  /** The number's own topic (a homework may hold several topics; the note is keyed by it). */
  topicId: string;
  topicTitle: string;
  conditionLatex: string | null;
  status: HomeworkNumberStatus | null;
  /** "" when none. */
  note: string;
  /** The number's topic tasks file (`Topic.homeworkFileId`); null → no PDF line. Never used on the lesson tab. */
  topicTasksFile: StoredFileRef | null;
  /** The number's topic theory file; non-null → the topic gets a theory link (93-sync-student §2.5). */
  topicTheoryFile: StoredFileRef | null;
};

/** `GET /student/homeworks/{assignmentId}`. */
export type GetHomeworkResponse = {
  serverNow: IsoDateTime;
  limits: { maxPhotosPerAssignment: number; noteMaxLength: 240 };
  notesEnabled: boolean;
  /** Runtime switch: AI enabled and configured. */
  aiCheckAvailable: boolean;
  assignment: Omit<HomeworkSummaryDto, "numbers"> & {
    /** Current batch, `createdAt` asc. */
    photos: AttachedPhoto[];
    latestCheck: StudentCheckDto | null;
    /** Sorted by number. */
    numbers: StudentHomeworkNumberDto[];
    /** Batches already sent for a check (`buildHomeworkPhotoGallery`, student variant). */
    photoGallery: StudentHomeworkGalleryDto;
  };
};

/** One check's photo batch. */
export type HomeworkPhotoBatchDto = { checkId: string; sentAt: IsoDateTime; status: SolutionCheckStatus; photos: PhotoRef[] };
/** Student gallery: only batches already sent for a check; `total` = photos in `checked`. */
export type StudentHomeworkGalleryDto = { checked: HomeworkPhotoBatchDto[]; total: number };

/** A bad file does not refuse the others; when every file is refused the call rejects. */
export type UploadHomeworkPhotosResult = {
  /** The photos this call attached (not those recognised as already attached by an earlier call). */
  photos: AttachedPhoto[];
  photosCount: number;
  /** Files of the request that were not attached: ready sentences with the file names; [] when all fitted. */
  rejected: string[];
};
export type DeleteHomeworkPhotoResult = { photosCount: number };
/** `check.status === "PENDING"`, `results: []`. */
export type StartHomeworkCheckResult = { check: StudentCheckDto };

/** `GET /student/homeworks/{assignmentId}/checks/latest` (poll). */
export type LatestHomeworkCheckResponse = {
  /** Newest by `createdAt`; null = never checked. */
  check: StudentCheckDto | null;
  /** Current batch after a possible detach (a DONE check consumes its photos). */
  photos: AttachedPhoto[];
  numbers: { homeworkNumberId: string; status: HomeworkNumberStatus | null }[];
  solvedCount: number;
};

// ───────────────────────────── live lesson ─────────────────────────────

export type LessonSubmissionDto = {
  id: string;
  itemId: string;
  status: SolutionCheckStatus;
  /** DONE only. */
  verdict: SolutionVerdict | null;
  /** DONE only; neutral text for UNCERTAIN. */
  comment: string | null;
  /** FAILED only. */
  errorCode: CheckErrorCode | null;
  submittedAt: IsoDateTime;
  checkedAt: IsoDateTime | null;
  /** Accepted without an AI check: a daily limit was over (site `isCheckSkipped`). DONE, verdict UNCERTAIN. */
  checkSkipped: boolean;
};

export type LessonItemDto = {
  /** `LessonAssignmentItem` id — what `submitLessonItem` takes. */
  id: string;
  order: number;
  isExtra: boolean;
  number: string;
  homeworkNumberId: string;
  topicId: string;
  topicTitle: string;
  conditionLatex: string | null;
  result: LessonItemResult | null;
  /** Latest by `submittedAt`. */
  submission: LessonSubmissionDto | null;
  /** Required, server-computed: the item accepts no more submissions. */
  closed: boolean;
  /** Required, server-computed: a submission may be sent right now. */
  canSubmit: boolean;
  /**
   * Required, server-computed (site `isLessonItemPassed`): closed, or its latest DONE submission was accepted without
   * an AI check. The extra part opens when every main item is passed.
   */
  passed: boolean;
};

export type ActiveLessonDto = {
  lessonId: string;
  /** Display title (94 R1). */
  title: string;
  startsAt: IsoDateTime;
  durationMinutes: number;
  /** `startsAt + durationMinutes` — the scheduled end. */
  endsAt: IsoDateTime;
  /** `lessonClosesAt` — end + 20 min, or `finishedAt`; submissions are accepted until then. */
  closesAt: IsoDateTime;
  joinedAt: IsoDateTime | null;
  /** `order` asc. */
  items: LessonItemDto[];
  /** Primary leader if role TEACHER, then co-leaders by join order (site `lessonLeaderNames`). */
  teacherNames: string[];
  /** The lesson's video call for this viewer; null = calls are not enabled for the lesson (96 R5). */
  call: LessonCallView | null;
};

export type UpcomingLessonDto = {
  lessonId: string;
  /** Display title (94 R1). */
  title: string;
  startsAt: IsoDateTime;
  durationMinutes: number;
  /** Primary leader if role TEACHER, then co-leaders by join order (site `lessonLeaderNames`). */
  teacherNames: string[];
  /** Topic titles only; numbers are never sent before the start. */
  topicTitles: string[];
};

/** `GET /student/lesson`. No lesson → both `active` and `upcoming` are null. */
export type GetLessonResponse = {
  serverNow: IsoDateTime;
  limits: { maxPhotosPerSubmission: 3 };
  /** Runtime switch: AI enabled, lesson checks enabled and configured. */
  lessonCheckAvailable: boolean;
  active: ActiveLessonDto | null;
  upcoming: UpcomingLessonDto | null;
  /** The newest PENDING join request whose lesson is open for work, shown only when `active` is null. */
  pendingJoinRequest: { lessonId: string; title: string; startsAt: IsoDateTime } | null;
  /**
   * The lesson (kind LESSON, the caller is a participant) whose whiteboard is open now
   * (`whiteboardPhase === "open"`) and whose start is nearest to `serverNow`; null when none. Computed whether or
   * not `active` is set (site `getStudentOpenBoardLessonId`, 94 R10).
   */
  openBoardLessonId: string | null;
};

export type JoinLessonResult = { joinedAt: IsoDateTime };
/** `submission.status` is "PENDING", or "DONE" with `checkSkipped: true`. */
export type SubmitLessonItemResult = { submission: LessonSubmissionDto };

export type LessonItemStateDto = Pick<LessonItemDto, "id" | "result" | "submission" | "closed" | "canSubmit" | "passed">;

/** `GET /student/lessons/{lessonId}/state` (poll). Valid in any status; FINISHED ends the live screen. */
export type LessonStateResponse = {
  serverNow: IsoDateTime;
  status: DerivedLessonStatus;
  /** Every item of the participant, `order` asc. */
  items: LessonItemStateDto[];
};
