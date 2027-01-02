/**
 * Student homework, photos, AI check and live lesson (owner spec 03, typed by 90-addendum-5 Part A).
 * Source: docs/spec/00-unified-contract.md §1.4.3; changed by 93-sync-student §3.1, 93-sync-whiteboard C1, 94 §2.2,
 * 95-sync-student §3.1, 96 §2.2 and 100 §7.3.
 *
 * Privacy: none of these types carries `errorKind`, `errorNote`, `injectionSuspected`, `injectionNote`,
 * `confidence`, `copySuspected` or the raw provider error — a student never receives them.
 */
import type { LessonCallView } from "./lesson-calls";
import type {
  AiMode,
  AiOff,
  CheckErrorCode,
  DerivedLessonStatus,
  HomeworkNumberStatus,
  IsoDateTime,
  LessonItemResult,
  SolutionCheckStatus,
  SolutionVerdict,
} from "./primitives";
import type { AttachedPhoto, LessonNaming, PhotoRef, StoredFileRef } from "./shared";
import type { HomeworkDeadlineSummary } from "./student-study";

// ───────────────────────────── homeworks ─────────────────────────────

/** What a pupil's homework says of the mark at one of its numbers, in the list and on the page (102 · 2.9). */
export type HomeworkNumberMark = {
  status: HomeworkNumberStatus | null;
  /**
   * [MOBILE] The «не решено» is older than this homework: nobody has judged the number since it was given, and no teacher has looked at its photos.
   * A homework that came today then began with half a red bar for what was written in autumn; the page shows such a number as not marked. Only red: green
   * and yellow are counted, and «1/3» must stay true. Not sent by the site — absent, nothing is hidden.
   */
  markedBefore?: boolean;
};

/** Full homework list item; extends the light {@link HomeworkDeadlineSummary}. */
export type HomeworkSummaryDto = HomeworkDeadlineSummary & {
  topicId: string;
  createdAt: IsoDateTime;
  /** 0..100 */
  solvedPercent: number;
  /** Photos attached right now. */
  photosCount: number;
  /** A teacher has marked a number of this homework after the last attached photo: they are seen, nothing of it waits (100 §3). */
  photosReviewed: boolean;
  /**
   * [MOBILE] Everything attached was there while somebody was against the AI: it was handed in to the teacher as it was, and it stays handed in when the
   * AI is allowed later (100 §3.2, CORRECTION). Without it «сдано, ждёт проверки» turned back into «фото не сдано» in every list the moment he allowed
   * it. Not sent by the site: a server that does not know it leaves the site's behaviour.
   */
  sentWithoutAi: boolean;
  /** Server-computed attention order (03 §4.1); the list arrives already sorted by it. */
  attentionRank: 0 | 1 | 2 | 3 | 4 | 5;
  latestCheckStatus: SolutionCheckStatus | null;
  numbers: ({ homeworkNumberId: string; number: string } & HomeworkNumberMark)[];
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
  /** Of homework. */
  aiMode: AiMode;
  /** `homeworkPhotoLimit`: the panel's setting while an AI checks, else 30 (`MAX_HOMEWORK_PHOTOS`). */
  limits: { maxPhotosPerAssignment: number };
  /** Attention-sorted by the server. */
  assignments: HomeworkSummaryDto[];
};

export type StudentHomeworkNumberDto = HomeworkNumberMark & {
  homeworkNumberId: string;
  number: string;
  /** The number's own topic (a homework may hold several topics; the note is keyed by it). */
  topicId: string;
  topicTitle: string;
  conditionLatex: string | null;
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
  /** Of homework: "ask" — the consent window stands between «Сдать на проверку» and the check; "off" — the photos go to the teacher. */
  aiMode: AiMode;
  /** Whose word it is, only with "off" (100 §5.6). */
  aiOff: AiOff;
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
  /** Accepted without an AI check: a daily limit was over, the check is off, or he has no consent (site `isCheckSkipped`). DONE, verdict UNCERTAIN. */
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

export type ActiveLessonDto = LessonNaming & {
  lessonId: string;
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

export type UpcomingLessonDto = LessonNaming & {
  lessonId: string;
  startsAt: IsoDateTime;
  durationMinutes: number;
  /** Primary leader if role TEACHER, then co-leaders by join order (site `lessonLeaderNames`). */
  teacherNames: string[];
  /** Topic titles only; numbers are never sent before the start. */
  topicTitles: string[];
};

/**
 * `GET /student/lesson[?lesson=]`. No lesson → both `active` and `upcoming` are null. `active` is the asked lesson while it is open for work for him,
 * else the one the server picks itself: of two that are on, the one that began first (102 · 4.14).
 */
export type GetLessonResponse = {
  serverNow: IsoDateTime;
  limits: { maxPhotosPerSubmission: 3 };
  /** Of lessons (the panel has a switch of its own for them). A hand-in is taken in every mode (100 §7.2). */
  aiMode: AiMode;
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
