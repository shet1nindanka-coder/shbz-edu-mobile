/**
 * Limits and constants as typed consts — one table for client-side validation and the mock validators.
 * Sources: docs/spec/00-unified-contract.md §1.3 (`MetaResponse.limits`), §2 ("Limit" columns), §2.3, §2.14;
 * docs/spec/09-data-i18n-math.md §1.7; 90-addendum-3 (AI budgets); the table of docs/spec/96-sync-contract.md §2.2.
 *
 * Runtime switches (`aiMode`, `aiAvailable`, `idleWarnMinutes`,
 * `idleAlertMinutes`, `limits.maxPhotosPerAssignment`) are NOT constants: they arrive inside the payload of
 * the screen that needs them.
 */
import type { SiteSettings } from "./entities";
import type { MetaResponse } from "./shared";

// ───────────────────────────── MetaResponse.limits (compile-time constants) ─────────────────────────────

/** Exactly what `GET /meta` returns in `limits`. */
export const META_LIMITS: MetaResponse["limits"] = {
  uploadMaxBytes: 15728640,
  allowedUploadExtensions: [".pdf", ".docx", ".png", ".jpg", ".jpeg"],
  photoExtensions: [".png", ".jpg", ".jpeg"],
  lessonSubmissionMaxPhotos: 3,
  parentCallDueDays: 30,
  parentCallOverdueDays: 45,
  lessonDurationMinutes: { min: 15, max: 240, default: 60 },
  homeworkDailyMinutes: { min: 15, max: 240, default: 60 },
  speed: { min: 1, max: 10 },
  maxStudentsPerLesson: 30,
  maxItemsPerPart: 40,
  maxTitleLength: 200,
  maxTeacherNoteLength: 500,
};

export const SERVER_TIME_ZONE = "Europe/Moscow" as const;

// ───────────────────────────── 09 §1.7 — limits and constants ─────────────────────────────

