/**
 * Planner: lessons, live board, homework drafts, open lessons and the schedule (owner spec 05).
 * Source: docs/spec/00-unified-contract.md §1.4.6 as changed by 91-sync-lessons.md §3.1, 92-sync-contract.md,
 * 93-sync-lessons.md §3.1, 94 §2.2, 95-sync-lessons.md §3.1, 96 §2.2, 98 §4, 99 §3.2 and 100 §7.3 (+ `ComposeBoardTopic`, declared once here
 * and used by 04).
 * Every lesson `title` below is the display title, rendered by the server in the session locale and the device
 * zone (94 R1); no DTO carries `subject`. A lesson a list or a board shows carries `LessonNaming` (98 R13). The schedule
 * row `ScheduleLessonDto` lives in `student-study.ts` (one shape for both roles, 92 R9).
 *
 * A homework draft is addressed as `{planId}`, never `{lessonId}`. Stored `planParams` and the number bank
 * never travel inside a board payload (the bank is `GET /teacher/number-bank`).
 */
import type { LessonCallView } from "./lesson-calls";
import type {
  AssignmentReason,
  AttendanceStatus,
  CreatePlanOutcome,
  DerivedLessonStatus,
  HomeworkNumberStatus,
  IsoDateTime,
  LessonItemResult,
  PlanErrorRaw,
  SolutionCheckStatus,
  SolutionVerdict,
} from "./primitives";
import type { LessonNaming } from "./shared";
import type { ScheduleLessonDto } from "./student-study";

// ───────────────────────────── lessons: list and creation ─────────────────────────────

/** «был на занятии» / «в запланированном (или без времени) занятии» — `lessonNumberMarks`. */
export type LessonNumberMark = "past" | "planned";

/** A leader of a lesson; primary first, then co-leaders by join order (deduplicated). */
export type LessonLeader = { id: string; name: string };

/**
 * What the one lesson menu may offer the viewer (99 §6.3) — computed by the server at response time, the same for a row of
 * the list, a row of the schedule and the board. No screen derives it from `teacherId`, `status` or a name (99 R8).
 */
export type LessonManageAccess = {
  /** DEVELOPER or the primary leader (`Lesson.teacherId === viewer`). */
  canDelete: boolean;
  /**
   * «Отказаться»: a TEACHER who leads (or co-leads) an open lesson — "can" before the start by schedule, "late" after it;
   * null — the menu has no such row (an individual lesson, a developer).
   */
  leave: "can" | "late" | null;
  /** The primary leader's name whatever his role, null when there is none. */
  primaryName: string | null;
  /** Somebody's set has numbers: the handout and the answers have something to print. */
  hasNumbers: boolean;
};

/** `GET /teacher/lessons`: TEACHER — lessons he leads or co-leads; DEVELOPER — all, including leaderless ones. */
export type LessonListItem = LessonNaming & {
  id: string;
  status: DerivedLessonStatus;
  durationMinutes: number;
  createdAt: IsoDateTime;
  startsAt: IsoDateTime | null;
  /** Name when `!isOpen && participants.length === 1`; else null. */
  soloStudentName: string | null;
  isOpen: boolean;
  /** false → chip «Без ведущего». */
  hasTeacher: boolean;
  /** Who leads it, as on the board: the panel of the picked lesson names them (98 §3.7). */
  leaders: LessonLeader[];
  participantsCount: number;
  /** Participants with `planGeneratedAt` / with a `planError`. */
  readyCount: number;
  failedCount: number;
  /** `planSelectionCounts`: participants with neither `planGeneratedAt` nor `planError`. */
  pendingCount: number;
  /** What the lesson menu may offer the viewer (99 §6.3). */
  manage: LessonManageAccess;
  /** Until when the whiteboard's PDF is kept; null = no PDF (as on the schedule row and the board). */
  boardPdfUntil: IsoDateTime | null;
};

/** Portions of the list (`parseLessonListShow`): each 30…300. `past` absent = folded: past lessons are not read. */
export type LessonListQuery = { upcoming?: number; past?: number };

/** `GET /teacher/lessons?upcoming=&past=`. */
export type LessonListResponse = {
  serverNow: IsoDateTime;
  /**
   * Untimed (not finished) and today's in full, then the nearest `upcoming`, then the newest `past`. A lesson that began
   * before today and is not over stands among today's ([MOBILE] deviation, 95-sync-lessons §3.5 rule 1).
   */
  lessons: LessonListItem[];
  /**
   * Lessons from tomorrow on / before today and over (an untimed finished one counts as past). Days — the viewer's zone.
   */
  upcomingTotal: number;
  pastTotal: number;
};

