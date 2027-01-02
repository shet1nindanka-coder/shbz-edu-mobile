/**
 * Shape of the mock store: one table per stored entity of docs/spec/00-unified-contract.md §1.2, the
 * mock-only tables (limiter buckets, deferred jobs, row / plan scripts) and four singletons (meta, site
 * settings, mock controls, the server-monitor simulation). Uniqueness rules: docs/spec/09-data-i18n-math.md §1.3.
 * Whiteboard tables: docs/spec/93-sync-whiteboard.md §3.6.7 (`boardPdfs`: 95-sync-whiteboard.md §3.5.4); the monitor
 * slice: 93-sync-developer.md §3.3.3.
 */
import type {
  AuditLog,
  AvailabilityStatus,
  CheckErrorCode,
  ConsentAnswer,
  ConsentLink,
  ErrorKind,
  HomeworkAssignment,
  HomeworkAssignmentNumber,
  HomeworkCheck,
  HomeworkCheckPhoto,
  HomeworkCheckResult,
  HomeworkSubmissionPhoto,
  IsoDateTime,
  LegalAcceptance,
  Lesson,
  LessonAssignmentItem,
  LessonCoTeacher,
  LessonItemSubmission,
  LessonJoinRequest,
  LessonParticipant,
  LessonSubmissionPhoto,
  Notification,
  ParentCallLog,
  PlanErrorCode,
  ProgressStatusEvent,
  Session,
  SiteSettings,
  SolutionVerdict,
  StoredFile,
  StudentProfile,
  StudentTopicNumberStatus,
  TeacherFavoriteStudent,
  TelegramRoute,
  Topic,
  TopicHomeworkNumber,
  User,
  WhiteboardItemData,
  WhiteboardItemKindName,
} from "@/api/types";
import type { StoredSource } from "@/domain/availability-sources";
import { DAY_MS, HOUR_MS } from "@/domain/moscow-time";
import { normalizeHomeworkNumber } from "@/domain/numbers";
import type { SheetOwner } from "@/domain/whiteboard-owners";

import type { MockFileSample } from "../assets";
import type { MockControls } from "../controls";
import type { TableSchema } from "./table";

// ───────────────────────────── mock-only row types ─────────────────────────────

/**
 * A user row plus the password. The mock compares passwords in PLAIN TEXT — it holds demo accounts only and
 * never leaves the device; a real server stores scrypt hashes. Never put this field into a response.
 */
export interface MockUser extends User {
  password: string;
}

/**
 * File metadata plus where the mock finds the bytes. Exactly one of `sample` / `localUri` is set:
 * - `sample` — key of the bundled sample file that stands in for a fixture file (`../assets.ts`);
 * - `localUri` — a file picked / captured in the app (uploads); the device layer keeps the bytes.
 */
export interface MockStoredFile extends StoredFile {
  sample: MockFileSample | null;
  localUri: string | null;
}

/** A favorite mark (`TeacherFavoriteStudent`); `id` = `"<teacherId>|<studentId>"` (the site's composite key). */
export interface MockFavorite extends TeacherFavoriteStudent {
  id: string;
}

/** A parent's personal link (`ConsentLink`); `id` = `studentId`: one per pupil. */
export interface MockConsentLink extends ConsentLink {
  id: string;
}

/** A co-leader of a lesson (`LessonCoTeacher`); `id` = `"<lessonId>|<teacherId>"`. */
export interface MockCoTeacher extends LessonCoTeacher {
  id: string;
}

/** Composite id of a favorite / co-teacher row. */
export const compositeId = (left: string, right: string): string => `${left}|${right}`;

