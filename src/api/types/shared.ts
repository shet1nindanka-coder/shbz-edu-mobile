/**
 * Shared wire and client types.
 * Source: docs/spec/00-unified-contract.md §1.3 (error envelope: 90-addendum-1 A.2; files: 90-addendum-4 §3.8;
 * navigation: 90-addendum-2 B.5 – B.6; realtime: 90-addendum-6 §8.3); changed by 92-sync-contract.md,
 * 94-sync-contract.md §2.2, §3, §4.4, 96-sync-contract.md §2.2, §3, 98-sync-contract.md §4 and 100-sync-contract.md §7.
 *
 * The `ApiError` class lives in `src/api/errors.ts`; `FileService` and `PreferencesStore` live in
 * `src/api/client.ts` (next to `ApiClient`, not members of it).
 */
import type { NotificationParams, StoredFile } from "./entities";
import type { LegalDocumentSlug, LegalStatus } from "./legal";
import type { JoinDecision } from "./planner";
import type {
  DateKey,
  HintsMode,
  IsoDateTime,
  Locale,
  StudentStreakColorTier,
  Subject,
  ThemeMode,
  UserRole,
} from "./primitives";
import type { StatsPreset, TeacherSort } from "./stats";

// ───────────────────────────── errors ─────────────────────────────

export const GLOBAL_ERROR_CODES = [
  "sessionExpired",
  "unauthorized",
  "developerRightsRequired",
  "legalRequired",
  "invalidData",
  "rateLimited",
  "serviceUnavailable",
  "migrationMissing",
  "saveFailed",
  "deleteFailed",
  "internalError",
] as const;
/**
 * Codes with the same meaning on every endpoint (00 §0):
 * - `sessionExpired` 401 — no valid session; the ONLY code that signs the user out.
 * - `unauthorized` 403 — valid session, wrong role. Never signs out; the client re-fetches `GET /me`.
 * - `developerRightsRequired` 403 — developer-only endpoint.
 * - `legalRequired` 403 — a teacher or a developer has not accepted the rules of the platform yet: every method of T and D but the open ones
 *   (100 §8.1). Not a role error: never signs out; the app shows `auth.terms` instead of the role's tree.
 * - `invalidData` 400 — undifferentiated bad input.
 * - `rateLimited` 429 — `retryAfterSeconds` always present.
 * - `serviceUnavailable` 503 — `retryAfterSeconds: 5` (limiter store failure).
 * - `migrationMissing` 503 — `params.what`; `details.deadlinesEnabled: false` where applicable.
 * - `saveFailed` / `deleteFailed` / `internalError` 500 — show `message`, keep input, offer manual retry.
 */
export type GlobalErrorCode = (typeof GLOBAL_ERROR_CODES)[number];

export const NOT_FOUND_ERROR_CODES = [
  "studentNotFound",
  "topicNotFound",
  "numberNotFound",
  "homeworkNotFound",
  "lessonNotFound",
  "draftNotFound",
  "studentOrNumberNotFound",
  "participantNotFound",
  "itemNotFound",
  "photoNotFound",
  "historyNotFound",
  "fileNotFound",
  "teacherNotFound",
  "joinRequestNotFound",
  "boardImageNotFound",
] as const;
/** 404 — missing OR not owned (a foreign resource is never a 403). Entity-specific, no single global code. */
export type NotFoundErrorCode = (typeof NOT_FOUND_ERROR_CODES)[number];

export const UPLOAD_ERROR_CODES = [
  "uploadInvalid",
  "uploadNotMultipart",
  "uploadLengthRequired",
  "uploadTooLarge",
  "uploadUnsupportedType",
  "uploadBadName",
  "uploadRejected",
] as const;
/**
 * Shared upload error classes of EVERY upload endpoint (student photos, lesson submissions, `POST /uploads`):
 * `uploadInvalid` 400 · `uploadNotMultipart` 415 · `uploadLengthRequired` 411 · `uploadTooLarge` 413 ·
 * `uploadUnsupportedType` 400 · `uploadBadName` 400 (`params.max = 255`) · `uploadRejected` 400.
 */
export type UploadErrorCode = (typeof UPLOAD_ERROR_CODES)[number];

/**
 * Endpoint-specific codes: the "Errors" column of 00 §2, grouped by owner section.
 * Lower camelCase = leaf key of the site dictionary entry that supplies the text.
 */