/** Query of the student chooser of `planner.lessonNew` (no params). */
export type LessonTargetQuery = { scope?: "favorites" | "all"; q?: string; show?: number };

/** `GET /teacher/lessons/new-options` — the student a new individual lesson is composed for. */
export type LessonTargetChooser = {
  /** Resolved: favorites unless empty; a query → all; DEVELOPER always "all". */
  scope: "favorites" | "all";
  counts: { favorites: number; all: number };
  /** Found with the query (before slicing). */
  total: number;
  /** `login`: only when another student of the platform has the same full name, in the list or not; null otherwise. */
  students: { id: string; name: string; login: string | null; favorite: boolean }[];
  nextShow: number | null;
  /** Video calls are on for the lessons the viewer leads: how many seats «Открытое занятие» may promise (100 R30). */
  callsEnabled: boolean;
};

/** `login`: only when another student of the platform has the same full name; null otherwise. */
export type LessonFormMember = { id: string; name: string; login: string | null; speed: number | null };
export type TopicOption = { id: string; title: string };

/**
 * A topic of the manual compose / assign board. Declared once (owner 05), used by 04.
 * `conditionsLoaded` and `conditionLatex` are REQUIRED on the wire; `conditionsLoaded` is true on the first
 * topic only — other topics fetch `GET /topics/{topicId}/conditions` on selection.
 */
export type ComposeBoardTopic = {
  id: string;
  title: string;
  totalNumbers: number;
  conditionsLoaded: boolean;
  numbers: {
    /** `homeworkNumberId` */
    id: string;
    number: string;
    /** The student's status; null = «Не отмечено». */
    status: HomeworkNumberStatus | null;
    /** The number is in a LESSON (not a draft) set of this student: past (started) wins over planned. */
    lessonMark: LessonNumberMark | null;
    /** Nearest deadline (≥ now) of an active homework of this student containing the number. */
    inHomeworkUntil: IsoDateTime | null;
    conditionLatex: string | null;
  }[];
};

/** `GET /teacher/lessons/new-form?studentId=` — the only mode (individual lesson; no topic picker for the AI). */
export type LessonNewFormModel = {
  member: LessonFormMember;
  /** The AI picks for him by the wish alone: he has not allowed it, or somebody is against (`!hasAiConsent`, 100 §6.5). */
  aiByNoteOnly: boolean;
  /** Runtime switch: AI planner enabled and configured. */
  aiAvailable: boolean;
  /** Manual compose board (statements of the first topic only). */
  composeTopics: ComposeBoardTopic[];
};

/** One topic of `GET /teacher/number-bank` (cache on the device). */
export type LessonBankTopic = { topicId: string; topicTitle: string; numbers: { id: string; number: string }[] };

/** `POST /teacher/lessons`. No `outputLocale` in the body — the server takes it from the request language. */
export type CreateLessonInput = {
  /** 1..30 */
  studentIds: string[];
  /** ≤ 200 chars; empty → auto-title «Математика, суббота 18:00». */
  title?: string;
  /** 15..240, default 60 */
  durationMinutes?: number;
  /** Required (`400 startsAtRequired` when absent, owner 09.12.2026); a past instant → `400 startsAtInPast` (owner 18.12.2026). */
  startsAt: IsoDateTime;
  /** Legacy; the app never sends it (the topic is written in `teacherNote`). */
  topicIds?: string[];
  /** ≤ 500 chars */
  teacherNote?: string;
  /** studentId → speed 1..10 or null */
  speeds?: Record<string, number | null>;
  /** Manual composition: no AI plan is requested (`plan: "skipped"`). */
  skipPlan?: boolean;
  /** Manual composition: `homeworkNumberId`s of the set, deduplicated; more than 40 → `400 tooManyNumbers`, nothing is cut. */
  numberIds?: string[];
};

/** HTTP 201 for every `plan` outcome, including "unavailable". The app always opens the board. */
export type CreateLessonResponse = { lessonId: string; plan: CreatePlanOutcome };

// ───────────────────────────── lesson board ─────────────────────────────