/** One limiter bucket (the site's `RateLimitBucket` row, plus the in-memory sliding limiter of the login). */
export interface LimiterBucket {
  /** `"<scope>|<identifier>"`. */
  id: string;
  scope: string;
  identifier: string;
  kind: "fixed" | "sliding";
  /** Fixed window: epoch ms of the window the hits belong to. */
  windowStart: number;
  /** Fixed window: hits counted in that window (refused attempts included). */
  hits: number;
  /** Sliding window: epoch ms of the accepted attempts, ascending. */
  stamps: number[];
  /** Fixed window: its length, kept so the demo screen can show the reset time. */
  windowMs: number;
  updatedAt: number;
}

/** Kinds of deferred work the core knows; a member may schedule its own kind (any string). */
export type MockJobKind =
  /** PENDING → CHECKING of a homework check. `refId` = `HomeworkCheck.id`. */
  | "homeworkCheck.begin"
  /** CHECKING → DONE / FAILED of a homework check. `refId` = `HomeworkCheck.id`. */
  | "homeworkCheck.finish"
  /** PENDING → CHECKING of a lesson submission. `refId` = `LessonItemSubmission.id`. */
  | "lessonSubmission.begin"
  /** CHECKING → DONE / FAILED of a lesson submission. `refId` = `LessonItemSubmission.id`. */
  | "lessonSubmission.finish"
  /** AI plan generation of one participant (lesson or homework draft). `refId` = `LessonParticipant.id`. */
  | "planGeneration"
  /** AI edit of an issued homework. `refId` = `HomeworkAssignment.id`. */
  | "homeworkEdit"
  /** AI portrait of a student. `refId` = student id. */
  | "studentPortrait"
  /** The parent of a demo pupil answers the link that was sent to him (100 §4.4). `refId` = student id, `payload.token` = that link. */
  | "parentAnswer"
  /**
   * A manual availability check of the developer panel in flight (`runAction("check-availability")`);
   * `refId` = `AVAILABILITY_CHECK_REF` (one check for the whole site, as on the server). While it is pending a
   * second request answers «busy» (93-sync-developer §3.3.2).
   */
  | "availabilityCheck"
  /** The whiteboard sweep: prunes boards whose window ended, every 10 mock minutes (93-sync-whiteboard §3.6.4). */
  | "boardSweep"
  /**
   * The check of the running lesson calls, every 60 s of mock time while a room has people (95-sync-lesson-call
   * §3.5.4). `refId` = `CALL_SWEEP_REF`.
   */
  | "callSweep";

/**
 * A deferred transition (docs/spec/90-addendum-6.md §5 rule 1). Never a timer callback: jobs are rows of
 * the persisted store and are executed lazily, at the start of the first API call made at or after `dueAt`,
 * so an app restart in the middle of a check loses nothing.
 */
export interface MockJob {
  id: string;
  kind: MockJobKind | (string & {});
  /** The row the job belongs to (see `MockJobKind`). */
  refId: string;
  /**
   * `"armed"` — the timer runs, `dueAt` is set. `"waiting"` — a seeded in-flight row: the timer starts when
   * the row is first returned to a client (`ctx.jobs.touch(refId)`), not at the seeded `createdAt`.
   */
  state: "waiting" | "armed";
  /** Delay between arming and execution, ms. */
  delayMs: number;
  /** Epoch ms of the execution moment; null while waiting. */
  dueAt: number | null;
  /** Free-form data for the handler (plain JSON). */
  payload: Record<string, unknown>;
  createdAt: number;
}

/** What a mocked model answer contains for one number (stored on `HomeworkCheckResult` / `LessonItemSubmission`). */
export type ScriptedResult = {
  /** Label, leading zeros kept. */
  number: string;
  verdict: SolutionVerdict;
  /** CORRECT 0.93 · INCORRECT 0.88 · UNCERTAIN 0.41 (below `aiMinConfidence`). */
  confidence: number;
  recognizedAnswer: string | null;
  comment: string | null;
  errorKind: ErrorKind | null;
  /** Teacher / planner only. */
  errorNote: string | null;
  /** Homework results only; never set by rule V. */
  copySuspected: false;
  /** Never set by rule V: only a row script (fixtures, tests) finds an inscription for the AI on a photo. */
  injectionSuspected: boolean;
  /** What the inscription says; teacher only. */
  injectionNote?: string | null;
};