export type EndpointErrorCode =
  | NotFoundErrorCode
  | UploadErrorCode
  // §2.1 auth, profile
  | "empty" /* 400 login: empty login / password */
  | "invalidCredentials" /* 401 login — the single 401 that does NOT sign out */
  | "database" /* 503 login */
  | "infoInvalid" /* 400 PATCH /me */
  | "passwordInvalid" /* 400, details.problem: PasswordProblem */
  | "passwordMismatch" /* 400 */
  | "passwordCurrent" /* 403 wrong current password */
  | "infoNameTaken" /* 409 PATCH /me: a student takes the name of a teacher or a developer */
  // §2.3 realtime handshake (reported through onState, never thrown)
  | "tooManyConnections" /* 429, retryAfterSeconds: 5 */
  // §2.4 uploads, number search
  | "fileRequired" /* 400 */
  | "uploadFailed" /* 500 */
  | "invalidNumber" /* 400 */
  // 96 §3 every generated PDF of tasks (homework, lesson handout); the student report keeps `reportsBusy`
  | "pdfBusy" /* 503, retryAfterSeconds 60: too many PDFs are being built; «Повторить», never format=html */
  // §2.5 student study
  | "statusReadOnly" /* 403 note body carries a `status` key */
  // §2.6 student homework
  | "photoLimit" /* 400, params.max */
  | "concurrentChange" /* 409 */
  | "queueFull" /* 503; student checks: retryAfterSeconds 120 */
  | "checkDisabled" /* 503, not transient */
  | "attachPhotosFirst" /* 400 */
  | "editInProgress" /* 409 a teacher's AI edit of this homework is < 3 min old */
  | "noNumbers" /* 400 */
  | "alreadyRunning" /* 409 */
  | "photosChanged" /* 409 */
  | "dailyLimit" /* 429 WITHOUT retryAfterSeconds: the student's personal daily share of the AI is over */
  | "serverBusy" /* 503, retryAfterSeconds 60: photos cannot be taken in right now */
  | "uploadsInProgress" /* 429, retryAfterSeconds 15: earlier photos of this student are still being processed */
  // §2.7 student live lesson
  | "lessonNotActive" /* 409 */
  | "alreadyAccepted" /* 409, params.number */
  | "extraPartLocked" /* 409 */
  // §2.8 teacher students
  | "exists" /* 409 login already taken */
  | "solvedConflict" /* 409, params.numbers, details.conflictNumbers: string[] */
  | "tooManyHomeworkNumbers" /* 400 issueHomework, params.max = 100 */
  | "paramsRequired" /* 400 */
  | "reportsBusy" /* 503, retryAfterSeconds 30 */
  | "exportFailed" /* 500 */
  // 92 §3 open lessons, schedule (student side)
  | "lessonFull" /* 409 */
  | "signupClosed" /* 409 */
  | "cancelClosed" /* 409 */
  | "cancelHasWork" /* 409 the lesson already holds a result or a hand-in of the student */
  | "joinClosed" /* 409 */
  | "joinDeclined" /* 409 */
  | "withdrawNotFound" /* 409 */
  // 92 §3 teacher homework (issuer rules, AI edit)
  | "cancelNotIssuer" /* 403 */
  | "editNotIssuer" /* 403 */
  | "editWhileChecking" /* 409 */
  | "editInstructionRequired" /* 400 */
  // §2.10 planner
  | "selectAtLeastOneStudent" /* 400 */
  | "tooManyStudents" /* 400, params.max = 30 */
  | "invalidStartsAt" /* 400 */
  | "createFailed" /* 500 */
  | "alreadyFinished" /* 409 */
  | "alreadyStarted" /* 409 scheduleLesson: a lesson does not move after its start */
  | "tooManyNumbers" /* 400 createLesson, params.max = 40 */
  | "tooManyMain" /* 400 saveLessonItems, params.max = 40: the main part grew over the limit; createHomeworkPlan: more than 40 picked */
  | "tooManyExtra" /* 400 saveLessonItems, params.max = 40: the extra part grew over the limit */
  | "scheduleFailed" /* 500 */
  | "finishFailed" /* 500 */
  | "numbersRequired" /* 400 */
  | "pickNumbers" /* 400 createHomeworkPlan: a set picked by hand holds nothing known (98 R15) */
  | "homeworkAlreadyIssued" /* 409 */
  | "blockedNumbers" /* 409, details.numbers: string[] */
  | "budgetExhausted" /* 429 WITHOUT retryAfterSeconds; optional details.resetAt */
  | "plannerUnavailable" /* 503, not transient */
  | "invalidResult" /* 400 */
  | "noHomeworkHandout" /* 404 handout requested for a homework draft */
  | "pdfRendererUnavailable" /* 503 format=pdf only; offer format=html */
  | "topicAndDeadlineRequired" /* 400 createHomeworkPlan, setHomeworkPlanDeadline: a deadline in the future is required */
  | "missingTopicOrDeadline" /* 400 */
  | "deadlinePassed" /* 400 */
  // 92 §3 open lessons, leaders, join requests, per-participant AI pick
  | "startsAtRequired" /* 400 */
  | "startsAtInPast" /* 400 */
  | "openLessonCreateFailed" /* 500 */
  | "leadClosed" /* 409 */
  | "leadersFull" /* 409 */
  | "releaseClosed" /* 409 */
  | "leadFailed" /* 500 */
  | "tooManyLeaders" /* 400 */
  | "joinRequestDecided" /* 409 */
  | "lessonEnded" /* 409 */
  | "noSeatsLeft" /* 409 */
  | "joinDecisionFailed" /* 500 */
  | "editNeedsItems" /* 400 */
  | "setFull" /* 409 */
  // 94 R11 planner rules
  | "deleteOnlyPrimary" /* 403 planner.deleteLesson by a co-leader — an endpoint 403: no sign-out, no /me refetch */
  | "lessonNotStarted" /* 409 planner.setItemResult with a result before the start by schedule */
  // §2.11 attendance, calls, statistics
  | "invalidMark" /* 400 */
  | "studentRequired" /* 400 */
  | "outcomeRequired" /* 400 */
  | "callDateInvalid" /* 400 recordParentCall: unparsable calledAt (94 R12) */
  | "callDateFuture" /* 400 recordParentCall: calledAt in the future */
  | "callDateTooOld" /* 400 recordParentCall: calledAt more than 60 days back */
  | "loadFailed" /* 500; no method produces it since the statistics drill-down is gone (94 §3) */
  // §2.12 content, import
  | "formInvalid" /* 400 */
  | "filesUnavailable" /* 400 */
  | "emptyNumbers" /* 400 */
  | "numbersTwin" /* 400 */
  | "numbersConfirm" /* 409, details = fresh NumbersChangePreview */
  | "numbersAssigned" /* 409, details = fresh NumbersChangePreview */
  | "deleteChanged" /* 409, details = fresh TopicImpact */
  | "listChanged" /* 409 */
  | "invalidRequest" /* 400 */
  | "latexRequired" /* 400 */
  | "topicMissing" /* 400 */
  | "importInvalid" /* 400 */
  | "topicDeleted" /* 404 */
  | "fileTooBig" /* 413, import text > 2 MiB */
  | "writeFailed" /* 500 */
  // 94 R7 lesson whiteboard (`board.*`; boardImageNotFound is in NOT_FOUND_ERROR_CODES)
  | "boardNotOpenYet" /* 409 the board opens 30 min before the start */
  | "boardUnscheduled" /* 409 the lesson has no start time */
  | "boardClosed" /* 410 60 min after the end the board is gone — the screen shows the closed state */
  | "boardLocked" /* 403 a student writes while «только смотрят» — an endpoint 403: no sign-out, no /me refetch */
  | "boardLeaderOnly" /* 403 a `state` op or a condition card from a student — an endpoint 403 */
  | "boardForeignSheet" /* 403 another pupil's named sheet: he only watches there — an endpoint 403 */
  | "boardPagesLimit" /* 403 a leader: no more sheets on this board — an endpoint 403 */
  | "boardStudentPagesLimit" /* 403 a pupil: the last five are the leader's, or he has added ten — an endpoint 403 */
  | "boardTooMany" /* 413 caps of items, weight, images, bytes and cards */
  | "boardBadImage" /* 400 size / bytes / geometry of an uploaded image */
  | "boardTooManyPixels" /* 400 the frame of the image is over 60 Mpx */
  | "boardBadPage" /* 400 page ≥ pageCount */
  | "boardIdTaken" /* 409 the image id belongs to another author's item */
  // 96 §3 «Сдать решение» from the board (`board.submitRegion`)
  | "boardEmptyArea" /* 400 nothing is drawn inside the frame */
  | "boardNothingToSubmit" /* 409 no number of the student can be handed in now */
  | "boardBusy" /* 503, retryAfterSeconds 60: too many pictures of boards are being made */
  | "boardSnapshotFailed" /* 503 the picture of the frame was not made */
  // 96 R7 the lesson video call (`lessonCalls.*`; `calls` are parent calls)
  | "lessonCallDisabled" /* 409 calls are off, or not for the leaders of this lesson */
  | "lessonCallLeaderOnly" /* 403 moderation by a student — an endpoint 403: no sign-out, no /me refetch */
  | "lessonCallNotOpenYet" /* 409 a leader enters 30 min before the start, a student 5 */
  | "lessonCallUnscheduled" /* 409 the lesson has no start time */
  | "lessonCallClosed" /* 410 20 min after the end, or finished by the teacher */
  | "lessonCallFull" /* 409 twelve people with the leader */
  | "lessonCallRemoved" /* 409 a leader removed the student */
  | "lessonCallElsewhere" /* 409 the caller is in the call from another device; `takeover: true` moves it here */
  | "lessonCallNotInCall" /* 409 the person to act on is not in the call */
  | "lessonCallServerDown" /* 503 WITHOUT retryAfterSeconds: the video server does not answer */
  // 100 §7.4 consent to the AI (`consent.*`; `noConsent` also of a check and of the summary)
  | "noConsent" /* 409 no consent to the AI: the photos stay, the teacher looks; the summary is not refreshed. Not repeatable */
  | "aiConsentBlocked" /* 409 the pupil cannot lift the «no» of his parent or of the school */
  | "consentChanged" /* 409 the answer the teacher was cancelling has been closed or replaced meanwhile: read again */
  // 92 R19: a mock method the area implementer has not written yet
  | "notImplemented" /* 501 */;