/** Latest live submission of an item, as the teacher sees it. Staff only. */
export type LessonBoardSubmission = {
  status: SolutionCheckStatus;
  verdict: SolutionVerdict | null;
  submittedAt: IsoDateTime;
  checkedAt: IsoDateTime | null;
  injectionSuspected: boolean;
  injectionNote: string | null;
  /** `StoredFile` ids of the submission photos (≤ 3). */
  photoFileIds: string[];
  recognizedAnswer: string | null;
  aiComment: string | null;
  confidence: number | null;
  errorNote: string | null;
  /** Accepted without an AI check: the day's limit, a switch or the consent (`isCheckSkipped`). It waits for the teacher. */
  checkSkipped: boolean;
};

export type LessonBoardItem = {
  id: string;
  homeworkNumberId: string;
  number: string;
  conditionLatex: string | null;
  reason: AssignmentReason;
  /** [MOBILE] `minutes`, `comment` and `submission.checkedAt` are not sent by the site since 353c6d2b. */
  minutes: number | null;
  comment: string | null;
  isExtra: boolean;
  result: LessonItemResult | null;
  /** When the number joined the set: before it there was nothing to hand in. */
  createdAt: IsoDateTime;
  /** When the result was set; null — no result, «не успел», or unknown. */
  markedAt: IsoDateTime | null;
  topicTitle: string;
  /** The colour BEFORE this lesson: null when it was set after the lesson opened (`lessonOpensAt`). */
  studentStatus: HomeworkNumberStatus | null;
  submission: LessonBoardSubmission | null;
  /** Reference answer for the review panel. Staff only. */
  answerLatex: string | null;
  /** Deadline of the active homework that holds this number (chip «уже в ДЗ до …»); null otherwise. */
  inHomeworkUntil: IsoDateTime | null;
};

export type LessonBoardParticipant = {
  /** `participantId` */
  id: string;
  studentId: string;
  studentName: string;
  /** [MOBILE] not sent by the site since 353c6d2b. */
  speed: number | null;
  /** As in `LessonNewFormModel`. */
  aiByNoteOnly: boolean;
  planSummary: string | null;
  planGeneratedAt: IsoDateTime | null;
  planError: PlanErrorRaw;
  createdAt: IsoDateTime;
  /** Anchor of the 15-minute stale timer (`participant.updatedAt`). */
  planRequestedAt: IsoDateTime;
  joinedAt: IsoDateTime | null;
  attendance: AttendanceStatus;
  items: LessonBoardItem[];
  /** The set was edited by hand after the AI summarised it (`editedAfterPlan`). */
  editedAfterPlan: boolean;
  /** homeworkNumberId → nearest active homework deadline of this student (the add picker's footnote). */
  inHomeworkUntil: Record<string, IsoDateTime>;
};

/** A PENDING request to join an open lesson (oldest first). */
export type LessonJoinRequestRow = { id: string; studentId: string; studentName: string; createdAt: IsoDateTime };

/** DEVELOPER-only block «Ведущие» on the board (92 R8). */
export type LessonLeaderControl = {
  /** Primary first, then co-leaders by join order. `isTeacher: false` — the developer who leads the lesson himself. */
  leaders: { id: string; name: string; isTeacher: boolean }[];
  /** Every TEACHER, name asc (the picker). */
  teachers: { id: string; name: string }[];
};

/** `GET /teacher/lessons/{lessonId}`. No `bank`, no `planParams`. */
export type LessonBoardModel = LessonNaming & {
  serverNow: IsoDateTime;
  id: string;
  kind: "LESSON";
  status: DerivedLessonStatus;
  startsAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  finishedAt: IsoDateTime | null;
  durationMinutes: number;
  isOpen: boolean;
  capacity: number | null;
  hasTeacher: boolean;
  /** PENDING join requests, oldest first; [] unless `isOpen`. */
  joinRequests: LessonJoinRequestRow[];
  /** Every role. Primary first; [] = no leader. */
  leaders: LessonLeader[];
  /** What the lesson menu may offer the viewer (99 §6.3). */
  manage: LessonManageAccess;
  /** DEVELOPER only; null for a TEACHER. */
  leaderControl: LessonLeaderControl | null;
  participants: LessonBoardParticipant[];
  aiAvailable: boolean;
  /** Runtime thresholds of the "student is idle" markers on the live board. */
  idleWarnMinutes: number;
  idleAlertMinutes: number;
  /** Opaque fingerprint of everything the board shows; compared with `getLessonLive().signature`. */
  signature: string;
  /** Until when the whiteboard's PDF is kept; null = no PDF (96 R27). */
  boardPdfUntil: IsoDateTime | null;
  /** The lesson's video call; null = calls are not enabled for the lesson (96 R5). */
  call: LessonCallView | null;
};