/** Scripted terminal outcome of a seeded in-flight check (precedence 2 of rule V). */
export type MockRowScriptOutcome =
  /** Homework: any subset of the assignment's numbers; lesson: exactly one result. */
  | { kind: "results"; results: ScriptedResult[] }
  | { kind: "failed"; errorClass: CheckErrorCode };

/** Script attached to a seeded in-flight `HomeworkCheck` / `LessonItemSubmission` (mock store only, never on the wire). */
export interface MockRowScript {
  /** Id of the check / submission row. */
  id: string;
  /** The timer starts when the row is first returned to a client. */
  startOn: "firstRead";
  outcome: MockRowScriptOutcome;
}

/** Scripted outcome of a seeded pending plan generation (`LessonParticipant` with `planGeneratedAt: null`). */
export type MockPlanScriptOutcome =
  /** A ready set made of exactly these numbers (ids of `TopicHomeworkNumber`), in order. */
  | { kind: "items"; mainNumberIds: string[]; extraNumberIds: string[]; summary: string | null }
  /** A stored plan error. */
  | { kind: "error"; code: PlanErrorCode };

export interface MockPlanScript {
  /** Id of the `LessonParticipant` row. */
  id: string;
  outcome: MockPlanScriptOutcome;
}

/**
 * The whiteboard of one lesson (site `LessonBoard`). The site's primary key is `lessonId`; the store keys
 * every table by `id`, so `id === lessonId` (and `lessonId` is unique). Created on the first open read.
 */
export interface MockBoard {
  /** = `lessonId`. */
  id: string;
  lessonId: string;
  /** Only grows: a sheet cannot be deleted. */
  pageCount: number;
  studentsLocked: boolean;
  /** The leader's page («следить»), `[0, pageCount − 1]`. */
  teacherPage: number;
  /**
   * Whose each sheet is, by page; null — shared. `[]` — no named sheets (one to one). FULL names, by which alike ones are told apart: they leave the mock
   * only through `publicState` of `rules/board.ts`, short.
   */
  sheetOwners: (SheetOwner | null)[];
}

/**
 * One item of a board (site `LessonBoardItem`). Removed items stay as soft-deleted rows (`deletedAt`), so undo
 * can restore them and the caps count them. `authorId` becomes null when the author is deleted (the site's
 * `onDelete: SetNull`).
 */
export interface MockBoardItem {
  id: string;
  lessonId: string;
  page: number;
  kind: WhiteboardItemKindName;
  authorId: string | null;
  data: WhiteboardItemData;
  createdAt: IsoDateTime;
  deletedAt: IsoDateTime | null;
  /** IMAGE only, mock storage — exactly one of `sample` / `localUri` is set (like `MockStoredFile`). */
  sample: MockFileSample | null;
  localUri: string | null;
  imageMime: "image/png" | "image/jpeg" | null;
  /** Size of the picture, bytes (the volume budget of the board counts it, 95-sync-whiteboard C5); 0 for the other kinds. */
  imageBytes: number;
}

/**
 * The PDF of a closed whiteboard (site `LessonBoardPdf`, 95-sync-whiteboard A2): printed when the board closes, kept
 * 7 days. `id === lessonId`; the row goes with the lesson. The bytes are the bundled sample ([MOBILE]: no PDF writer).
 */
export interface MockBoardPdf {
  /** = `lessonId`. */
  id: string;
  lessonId: string;
  /** Printed pages: those with something on them. */
  pageCount: number;
  createdAt: IsoDateTime;
  /** `whiteboardPdfExpiresAt(closesAt)`; a read compares it with "now" itself. */
  expiresAt: IsoDateTime;
}

// ───────────────────────────── tables ─────────────────────────────