/** Every code this app version knows by name. */
export type KnownApiErrorCode = GlobalErrorCode | EndpointErrorCode;

/**
 * Code of an error envelope. Canonically `GlobalErrorCode | string` (00 §1.3): a newer server may send a code
 * this build does not know, so any string is accepted; the `string & {}` arm keeps literal autocomplete.
 */
export type ApiErrorCode = KnownApiErrorCode | (string & {});

/** Client-only code of `ApiError` with `status: 0`: no response, timeout, aborted. Never sent by a server. */
export type NetworkErrorCode = "network";

/** Values substituted into the dictionary template of `message` (e.g. `{ max: 10 }`, `{ number: "0512" }`). */
export type ApiErrorParams = Record<string, string | number>;
/** Machine data the UI acts on (e.g. `{ conflictNumbers: string[] }`, a fresh preview / impact object). */
export type ApiErrorDetails = Record<string, unknown>;

/** Body of EVERY non-2xx response, binary endpoints and the SSE handshake included. */
export type ApiErrorBody = {
  error: {
    /** Lower camelCase, for branching only. */
    code: ApiErrorCode;
    /** Localized by `Accept-Language`, shown verbatim. */
    message: string;
    /** Mirrors the `Retry-After` header. */
    retryAfterSeconds?: number;
    params?: ApiErrorParams;
    details?: ApiErrorDetails;
  };
};