/** `GET /teacher/lessons/{lessonId}/status` (poll 2000 ms on the board, 2500 ms on the student card). */
export type LessonPlanStatus = {
  total: number;
  ready: number;
  failed: number;
  pending: number;
  participants: {
    participantId: string;
    studentId: string;
    name: string;
    planGeneratedAt: IsoDateTime | null;
    planError: PlanErrorRaw;
    itemsCount: number;
  }[];
};

/** `GET /teacher/lessons/{lessonId}/live` — refetch the board when `signature` changes; `serverNow` corrects its clock. */
export type LessonLiveSnapshot = { signature: string; serverNow: IsoDateTime };

/** `PATCH /teacher/lessons/{lessonId}` body. */
export type ScheduleLessonRequest = { startsAt: IsoDateTime };
/** Wire body; the typed method resolves to it without `ok`. */
export type ScheduleLessonResponse = { ok: true; status: DerivedLessonStatus };
/** Wire body; `finalized` counts the items closed automatically. */
export type FinishLessonResponse = { ok: true; finalized: { notSolved: number; skipped: number } };

/**
 * `PATCH …/participants/{participantId}/items` (lessons and drafts). A part over 40 that grew is refused.
 * `knownHomeworkNumberIds` — every number the sender saw in the set; others found there (another leader added them) are kept.
 */
export type SaveSetRequest = { homeworkNumberIds: string[]; extraHomeworkNumberIds?: string[]; knownHomeworkNumberIds?: string[] };
/** Wire body: the whole set after the change. The typed method resolves to the bare `items`. */
export type SaveSetResponse = { ok: true; items: LessonBoardItem[] };

/**
 * Body of `regenerate` (lessons and drafts; a draft ignores `addCount`). Absent = repeat with the stored
 * params. `{ teacherNote }` = full pick / replace, `+ addCount` = append, `edit: true` = edit by request.
 */
export type ParticipantPlanRequest = { teacherNote: string; addCount?: number } | { teacherNote: string; edit: true };

/** Wire body; `planRequestedAt` anchors the 15-minute "stale plan" timer. `alreadyRunning` = nothing queued. */
export type RegenerateResponse = { ok: true; planRequestedAt: IsoDateTime; alreadyRunning?: true };

export type SetItemResultRequest = { result: LessonItemResult | null };
/** Wire body. `studentStatus` as on the board item (the colour before the lesson); `savedAt` — the server's clock right after the write. */
export type SetItemResultResponse = {
  ok: true;
  result: LessonItemResult | null;
  studentStatus: HomeworkNumberStatus | null;
  savedAt: IsoDateTime;
};

/** Options of the lesson handout (lessons only; a draft id → `404 noHomeworkHandout`). */
export type HandoutOptions = {
  /** "pdf" may answer `503 pdfRendererUnavailable` — the app then offers "html". */
  format: "pdf" | "html";
  /** Only that participant's set. */
  studentId?: string;
  /** Answer sheet. */
  answers?: boolean;
};

// ───────────────────────────── attendance (moved from groups, 92 R1) ─────────────────────────────

/** `PATCH /teacher/lessons/{lessonId}/participants/{participantId}/attendance` (lessons of kind LESSON only). */
export type SetAttendanceRequest = { attendance: AttendanceStatus };
/** Wire body; the typed method resolves to it without `ok`. */
export type SetAttendanceResponse = { ok: true; attendance: AttendanceStatus };

/** Computed on the client by the ported attendance helpers; `percent` is null when nothing is counted. */
export type AttendanceSummary = {
  counted: number;
  attended: number;
  late: number;
  absent: number;
  excused: number;
  percent: number | null;
};

// ───────────────────────────── open lessons, leaders, join requests ─────────────────────────────

/** `POST /teacher/open-lessons`. */
export type CreateOpenLessonInput = {
  /** ≤ 200; empty → auto-title. */
  title?: string;
  /** Required, in the future. */
  startsAt: IsoDateTime;
  /** 15..240, default 60. */
  durationMinutes?: number;
  /** 1..30 (floored, clamped), default 10. */
  capacity?: number;
  /** ≤ 500 (the site form does not send it). */
  teacherNote?: string;
  /** DEVELOPER only: assign a leader at once. */
  teacherId?: string;
};
export type CreateOpenLessonResponse = { lessonId: string; title: string };