export const LIMITS = {
  /** `MAX_USER_NAME_LENGTH` */
  userNameMaxLength: 120,
  /** `MAX_LOGIN_LENGTH` */
  loginMaxLength: 254,
  /** 8..256 chars, ≥ 1 letter, ≥ 1 digit, not a common password (`PasswordProblem`). */
  password: { minLength: 8, maxLength: 256 },

  /** 15 MiB per file; a student photo request: total ≤ 15 MiB, body ≤ 15 MiB + 512 KiB. */
  uploadMaxBytes: 15 * 1024 * 1024,
  uploadRequestBodyMaxBytes: 15 * 1024 * 1024 + 512 * 1024,
  /** 1..255 chars, no control chars (`params.max` of `uploadBadName`). */
  uploadFileNameMaxLength: 255,
  allowedUploadExtensions: [".pdf", ".docx", ".png", ".jpg", ".jpeg"],
  /** Student solution photos. */
  photoExtensions: [".png", ".jpg", ".jpeg"],
  allowedUploadMimeTypes: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
    "image/png",
    "image/jpeg",
  ],
  photoMimeTypes: ["image/png", "image/jpeg"],
  /** Import JSON text (`413 fileTooBig`). */
  importTextMaxBytes: 2 * 1024 * 1024,

  /** `SiteSettings.maxPhotosPerAssignment`: default 10, allowed 1..30 (the live value comes with the screen payload). */
  maxPhotosPerAssignment: { default: 10, min: 1, max: 30 },
  /** `MAX_HOMEWORK_PHOTOS`: photos of one homework no AI checks (100 §7.4); a check still takes at most the setting above. */
  homeworkPhotosWithoutAi: 30,
  /** `LESSON_SUBMISSION_MAX_PHOTOS` */
  lessonSubmissionMaxPhotos: 3,
  /** Thumbnail: width 320 px, WebP quality 72. */
  thumbnail: { widthPx: 320, webpQuality: 72 },

  /** Student note on a number; the server trims and cuts. */
  noteMaxLength: 240,
  /** `MAX_NUMBERS` of `parseNumbersInput`. */
  maxNumbersPerInput: 2000,
  /** `MAX_HOMEWORK_NUMBERS`: numbers in one homework (`400 tooManyHomeworkNumbers`). */
  homeworkMaxNumbers: 100,
  /** Number search input: `^\d{1,20}$` (`parseNumberQuery`); a zero somebody typed counts («021» is 021001). */
  numberSearchMaxDigits: 20,
  /** `NUMBER_SUGGEST_LIMIT`: numbers under the search field. */
  numberSuggestions: 6,
  /** `PULSE_EXPANDED_LIMIT`: rows of «Ученики» on the teacher's overview after «Показать ещё». */
  pulseRowsExpanded: 40,

  lessonDurationMinutes: { min: 15, max: 240, default: 60 },
  /** Homework draft: daily minutes; days to the deadline are clamped to 1..60. */
  homeworkDailyMinutes: { min: 15, max: 240, default: 60 },
  homeworkDaysToDeadline: { min: 1, max: 60 },
  /** `MIN_SPEED..MAX_SPEED` */
  speed: { min: 1, max: 10 },
  /** `MAX_GROUP_SIZE`: students in one lesson / homework draft. */
  maxStudentsPerLesson: 30,
  /** `MAX_PLAN_ITEMS`: items per part (main / extra) of one participant's set. */
  maxItemsPerPart: 40,
  /** `MAX_TITLE_LENGTH` — lesson / draft title. */
  maxTitleLength: 200,
  /** `MAX_TEACHER_NOTE_LENGTH` */
  maxTeacherNoteLength: 500,
  /** AI item comment / plan summary. */
  aiItemCommentMaxLength: 200,
  aiPlanSummaryMaxLength: 400,
  /** `StudentProfile.aiNote` */
  aiNoteMaxLength: 300,
  /** Open lessons: seats 1..30, default 10. */
  openLessonCapacity: { min: 1, max: 30, default: 10 },
  /** `MAX_LESSON_LEADERS` — leaders of one lesson set by the developer. */
  maxLessonLeaders: 10,
  /** Instruction of an AI edit of an issued homework. */
  homeworkEditInstructionMaxLength: 500,
  /** `?show=` paging (R12): students / accounts / lesson targets 30..300 step 30, journal 50..500 step 50. */
  studentListShow: { min: 30, max: 300, step: 30 },
  journalShow: { min: 50, max: 500, step: 50 },
  /** People search inside lists (`q`). */
  listSearchMaxLength: 80,
  journalSearchMaxLength: 100,
  journalExportMaxRows: 20000,
  /** Solution photos: frames above this are rejected before decoding; long side and JPEG quality after re-encode. */
  photoMaxDecodedPixels: 60_000_000,
  photoMaxSide: 2560,
  photoJpegQuality: 0.88,

  /** Calendar days (Moscow) since the anchor. */
  parentCallDueDays: 30,
  parentCallOverdueDays: 45,
  /** `PARENT_CALL_HISTORY_LIMIT`: entries inside the overview. */
  parentCallHistoryShown: 20,
  /** Default `limit` of the full history endpoint. */
  parentCallHistoryPageSize: 100,
  parentCallCommentMaxLength: 4000,

  progressHistoryPageSize: 20,
  notificationsReturned: 20,
  /** `OLDER_UNREAD_LIMIT`: unread rows shown over the newest ones, or the counter would count what the list has not. */
  olderUnreadNotificationsReturned: 100,
  /** `MAX_DRAFTS`: unissued drafts shown at the student. */
  homeworkDraftsAtStudent: 5,
  journalDays: { min: 0, max: 365, default: 7 },
  /** Homework checks shown in review (newest per assignment); retention keeps 50 completed per student. */
  homeworkChecksInReview: 15,
  completedChecksKeptDefault: 50,
  broadcast: { titleMinLength: 1, titleMaxLength: 120, bodyMaxLength: 300 },

  /** Streak / timeline window, days. */
  streakWindowDays: 112,
  /** "Deadline soon" window (`SOON_WINDOW_MS`). */
  deadlineSoonMs: 72 * 60 * 60 * 1000,
  /** A participant pending longer than this is "stale" — "plan lost, retry" (`STALE_PLAN_MS`). */
  stalePlanMs: 15 * 60 * 1000,
  /** Lazy finalisation window of a live lesson after its end. */
  lessonFinalizeWindowMs: 48 * 60 * 60 * 1000,
  /** `SESSION_TTL_DAYS`, from the last visit: any authenticated call extends the session, at most once a day. */
  sessionTtlDays: 30,
  /** `MAX_SESSIONS_PER_USER`: a new sign-in closes the oldest. */
  maxSessionsPerUser: 20,
} as const;