/** Row type of every table. */
export type MockTableRows = {
  users: MockUser;
  sessions: Session;
  profiles: StudentProfile;
  favorites: MockFavorite;
  parentCalls: ParentCallLog;
  consentAnswers: ConsentAnswer;
  consentLinks: MockConsentLink;
  legalAcceptances: LegalAcceptance;
  files: MockStoredFile;
  topics: Topic;
  numbers: TopicHomeworkNumber;
  statuses: StudentTopicNumberStatus;
  progressEvents: ProgressStatusEvent;
  homeworks: HomeworkAssignment;
  homeworkNumbers: HomeworkAssignmentNumber;
  homeworkPhotos: HomeworkSubmissionPhoto;
  homeworkChecks: HomeworkCheck;
  homeworkCheckPhotos: HomeworkCheckPhoto;
  homeworkCheckResults: HomeworkCheckResult;
  lessons: Lesson;
  coTeachers: MockCoTeacher;
  joinRequests: LessonJoinRequest;
  participants: LessonParticipant;
  lessonItems: LessonAssignmentItem;
  submissions: LessonItemSubmission;
  submissionPhotos: LessonSubmissionPhoto;
  notifications: Notification;
  auditLogs: AuditLog;
  limiterBuckets: LimiterBucket;
  jobs: MockJob;
  rowScripts: MockRowScript;
  planScripts: MockPlanScript;
  boards: MockBoard;
  boardItems: MockBoardItem;
  boardPdfs: MockBoardPdf;
};

export type MockTableName = keyof MockTableRows;

const pair = (left: string, right: string) => `${left}|${right}`;

/**
 * Unique constraints (09 §1.3) and the foreign-key lookups every member needs.
 * Read rows through `store.<table>.by("<index>", value)` / `.findUnique("<constraint>", value)`.
 */