// ───────────────────────────── files ─────────────────────────────

/** What a viewer needs. A response never contains a URL — bytes come only from `GET /files/{fileId}` via `FileService`. */
export type FileRef = Pick<StoredFile, "id" | "originalName" | "mimeType" | "size">;

/** Topic files and the upload result. */
export type StoredFileRef = FileRef & { uploadedAt: IsoDateTime };

/** A solution photo referenced by its file id only (check snapshot photo). */
export interface PhotoRef {
  /** `StoredFile` id — what `FileService` takes. */
  fileId: string;
  originalName: string;
}

/** A photo currently attached to a homework. */
export interface AttachedPhoto extends PhotoRef {
  /** `HomeworkSubmissionPhoto` id — what `deleteHomeworkPhoto` takes. */
  id: string;
  /** "image/png" | "image/jpeg" */
  mimeType: string;
  createdAt: IsoDateTime;
}

/** Result of a client method that downloads a generated document. `uri` = local file URI in the app cache. */
export type DownloadedFile = { uri: string; fileName: string };

/** A local file handed to an upload (multipart) method. */
export type FileUpload = {
  /** Local file URI. */
  uri: string;
  /** Original file name, 1..255 chars, with an allowed extension. */
  name: string;
  mimeType: string;
  /** Bytes, > 0. */
  size: number;
};