/** Client-side time limits of an HTTP client (site `lib/client-request.ts`); the mock never times out. */
export const REQUEST_TIMEOUTS = { defaultMs: 20_000, longMs: 120_000 } as const;

// ───────────────────────────── polling and realtime (00 §2.3) ─────────────────────────────

export const POLLING = {
  /** Student homework check and live-lesson state: first poll 4 s after a start, next delay `baseMs · min(2^failures, maxBackoffFactor)`, stop after `maxConsecutiveFailures`. */
  studentCheck: { baseMs: 4000, maxBackoffFactor: 8, maxConsecutiveFailures: 5 },
  /** AI plan status on the lesson / draft boards. */
  planStatusBoardMs: 2000,
  /** AI plan status on the student card ("Lessons" tab). */
  planStatusStudentCardMs: 2500,
  /** Fallback poll of the teacher live board (`…/live` signature). */
  lessonLiveMs: 15000,
  /** Debounce of a refetch triggered by a realtime event. */
  realtimeRefetchDebounceMs: 1500,
  /** The bell after the first `notifications-changed` of a burst (`BELL_SETTLE_MS`): photos are sent one by one. */
  bellSettleMs: 1000,
} as const;

export const REALTIME = {
  /** Comment `: ping` interval of the SSE stream. */
  pingIntervalMs: 25000,
  /** Open streams per user (the third → `429 tooManyConnections`, `retryAfterSeconds: 5`). */
  maxConnectionsPerUser: 2,
} as const;

/** Row of `calls.list` is scrolled into view and flashed for this long (`HIGHLIGHT_FLASH_MS`). */
export const HIGHLIGHT_FLASH_MS = 1500;

// ───────────────────────────── AI budgets and queues (00 §2.14, 90-addendum-3) ─────────────────────────────

/** Fixed 24-hour window aligned to 00:00 UTC (03:00 Moscow) — not a rolling window. */
export const AI_BUDGET_WINDOW_MS = 86_400_000;

/**
 * The four school-wide daily AI budgets (91-sync-developer C5): limiter scope → the setting its limit derives
 * from. Read the limit with `aiBudgetLimit` — the portraits budget is half of the plan budget (at least 10).
 */
export const AI_BUDGETS = {
  "api:homework-checks:global": "aiDailyLimit",
  "api:lesson-checks:global": "lessonCheckDailyLimit",
  "api:ai-plans:global": "aiPlanDailyLimit",
  "api:ai-portraits:global": "aiPlanDailyLimit",
} as const satisfies Record<string, keyof SiteSettings>;

/** Panel key of each budget scope (`AI_BUDGET_KEYS` order). */
export const AI_BUDGET_KEY_BY_SCOPE = {
  "api:homework-checks:global": "homeworkChecks",
  "api:lesson-checks:global": "lessonChecks",
  "api:ai-plans:global": "plans",
  "api:ai-portraits:global": "portraits",
} as const satisfies Record<keyof typeof AI_BUDGETS, "homeworkChecks" | "lessonChecks" | "plans" | "portraits">;

/** The live limit of a budget; portraits = `portraitDailyLimit(aiPlanDailyLimit)` = max(10, floor(limit / 2)). */
export function aiBudgetLimit(scope: keyof typeof AI_BUDGETS, settings: Pick<SiteSettings, (typeof AI_BUDGETS)[keyof typeof AI_BUDGETS]>): number {
  const base = settings[AI_BUDGETS[scope]];
  return scope === "api:ai-portraits:global" ? Math.max(10, Math.floor(base / 2)) : base;
}

export const AI_QUEUES = {
  /** Waiting checks (homework + lesson) → `503 queueFull`, `retryAfterSeconds: 120`. */
  checkQueueMax: 200,
  checkQueueRetryAfterSeconds: 120,
  /** Waiting plan generations → create: `plan: "queueFull"`; regenerate: `503 queueFull`. */
  planQueueMax: 150,
  /** Of them, generations of one teacher. */
  planQueueMaxPerTeacher: 90,
} as const;