/** `PUT /teacher/lessons/{lessonId}/teacher` result (DEVELOPER). */
export type SetLeadersResponse = { ok: true; teacherIds: string[]; teacherId: string | null };

export type JoinDecision = "approve" | "decline";

// ───────────────────────────── the developer's schedule (96 R26) ─────────────────────────────

/** Query of `GET /developer/schedule` (site `lib/schedule-address.ts`). Day keys `YYYY-MM-DD`, month `YYYY-MM`, viewer's zone. */
export type PlatformScheduleQuery = {
  day: string;
  /** Omitted = the month of `day`. */
  month?: string;
  /** «Ближайшие» shown: 30…300, default 30. */
  show?: number;
};
export type PlatformScheduleResponse = {
  serverNow: IsoDateTime;
  /** The resolved address: rubbish in the query falls back to today. */
  day: string;
  month: string;
  /**
   * Lessons per day of the whole GRID of `month` — from the Monday of its first week to the Sunday of its last one, so the pale days of the neighbour
   * months have their dots (102 · 4.9). A day without lessons is absent. [MOBILE] The site counts the days of the month alone.
   */
  counts: Record<string, number>;
  /** Every lesson of `day`, `startsAt` asc (cap 1000). */
  lessons: ScheduleLessonDto[];
  /** Running and coming lessons except those of `day`; `total` counts all of them. */
  upcoming: { lessons: ScheduleLessonDto[]; total: number };
};

// ───────────────────────────── homework drafts ─────────────────────────────

export type HomeworkPlanListItem = {
  id: string;
  title: string;
  deadlineAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  /** Main topic, or null before the first generation. */
  topicTitle: string | null;
  participantsCount: number;
  /**
   * [MOBILE] The full names of its students, in the order of names: two drafts for «3 ученика» on one topic could not be told apart (102 · 2.1).
   * Not sent by the site yet.
   */
  studentNames: string[];
  readyCount: number;
  failedCount: number;
  /** Students who have the homework of this draft now; a cancelled homework is a draft again (98 R20). */
  issuedCount: number;
  /** Students whose set the AI is still selecting. */
  pendingCount: number;
  /** The only student and the size of his set; null for several (their sets differ). */
  soloStudentName: string | null;
  soloItemsCount: number | null;
};

/** Portions of «Черновики ДЗ» (`homeworkPlanList`): each 30…300. `issued` absent or 0 = folded: those rows are not read. */
export type HomeworkPlanListQuery = { drafts?: number; issued?: number };

/** `GET /teacher/homework-plans?drafts=&issued=`. A draft is issued when it has students and all of them have the homework. */
export type HomeworkPlanList = {
  serverNow: IsoDateTime;
  drafts: HomeworkPlanListItem[];
  issued: HomeworkPlanListItem[];
  draftsTotal: number;
  issuedTotal: number;
};

/** `GET /teacher/homework-plans/new-form?lessonId=[&studentId=]|?studentId=`. No title field. */
export type HomeworkPlanNewModel = {
  /** «По итогам занятия «…»» with a source lesson (its display title, 94 R1), else null. */
  kicker: string | null;
  /** `login`: only when another student of the platform has the same full name; null otherwise. */
  members: { id: string; name: string; login: string | null; /** As in `LessonNewFormModel`. */ aiByNoteOnly: boolean }[];
  sourceLessonId: string | null;
  /** The number picker of a set made by hand: with the marks of the only member, without marks for several. */
  topics: ComposeBoardTopic[];
  /** Runtime switch: AI planner enabled and configured. */
  aiAvailable: boolean;
};

/** `POST /teacher/homework-plans`. Without `numberIds` the AI selects: topics come from `teacherNote` (or the source lesson). */
export type CreateHomeworkPlanInput = {
  deadlineAt: IsoDateTime;
  /** ≤ 500 chars */
  teacherNote?: string;
  /**
   * 15..240; nothing sent = 60. The form offers 30 (`OFFERED_DAILY_MINUTES`, 102 · 10.6) and sends it with `numberIds`, too: a set made by hand may be
   * picked anew by the AI later, and then it counts by these minutes.
   */
  dailyMinutes?: number;
  sourceLessonId?: string;
  /** 1..30 */
  studentIds: string[];
  /** Present = a set picked by hand, the same for every student: 1…40 `homeworkNumberId`s; no AI, no budget (98 §4.1). */
  numberIds?: string[];
  /** Legacy (the app never sends them): own title ≤ 200, main topic, explicit topics ≤ 6. */
  title?: string;
  topicId?: string;
  topicIds?: string[];
};