/** One picked / captured image. `name` must end in .png / .jpg / .jpeg. */
export type PhotoUpload = FileUpload & { mimeType: "image/png" | "image/jpeg" };

export type UploadCallOptions = {
  /** 0..100 integer: bytes sent / total. */
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
};

// ───────────────────────────── session ─────────────────────────────

export type AuthenticatedUser = { id: string; name: string; email: string; role: UserRole; createdAt: IsoDateTime };

export type LoginRequest = { login: string; password: string; deviceName?: string };
/** `token` is the opaque bearer token; kept in secure storage only. */
export type LoginResponse = {
  token: string;
  expiresAt: IsoDateTime;
  user: AuthenticatedUser;
  /** The password is made from the user's name or login (old accounts): the app asks to change it. */
  passwordWeak?: true;
  legal: LegalStatus;
};
/** `sessionExpiresAt` slides: any authenticated call extends the session to now + 30 days (owner 22.12.2026). */
export type MeResponse = { user: AuthenticatedUser; sessionExpiresAt: IsoDateTime; legal: LegalStatus };
export type ChangePasswordRequest = { currentPassword: string; newPassword: string; confirmPassword: string };
/** Rotated session: every other session of the user is deleted and the stored token must be replaced. */
export type ChangePasswordResponse = { token: string; expiresAt: IsoDateTime };

// ───────────────────────────── pre-login meta ─────────────────────────────

/** Compile-time constants + the one public setting. Runtime switches travel with screen payloads, never here. */
export interface MetaResponse {
  serverNow: IsoDateTime;
  timeZone: "Europe/Moscow";
  locales: ["ru", "en"];
  /** "" hides the help line on the login screen. */
  loginHelpContact: string;
  limits: {
    uploadMaxBytes: 15728640;
    allowedUploadExtensions: [".pdf", ".docx", ".png", ".jpg", ".jpeg"];
    photoExtensions: [".png", ".jpg", ".jpeg"];
    lessonSubmissionMaxPhotos: 3;
    parentCallDueDays: 30;
    parentCallOverdueDays: 45;
    lessonDurationMinutes: { min: 15; max: 240; default: 60 };
    homeworkDailyMinutes: { min: 15; max: 240; default: 60 };
    speed: { min: 1; max: 10 };
    maxStudentsPerLesson: 30;
    maxItemsPerPart: 40;
    maxTitleLength: 200;
    maxTeacherNoteLength: 500;
  };
}

// ───────────────────────────── device preferences (never sent to a server in v1) ─────────────────────────────

/** Per-device, never stored on the account, survives logout. */
export interface InterfacePreferences {
  locale: Locale;
  themeMode: ThemeMode;
  hints: HintsMode;
}

export const DEFAULT_INTERFACE_PREFERENCES: InterfacePreferences = { locale: "ru", themeMode: "system", hints: "off" };

// ───────────────────────────── navigation ─────────────────────────────

/** The 44 registered screens (12 shared, 8 student, 24 staff). Registry: `src/navigation/registry.ts` (96 §4.1, 100 §8.3). */
export type ScreenId =
  | "auth.launch" | "auth.login" | "auth.terms" | "legal.index" | "legal.document" | "shell.notifications" | "shell.settings" | "shell.numberSearch" | "shared.fileViewer"
  | "board.main" | "board.pdf" | "lessonCall.main"
  | "student.home" | "student.lesson" | "student.homeworks" | "student.homework" | "student.deadlines"
  | "student.theory" | "student.info" | "student.number"
  | "teacher.home" | "teacher.students" | "teacher.consents" | "teacher.student.about" | "teacher.student.review" | "teacher.student.assign"
  | "teacher.student.lessons"
  | "content.topics" | "content.topic" | "content.topicEdit" | "content.number"
  | "planner.lessons" | "planner.drafts" | "planner.lessonNew" | "planner.lessonBoard" | "planner.draftNew" | "planner.draftBoard"
  | "planner.schedule"
  | "calls.list" | "developer.accounts" | "stats.main" | "stats.students" | "developer.panel" | "developer.journal";