/**
 * Personal daily shares of the AI (96 R14): one student or one teacher cannot use up the school's day. Fixed window
 * `AI_BUDGET_WINDOW_MS`, identifier = the user's id, limits in `src/domain/ai-personal-limits.ts`. Lesson plans, homework
 * sets and AI edits of a homework draw on the teacher's share, portraits do not; a DEVELOPER has none.
 */
export const AI_PERSONAL_SCOPES = {
  homework: "api:homework-checks:student-day",
  lesson: "api:lesson-checks:student-day",
  plans: "api:ai-plans:teacher-day",
} as const;

/** `retryAfterSeconds` the server sends with fixed-wait errors. */
export const RETRY_AFTER_SECONDS = {
  serviceUnavailable: 5,
  tooManyConnections: 5,
  checkQueueFull: 120,
  reportsBusy: 30,
  serverBusy: 60,
  uploadsInProgress: 15,
  pdfBusy: 60,
  boardBusy: 60,
} as const;

/** PDF exports in flight, process-wide (`503 reportsBusy`). */
export const PDF_EXPORTS_IN_FLIGHT_MAX = 2;

// ───────────────────────────── per-user rate limits (the "Limit" columns of 00 §2) ─────────────────────────────

export type RateLimitRule = {
  /** A fixed number, or the `SiteSettings` key that holds the limit. */
  limit: number | { setting: keyof SiteSettings; default: number };
  windowSeconds: number;
  /** "sliding" = timestamps of accepted attempts; "fixed" = window aligned to the epoch. */
  window: "fixed" | "sliding";
  /** What the bucket is keyed by. */
  per: "user" | "address" | "address+login" | "login";
  /** `ApiClient` methods ("member.method") that consume this bucket; "files" = `FileService`. */
  methods: readonly string[];
};

/**
 * Rate-limit buckets keyed by the site's limiter scope. Methods listed together share one bucket.
 * Exceeding a bucket → `429 rateLimited` with `retryAfterSeconds`; never auto-retry a mutation.
 * Methods that are absent have no rate limit on the site.
 */