/** `plan: "skipped"` — the set was picked by hand. */
export type CreateHomeworkPlanResponse = { planId: string; plan: CreatePlanOutcome };

export type HomeworkPlanItem = Pick<LessonBoardItem, "id" | "homeworkNumberId" | "number" | "conditionLatex" | "reason" | "studentStatus">;

export type HomeworkPlanParticipant = {
  id: string;
  studentId: string;
  studentName: string;
  /** Only when another student of the platform has the same full name; null otherwise. */
  studentLogin: string | null;
  /** As in `LessonNewFormModel`. */
  aiByNoteOnly: boolean;
  planSummary: string | null;
  planGeneratedAt: IsoDateTime | null;
  planError: PlanErrorRaw;
  /** Anchor of the 15-minute stale timer (`participant.updatedAt`). */
  planRequestedAt: IsoDateTime;
  /** The set was edited by hand after the AI summarised it (`editedAfterPlan`). */
  editedAfterPlan: boolean;
  /** The homework issued from this set; null — not issued, or that homework was cancelled (98 R20). */
  issuedAssignmentId: string | null;
  issuedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  /** Sorted by number (`compareHomeworkNumbers`), as the student will see them. */
  items: HomeworkPlanItem[];
  /** homeworkNumberId → every mark of the student, for the number picker. */
  statuses: Record<string, HomeworkNumberStatus>;
  /** homeworkNumberId → nearest active homework deadline of this student. */
  inHomeworkUntil: Record<string, IsoDateTime>;
};

/** `GET /teacher/homework-plans/{planId}`. */
export type HomeworkPlanBoardModel = {
  serverNow: IsoDateTime;
  id: string;
  title: string;
  /** Main topic; null before the first generation. */
  topicId: string | null;
  /** The topics of the draft's numbers, the main one first: they stand first in the picker. */
  topicIds: string[];
  deadlineAt: IsoDateTime | null;
  /** `title` = the source lesson's display title (94 R1). */
  sourceLesson: { id: string; title: string } | null;
  aiAvailable: boolean;
  participants: HomeworkPlanParticipant[];
};

/** `PATCH /teacher/homework-plans/{planId}` body and answer: the deadline of a draft (98 §4.1). */
export type SetHomeworkPlanDeadlineRequest = { deadlineAt: IsoDateTime };
export type SetHomeworkPlanDeadlineResponse = { deadlineAt: IsoDateTime };

/** `GET /teacher/homework-plans/{planId}/status` (poll 2000 ms). */
export type HomeworkPlanStatus = {
  total: number;
  ready: number;
  failed: number;
  issued: number;
  pending: number;
  participants: {
    participantId: string;
    studentId: string;
    name: string;
    planGeneratedAt: IsoDateTime | null;
    planError: PlanErrorRaw;
    issuedAssignmentId: string | null;
    issuedAt: IsoDateTime | null;
    itemsCount: number;
  }[];
};

/** `POST /teacher/homework-plans/{planId}/issue` body. Omitted / empty = all participants. */
export type IssueHomeworkPlanRequest = { participantIds?: string[] };

/** Per-participant failure of an issue (a field value of a 200 response, not an envelope code). */
export type IssueFailureCode =
  | "emptySet"
  /** The AI is picking his numbers again right now: what lies there is not final, and issuing it would be a mistake. */
  | "planRunning"
  | "solvedConflict"
  | "studentOrNumberNotFound"
  | "invalidData"
  | "internalError"
  | "migrationMissing";

/** Wire body. Partial success is a 200: per-participant failures are in `failed[]`. */
export type IssueResult = {
  ok: true;
  issued: { participantId: string; studentId: string; name: string; assignmentId: string }[];
  failed: {
    participantId: string;
    studentId: string;
    name: string;
    code: IssueFailureCode;
    /** Localized. */
    message: string;
    /** `solvedConflict` only. */
    conflictNumbers?: string[];
  }[];
};