/** A primary section of a role's root navigator, in site order. */
export type NavSection = {
  screen: ScreenId;
  /** Dictionary path under `dict`, e.g. "nav.student.overview". */
  labelKey: string;
  /** Site route, kept for traceability only. */
  webPath: string;
  /** "gear" = `shell.settings`. */
  placement: "tab" | "more" | "gear";
};

/** Tabs of the developer panel. */
export type DeveloperPanelTab = "status" | "actions" | "broadcast" | "settings";

/**
 * The only thing the app navigates by (notifications, history references, search results). `/board/{id}` has no
 * target: nothing links to it from stored text (94 §4.5); its PDF and the call do (96 §4.4).
 */
export type NavTarget =
  | { screen: "student.homeworks" }
  | { screen: "student.deadlines" }
  /** `lesson-join-decided` approve (`/student/lesson`). */
  | { screen: "student.lesson" }
  | { screen: "planner.schedule" }
  /** TEACHER and DEVELOPER (94 R4). */
  | { screen: "teacher.student.about"; studentId: string }
  | { screen: "student.homework"; assignmentId: string }
  | { screen: "student.number"; number: string }
  | { screen: "content.number"; topicId: string; number: string }
  | { screen: "calls.list"; studentId: string }
  /** The one summary reminder «Пора позвонить: N» (`?scope=all`). */
  | { screen: "calls.list"; scope: "all" }
  /** `whiteboard-pdf` (`/board/{id}/pdf`), every role. */
  | { screen: "board.pdf"; lessonId: string }
  /** One of the four legal documents (`/legal/{slug}`), every role and signed out: a link inside the text of a document. */
  | { screen: "legal.document"; slug: LegalDocumentSlug }
  /** The shared link of a lesson's video call (`/call/{id}`), every role. */
  | { screen: "lessonCall.main"; lessonId: string }
  | { screen: "developer.panel"; tab: DeveloperPanelTab }
  /** `section` = journal sections joined with «,» (`parseJournalSections`); `actor` = actor id. */
  | { screen: "developer.journal"; outcome?: "failed" | "broken"; days?: number; section?: string; actor?: string }
  /** The risk list's «gone» link (`?activity=inactive`). */
  | { screen: "developer.accounts"; activity?: "inactive" }
  /** The defaults — this month, the homework sort — have no param; `from` / `to` (Moscow days) only with "custom". */
  | {
      screen: "stats.main";
      period?: Exclude<StatsPreset, "month">;
      from?: string;
      to?: string;
      sort?: Exclude<TeacherSort, "homework">;
    }
  /** «Прогресс учеников»: the students of a topic or a search by name; neither = «Требуют внимания». */
  | { screen: "stats.students"; topic?: string; q?: string }
  | { screen: "planner.lessonBoard"; lessonId: string }
  | { screen: "teacher.student.review"; studentId: string; assignmentId?: string };

// ───────────────────────────── notifications ─────────────────────────────

export type NotificationItem = {
  id: string;
  /** A `NotificationType` or an unknown string from a newer server. */
  type: string;
  /** Rendered for `Accept-Language`. */
  title: string;
  body: string | null;
  /** Lets the app re-render the text on a language switch. */
  params: NotificationParams | null;
  /** Stored site path, diagnostics only — never parsed by the app. */
  href: string | null;
  /** `resolveHrefTarget(href, role)`, computed by the server / mock; null = only mark read. */
  target: NavTarget | null;
  readAt: IsoDateTime | null;
  createdAt: IsoDateTime;
};

export type NotificationsResponse = {
  /** The newest 20, then every older UNREAD row, at most 100 more (98 R23); newest first. */
  notifications: NotificationItem[];
  /** Count of ALL unread notifications. */
  unreadCount: number;
};

/**
 * How a lesson is named (98 R13). Rendered by the server in the session locale and the device zone (94 R1); the app never
 * builds a title. A part of every DTO of a lesson that a screen shows beside a day or in a list.
 */
export type LessonNaming = {
  /** The full title: «Математика, пятница 18:30» or the teacher's own. For questions, notifications, the call, files. */
  title: string;
  /** The title is automatic: a list of the staff puts the only student's name in its place (`lessonRowName`). */
  autoTitle: boolean;
  /** The name beside a day or a time: «Математика», or the teacher's own title. */
  nameNearTime: string;
};