export const RATE_LIMITS = {
  // Checked before the credentials, in this order; only failures count (site 23.12.2026): a success and a failure
  // on the server's side give the `login:ip` hit back, a success clears the other four.
  "login:ip": { limit: 60, windowSeconds: 600, window: "sliding", per: "address", methods: ["shell.login"] },
  "login:ip-login": { limit: 8, windowSeconds: 600, window: "sliding", per: "address+login", methods: ["shell.login"] },
  "login:login": { limit: 20, windowSeconds: 900, window: "fixed", per: "login", methods: ["shell.login"] },
  // The same day's failures, fixed 24-hour windows; a password reset clears "login:login" and "login:login-day" only.
  "login:address-day": { limit: 40, windowSeconds: 86_400, window: "fixed", per: "address+login", methods: ["shell.login"] },
  "login:login-day": { limit: 400, windowSeconds: 86_400, window: "fixed", per: "login", methods: ["shell.login"] },
  // Never refuses: past it a success no longer clears the counters above.
  "login:success": { limit: 20, windowSeconds: 600, window: "sliding", per: "user", methods: ["shell.login"] },
  "profile:name-update": { limit: 10, windowSeconds: 600, window: "sliding", per: "user", methods: ["shell.updateProfile"] },
  // Consumed after validation, before the current-password check.
  "profile:password-update": { limit: 5, windowSeconds: 900, window: "fixed", per: "user", methods: ["shell.changePassword"] },
  "api:notifications": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["shell.listNotifications", "shell.markNotificationsRead"] },
  "api:realtime-connect": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["shell.subscribeRealtime"] },
  "api:streak": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["shell.getStreak"] },
  // One request a digit while a person types, the same for the three roles.
  "api:number-suggest": { limit: 240, windowSeconds: 60, window: "fixed", per: "user", methods: ["shell.suggestNumbers"] },
  "api:file-read": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["files"] },
  "api:teacher-uploads": { limit: 60, windowSeconds: 600, window: "fixed", per: "user", methods: ["content.uploadFile"] },

  // Only «Разрешаю»: a refusal is never refused, its repeat writes nothing (100 §7.4).
  "consent:answer-daily": { limit: 30, windowSeconds: 86_400, window: "sliding", per: "user", methods: ["consent.setAiConsent"] },

  "api:student-status": { limit: 90, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentStudy.saveNumberNote"] },

  "api:homework-submissions": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentWork.uploadHomeworkPhotos", "studentWork.deleteHomeworkPhoto"] },
  // Plus the student's daily share (`AI_PERSONAL_SCOPES.homework`) and the school-wide budget "api:homework-checks:global".
  "api:homework-checks": { limit: { setting: "aiPerStudentHourlyLimit", default: 10 }, windowSeconds: 3600, window: "fixed", per: "user", methods: ["studentWork.startHomeworkCheck"] },
  "api:homework-check-status": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentWork.getLatestHomeworkCheck"] },
  "api:lesson-signups": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentStudy.signUpForLesson", "studentStudy.cancelLessonSignup"] },
  "api:lesson-join-requests": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentStudy.requestToJoinLesson", "studentStudy.withdrawJoinRequest"] },
  "api:lesson-join": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentWork.joinLesson"] },
  // Plus the student's daily share (`AI_PERSONAL_SCOPES.lesson`) and the school-wide budget "api:lesson-checks:global".
  "api:lesson-checks": { limit: { setting: "lessonCheckPerStudentHourlyLimit", default: 30 }, windowSeconds: 3600, window: "fixed", per: "user", methods: ["studentWork.submitLessonItem", "board.submitRegion"] },
  "api:lesson-check-status": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentWork.getLiveLessonState"] },

  "create-student": { limit: 60, windowSeconds: 600, window: "fixed", per: "user", methods: ["teacherStudents.createStudent"] },
  "reset-student-password": { limit: 20, windowSeconds: 600, window: "fixed", per: "user", methods: ["teacherStudents.resetStudentPassword"] },
  "api:teacher-homeworks": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.issueHomework", "teacherStudents.cancelHomework"] },
  "api:teacher-number-status": { limit: 240, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.setNumberStatus"] },
  "api:student-deadlines": { limit: 240, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.setNumberDeadlines"] },
  "api:progress-history": { limit: 90, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.getProgressHistory"] },
  // 40 / 5 min for the student report; at most 2 exports in flight.
  "api:pdf-export": { limit: 40, windowSeconds: 300, window: "fixed", per: "user", methods: ["teacherStudents.downloadStudentReport"] },
  "api:favorite-students": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.setStudentFavorite"] },
  // Starting a portrait additionally draws on the school-wide budget "api:ai-portraits:global".
  "api:student-portrait": { limit: 20, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.requestStudentPortrait"] },
  // Plus the teacher's daily share (`AI_PERSONAL_SCOPES.plans`) and the school-wide budget "api:ai-plans:global".
  "api:homework-ai-edit": { limit: 20, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.requestHomeworkAiEdit"] },
  // The site uses one scope with two limits: 30 / 60 s for staff, 20 / 60 s for a student.
  "homework-pdf": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["teacherStudents.downloadHomeworkPdf"] },
  "homework-pdf#student": { limit: 20, windowSeconds: 60, window: "fixed", per: "user", methods: ["studentWork.downloadHomeworkPdf"] },

  "create-account": { limit: 20, windowSeconds: 600, window: "fixed", per: "user", methods: ["accounts.createAccount"] },
  "reset-teacher-password": { limit: 20, windowSeconds: 600, window: "fixed", per: "user", methods: ["accounts.resetTeacherPassword"] },

  // Plan generations additionally draw on the teacher's daily share and on the school-wide budget "api:ai-plans:global".
  "api:lesson-plan": { limit: 10, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.createLesson"] },
  "api:lesson-plan-participant": { limit: 40, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.regenerateParticipant"] },
  "api:lesson-live": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.getLessonLive"] },
  "api:lesson-schedule": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.scheduleLesson"] },
  "api:lesson-finish": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.finishLesson"] },
  "api:lesson-delete": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.deleteLesson"] },
  "api:lesson-items": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.saveLessonItems"] },
  "api:lesson-item-result": { limit: 240, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.setItemResult"] },
  "lesson-pdf": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.getHandoutUrl"] },
  // The site uses one scope with two limits: 10 / 60 s for create, 30 / 60 s for issue and delete.
  "api:homework-plan": { limit: 10, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.createHomeworkPlan"] },
  "api:homework-plan#issue-delete": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.issueHomeworkPlan", "planner.deleteHomeworkPlan", "planner.setHomeworkPlanDeadline"] },

  "api:lesson-attendance": { limit: 240, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.setAttendance"] },
  "api:open-lesson-create": { limit: 20, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.createOpenLesson"] },
  "api:open-lesson-lead": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.takeLessonLead", "planner.releaseLessonLead"] },
  "api:lesson-teacher": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.setLessonLeaders"] },
  "api:lesson-join-decisions": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["planner.decideJoinRequest"] },
  "api:parent-calls": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["calls.recordParentCall"] },
  "statistics-hours-export": { limit: 10, windowSeconds: 60, window: "fixed", per: "user", methods: ["stats.exportTeacherHours"] },
  "journal-export": { limit: 10, windowSeconds: 60, window: "fixed", per: "user", methods: ["developer.exportJournal"] },

  "api:topic-conditions": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.getTopicConditions"] },
  "api:topics-create": { limit: 12, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.createTopic"] },
  "api:topic-numbers-preview": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.previewNumbersChange"] },
  "api:topics-order": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.reorderTopics"] },
  "api:number-conditions": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.saveCondition", "content.deleteCondition"] },
  "api:number-answers": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.saveAnswer", "content.deleteAnswer"] },
  // Preview and apply each count.
  "api:topic-import": { limit: 10, windowSeconds: 60, window: "fixed", per: "user", methods: ["content.previewImport", "content.applyImport"] },

  // Lesson whiteboard (94 §2.2; site `app/api/lesson-boards/**`). Live chunks come every ~30 ms while writing and
  // the pointer up to ~20 times a second, hence the high limits.
  "api:whiteboard-read": { limit: 120, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.getBoard"] },
  "api:whiteboard-ops": { limit: 900, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.applyOps"] },
  "api:whiteboard-live": { limit: 4000, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.sendLive"] },
  "api:whiteboard-presence": { limit: 3000, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.sendPresence"] },
  "api:whiteboard-image": { limit: 40, windowSeconds: 600, window: "fixed", per: "user", methods: ["board.uploadImage"] },
  // A new sheet and «Все ко мне» / «Все по своим листам»: requests, not ops (101 §8).
  "api:whiteboard-page": { limit: 40, windowSeconds: 600, window: "fixed", per: "user", methods: ["board.addPage"] },
  "api:whiteboard-call": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.callStudents"] },
  // Of one pupil on one board (identifier `{lessonId}:{userId}`, `WHITEBOARD_MAX_PAGES_PER_STUDENT`); over it is `403 boardStudentPagesLimit`, not a 429.
  "whiteboard:student-pages": { limit: 10, windowSeconds: 43_200, window: "sliding", per: "user", methods: ["board.addPage"] },
  "api:whiteboard-image-read": { limit: 600, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.readImage"] },
  // The board stream's handshake; a refusal goes to `onState` and is retried after 5 s.
  "api:whiteboard-connect": { limit: 40, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.subscribe"] },
  "whiteboard-pdf": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["board.downloadPdf"] },

  // Lesson video call (site `lib/lesson-call-api.ts`). The state is polled every 10 s.
  "api:lesson-call-state": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["lessonCalls.getCall"] },
  "api:lesson-call-token": { limit: 30, windowSeconds: 60, window: "fixed", per: "user", methods: ["lessonCalls.issueCallToken"] },
  "api:lesson-call-moderate": { limit: 60, windowSeconds: 60, window: "fixed", per: "user", methods: ["lessonCalls.moderateCall"] },
  "api:lesson-call-report": { limit: 20, windowSeconds: 60, window: "fixed", per: "user", methods: ["lessonCalls.reportCallFailure"] },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitScope = keyof typeof RATE_LIMITS;