export const TABLE_SCHEMAS: { [K in MockTableName]: TableSchema<MockTableRows[K]> } = {
  users: {
    // `User.email` (the login) is unique.
    unique: { email: (row) => row.email },
    indexes: { role: (row) => row.role },
  },
  sessions: {
    unique: { token: (row) => row.token },
    indexes: { userId: (row) => row.userId },
  },
  profiles: {
    // One profile per student.
    unique: { userId: (row) => row.userId },
  },
  favorites: {
    unique: { teacherStudent: (row) => pair(row.teacherId, row.studentId) },
    indexes: { teacherId: (row) => row.teacherId, studentId: (row) => row.studentId },
  },
  parentCalls: { indexes: { studentId: (row) => row.studentId, teacherId: (row) => row.teacherId } },
  // At most one OPEN answer of a side per pupil (the site's partial index "ConsentAnswer_open_key").
  consentAnswers: {
    unique: { openSide: (row) => (row.studentId === null || row.endedAt !== null ? null : pair(row.studentId, row.givenBy)) },
    indexes: { studentId: (row) => row.studentId },
  },
  consentLinks: { unique: { parentToken: (row) => row.parentToken } },
  legalAcceptances: {
    unique: { userDocumentVersion: (row) => (row.userId === null ? null : pair(row.userId, pair(row.document, row.version))) },
    indexes: { userId: (row) => row.userId },
  },
  files: { indexes: { uploadedById: (row) => row.uploadedById } },
  topics: {},
  numbers: {
    // (topicId, number) is unique; the normalised form additionally rejects "twins" ("010203" vs "10203").
    unique: {
      topicNumber: (row) => pair(row.topicId, row.number),
      topicNormalizedNumber: (row) => pair(row.topicId, normalizeHomeworkNumber(row.number)),
    },
    indexes: { topicId: (row) => row.topicId, normalized: (row) => normalizeHomeworkNumber(row.number) },
  },
  statuses: {
    unique: { studentNumber: (row) => pair(row.studentId, row.homeworkNumberId) },
    indexes: { studentId: (row) => row.studentId, homeworkNumberId: (row) => row.homeworkNumberId },
  },
  progressEvents: {
    indexes: {
      studentId: (row) => row.studentId,
      homeworkNumberId: (row) => row.homeworkNumberId,
      studentNumber: (row) => pair(row.studentId, row.homeworkNumberId),
    },
  },
  homeworks: {
    indexes: { studentId: (row) => row.studentId, topicId: (row) => row.topicId, issuedById: (row) => row.issuedById },
  },
  homeworkNumbers: {
    unique: { assignmentNumber: (row) => pair(row.assignmentId, row.homeworkNumberId) },
    indexes: { assignmentId: (row) => row.assignmentId, homeworkNumberId: (row) => row.homeworkNumberId },
  },
  homeworkPhotos: { indexes: { assignmentId: (row) => row.assignmentId, fileId: (row) => row.fileId } },
  homeworkChecks: {
    // (assignmentId, activeSlot) ⇒ at most one PENDING / CHECKING check per assignment.
    unique: { activeSlot: (row) => (row.activeSlot === null ? null : pair(row.assignmentId, String(row.activeSlot))) },
    indexes: { assignmentId: (row) => row.assignmentId },
  },
  homeworkCheckPhotos: {
    unique: {
      checkFile: (row) => pair(row.checkId, row.fileId),
      checkOrder: (row) => pair(row.checkId, String(row.order)),
    },
    indexes: { checkId: (row) => row.checkId, fileId: (row) => row.fileId },
  },
  homeworkCheckResults: {
    indexes: { checkId: (row) => row.checkId, homeworkNumberId: (row) => row.homeworkNumberId },
  },
  lessons: {
    indexes: { teacherId: (row) => row.teacherId, topicId: (row) => row.topicId },
  },
  coTeachers: {
    unique: { lessonTeacher: (row) => pair(row.lessonId, row.teacherId) },
    indexes: { lessonId: (row) => row.lessonId, teacherId: (row) => row.teacherId },
  },
  joinRequests: {
    // One request per (lesson, student).
    unique: { lessonStudent: (row) => pair(row.lessonId, row.studentId) },
    indexes: { lessonId: (row) => row.lessonId, studentId: (row) => row.studentId },
  },
  participants: {
    unique: { lessonStudent: (row) => pair(row.lessonId, row.studentId) },
    indexes: { lessonId: (row) => row.lessonId, studentId: (row) => row.studentId },
  },
  lessonItems: {
    unique: { participantNumber: (row) => pair(row.participantId, row.homeworkNumberId) },
    indexes: { participantId: (row) => row.participantId, homeworkNumberId: (row) => row.homeworkNumberId },
  },
  submissions: {
    // (itemId, activeSlot) ⇒ at most one active submission per lesson item.
    unique: { activeSlot: (row) => (row.activeSlot === null ? null : pair(row.itemId, String(row.activeSlot))) },
    indexes: { itemId: (row) => row.itemId },
  },
  submissionPhotos: {
    unique: {
      submissionFile: (row) => pair(row.submissionId, row.fileId),
      submissionOrder: (row) => pair(row.submissionId, String(row.order)),
    },
    indexes: { submissionId: (row) => row.submissionId, fileId: (row) => row.fileId },
  },
  notifications: { indexes: { userId: (row) => row.userId } },
  auditLogs: {},
  limiterBuckets: {},
  jobs: { indexes: { refId: (row) => row.refId } },
  rowScripts: {},
  planScripts: {},
  boards: { unique: { lessonId: (row) => row.lessonId } },
  boardItems: { indexes: { lessonId: (row) => row.lessonId, authorId: (row) => row.authorId } },
  boardPdfs: { unique: { lessonId: (row) => row.lessonId } },
};

export const MOCK_TABLE_NAMES = Object.keys(TABLE_SCHEMAS) as MockTableName[];

// ───────────────────────────── singletons and snapshot ─────────────────────────────

/** Bump when a stored shape changes: an older snapshot on the device is then discarded and re-seeded. */
export const MOCK_STORE_VERSION = 2;