/**
 * Lesson title params of a notification: the Russian snapshot `title`, plus `autoTitle` + `subject` for an
 * auto-titled lesson so the app rebuilds the title in the reader's locale and zone (`lessonDisplayTitle`, 94 R1).
 * Old rows without `autoTitle` show the stored title.
 */
export type LessonTitleParams = { title: string; autoTitle?: true; subject?: Subject };

/** Shape of `params` per known notification type. */
export type NotificationParamsByType = {
  /** `topic` = all topics of the homework joined with ", " (main first); `topicCount` picks the "many topics" title. */
  "homework-assigned":
    | { variant: "assigned"; topic: string | null; topicCount: number; numbers: string; count: number; deadlineAt: IsoDateTime }
    /** An AI edit of an issued homework was applied (opens the homework). */
    | {
        variant: "edited";
        topic: string | null;
        topicCount: number;
        added: number;
        removed: number;
        /** Codes of the added / removed numbers («204, 205», `homeworkNumbersLabel`); absent on old rows. */
        addedNumbers?: string | null;
        removedNumbers?: string | null;
        deadlineAt: IsoDateTime | null;
      }
    /** Legacy rows only; nothing creates it now. */
    | { variant: "deadline"; topic: string | null; topicCount?: number; numbers: string; count: number; deadlineAt: IsoDateTime };
  "homework-checked": { correct: number; incorrect: number; uncertain: number; applied: number };
  /**
   * The teacher has marked a homework that was handed in (100 §7.4). `title`, `order`, `topics` name it as in `homework-submitted`; the
   * three figures are the marks he has put on what was sent, a zero is not said.
   */
  "homework-reviewed": { title: string | null; order: number; topics: string; solved: number; mistakes: number; unsolved: number };
  /** Staff: a student has sent a homework solution. One row per homework and recipient, raised again by news (98 §6). */
  "homework-submitted": {
    assignmentId: string;
    name: string;
    /** The teacher's own title; null = «ДЗ N · Тема» from `order` and `topics`; of the first one (`order` 1) «ДЗ · Тема». */
    title: string | null;
    order: number;
    topics: string;
    /** Photos attached now that wait for a check; 0 once a teacher has seen all of them (`reviewed`). */
    photos: number;
    /** Over the whole homework, the freshest verdict of every number; absent while no check has ended. */
    correct?: number;
    incorrect?: number;
    uncertain?: number;
    /** The last check found no number of this homework in the photos (and no teacher has marked a number since). */
    nothingFound: boolean;
    /** A teacher has seen every photo and marked a number himself — «проверено учителем» (99 §5.2). Absent on old rows. */
    reviewed?: boolean;
  };
  /** A lesson was deleted before its start: an open one the student signed up for, or one set for him (`assigned`). */
  "lesson-cancelled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "assigned" };
  /** A lesson was set for the student (`lessonScheduleNotice`), or moved (`variant: "moved"`). */
  "lesson-scheduled": LessonTitleParams & { startsAt: IsoDateTime; variant?: "moved" };
  /** The leader let the student into a running open lesson (`approve`), or declined. */
  "lesson-join-decided": LessonTitleParams & { decision: JoinDecision; startsAt?: IsoDateTime };
  /** The PDF of a closed lesson board is kept until `until`. */
  "whiteboard-pdf": LessonTitleParams & { startsAt?: IsoDateTime; until: IsoDateTime };
  /** One summary of every student to call. */
  "parent_call_due":
    | { count: number; overdue: number }
    /** Rows before 22.12.2026, one per student; nothing creates them now. */
    | { state: "due" | "overdue"; name: string; days: number; hasReachedCall: boolean };
  "dev_errors": { count: number };
  "dev_ai_budget_warn": { used: number; limit: number };
  "dev_ai_budget_out": { used: number; limit: number };
  "dev_stale_checks": { count: number };
  "dev_storage": { gb: string };
  "broadcast": null;
};

/** `POST /devices` body. In the contract, but `ApiClient` v1 has no method for push registration. */
export type PushDeviceRequest = { pushToken: string; platform: "ios" | "android"; locale: Locale };

// ───────────────────────────── realtime ─────────────────────────────

export type DashboardRealtimeEvent =
  /** First frame of a stream; swallowed by the client. */
  | { kind: "connected"; occurredAt: IsoDateTime }
  | { kind: "students-changed"; occurredAt: IsoDateTime }
  | { kind: "topic-content-changed"; occurredAt: IsoDateTime; topicId?: string }
  | { kind: "student-progress-changed"; occurredAt: IsoDateTime; studentId: string; topicId?: string }
  | { kind: "student-deadlines-changed"; occurredAt: IsoDateTime; studentId: string; topicId?: string }
  /** `teacherId` = primary leader; null = open lesson without a leader (only DEVELOPER receives it). Co-leaders receive it too. */
  | { kind: "lesson-activity"; occurredAt: IsoDateTime; lessonId: string; teacherId: string | null; studentId?: string }
  /** The open-lesson schedule changed (no personal data) — delivered to every role. */
  | { kind: "schedule-changed"; occurredAt: IsoDateTime; lessonId?: string }
  /** The bell of ONE user changed: only he receives it, whatever the role; his bell is read again, the page is not (98 R23). */
  | { kind: "notifications-changed"; occurredAt: IsoDateTime; userId: string };

/** What a `subscribeRealtime` listener receives: the seven event kinds, never `connected`. */
export type RealtimeEvent = Exclude<DashboardRealtimeEvent, { kind: "connected" }>;

export type RealtimeConnectionState =
  | { status: "connecting" }
  /** After the swallowed `connected` frame. */
  | { status: "open"; connectedAt: IsoDateTime }
  /**
   * Refused handshake, never shown to the user. The shell stream retries after max(`retryAfterSeconds`,
   * `reconnectDelay(n)`): min(60 s, 4 s · 2^min(n, 4)) × 0.6 … 1.4; the board stream (`board.subscribe`) after a flat 5 s.
   */
  | { status: "refused"; code: "tooManyConnections" | "rateLimited" | "serviceUnavailable"; retryAt: IsoDateTime }
  /** No listeners, app in background, or signed out. */
  | { status: "closed" };

/** `GET /sync/changes?since=` body. In the contract, but `ApiClient` v1 has no method for it. */
export type SyncChangesResponse = { serverTime: IsoDateTime; changed: RealtimeEvent["kind"][] };

// ───────────────────────────── streak / timeline ─────────────────────────────

/**
 * One Moscow day of progress marks (site `lib/progress-timeline.ts`). Since the 94 sync no response carries it
 * (the statistics drilldown is gone); kept identical to the domain type, which feeds the streak.
 */
export type TimelineEntry = {
  date: DateKey;
  /** GREEN and YELLOW marks of the day together. */
  closedCount: number;
  /** Of them YELLOW (93-sync-student M6); absent in an old cached timeline row. */
  yellowCount?: number;
  redCount: number;
};

export type StudentStreak = {
  currentStreak: number;
  bestStreak: number;
  solvedToday: number;
  solvedThisWeek: number;
  /** YELLOW marks of the last 7 days (part of `solvedThisWeek`; site `lib/student-streak.ts`). */
  mistakesThisWeek: number;
  activeDaysThisWeek: number;
  /** 7 entries, last = today. `dayLabel` is ignored by the client (it formats the day itself). */
  dailyActivity: { date: DateKey; dayLabel: string; count: number }[];
};

/** Computed on the client from `StudentStreak.currentStreak`. */
export type StudentStreakColorMeta = {
  tier: StudentStreakColorTier;
  currentThreshold: number | null;
  nextThreshold: number | null;
  daysToNextThreshold: number | null;
};

// ───────────────────────────── number search (one shape for all roles) ─────────────────────────────

/** One number under the search field (`lib/number-suggest.ts` of the site). */
export type NumberSuggestion = {
  /** Recorded spelling (leading zeros kept). */
  number: string;
  topicId: string;
  topicTitle: string;
  /** Third digit of a six-digit code; null — a number of another format. */
  level: number | null;
};

/** `GET /number-suggest?q=`. */
export type NumberSuggestResponse = {
  /** ≤ 6 (`LIMITS.numberSuggestions`): the numbers that begin with what was typed. */
  items: NumberSuggestion[];
  /** Only when `items` is empty: the numbers next to the one that does not exist («021004» → 021001–021003). */
  near: NumberSuggestion[];
  /** There are more than shown: the next digit narrows the list. */
  more: boolean;
};