export interface MockMeta {
  version: number;
  /** Seed anchor, epoch ms: every fixture timestamp is an offset from it. */
  t0: number;
  /** `FIXTURES_REVISION` the dataset was seeded from; a stored dataset of another revision is re-seeded at start. */
  fixtures: number;
  /** Increments on every seed / reset. */
  generation: number;
  /** Source of `store.nextId()`. */
  idCounter: number;
  /** Re-seed automatically at start when `now − t0 > 24 h`. */
  autoReseed: boolean;
}

/**
 * A finished availability check of the monitor (the site opened from outside: 20 nodes of check-host and
 * 15 of Globalping, in Russia and abroad).
 * The manual checks of the panel are stored (`MockMonitor.checks`); the periodic ones are synthesised from the
 * clock by `src/mock/rules/server-monitor.ts` and never stored.
 */
export type MockAvailabilityCheck = {
  at: IsoDateTime;
  status: AvailabilityStatus;
  okCount: number;
  totalCount: number;
  ruOk: number;
  ruTotal: number;
  abroadOk: number;
  abroadTotal: number;
  avgMs: number | null;
  error: string | null;
  /** Always null in the mock (the app never talks to the two sources). */
  reportUrl: string | null;
  failures: { node: string; country: string; error: string }[];
  /** What each of the two sources saw (98 R30); [] for a check stored before 23.12.2026. */
  sources: StoredSource[];
  /** Run from the panel («Проверить доступность»). */
  manual: boolean;
};

/**
 * The server-monitor simulation (93-sync-developer §3.3.3): the few stored facts the monitor is computed from;
 * everything else is a pure function of the mock clock. Persisted like a table, reset with the demo data.
 * Whether availability checks are on and whether Telegram is configured are mock CONTROLS
 * (`MockControls.availabilityEnabled` / `telegramConfigured`), not part of this slice.
 */
export interface MockMonitor {
  /** Scripted incidents, absolute instants derived from the seed clock. */
  script: {
    /** Start of a 40-minute gap without health samples (≈ 2 days before the seed). */
    gapAt: IsoDateTime;
    /** A process restart (uptime resets, ≈ 26 h before the seed). */
    restartAt: IsoDateTime;
    /** Start of a 20-minute unreachable window in the checks (≈ 4 days before the seed). */
    unreachableAt: IsoDateTime;
    /** Start of a 30-minute degraded window in the checks (≈ 1 day before the seed). */
    degradedAt: IsoDateTime;
  };
  /** Manual checks of the panel, oldest first; each overrides the synthetic check of its slot. */
  checks: MockAvailabilityCheck[];
  /** The Telegram alert channel: which routes exist and the last test results. */
  telegram: {
    routes: TelegramRoute[];
    lastSuccess: { at: IsoDateTime; route: TelegramRoute } | null;
    lastFailure: { at: IsoDateTime; error: string } | null;
  };
}

/** The monitor slice of a freshly seeded store anchored at `t0` (93-sync-developer §3.3.3, §3.4). */
export function defaultMockMonitor(t0: number): MockMonitor {
  const at = (offsetMs: number) => new Date(t0 + offsetMs).toISOString();
  return {
    script: {
      gapAt: at(-2 * DAY_MS),
      restartAt: at(-26 * HOUR_MS),
      unreachableAt: at(-4 * DAY_MS),
      degradedAt: at(-DAY_MS),
    },
    checks: [],
    telegram: { routes: ["direct", "relay"], lastSuccess: { at: at(-3 * HOUR_MS), route: "direct" }, lastFailure: null },
  };
}

/** The whole store as plain JSON. */
export interface MockSnapshot {
  meta: MockMeta;
  settings: SiteSettings;
  controls: MockControls;
  /** The server-monitor simulation (see `MockMonitor`). */
  monitor: MockMonitor;
  tables: { [K in MockTableName]: MockTableRows[K][] };
}
