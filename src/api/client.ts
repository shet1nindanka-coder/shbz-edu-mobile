/**
 * The `ApiClient` contract: thirteen members, 147 methods, one method per server operation.
 * Sources: docs/spec/00-unified-contract.md §2 (tables) and §2.13 (signatures); 90-addendum-5 Part B.4; changed by
 * the site syncs — docs/spec/91-sync-*.md reconciled in docs/spec/92-sync-contract.md, then docs/spec/93-sync-*.md
 * reconciled in docs/spec/94-sync-contract.md, then docs/spec/95-sync-*.md reconciled in
 * docs/spec/96-sync-contract.md, then docs/spec/97-sync-*.md reconciled in docs/spec/98-sync-contract.md, then
 * docs/spec/99-sync-contract.md, then docs/spec/100-sync-{consent,student,staff}.md reconciled in
 * docs/spec/100-sync-contract.md, then docs/spec/101-sync-{board,rest}.md reconciled in docs/spec/101-sync-contract.md
 * (authoritative on conflicts).
 *
 * Conventions (apply to every method unless its comment says otherwise):
 * - Paths are relative to `/api/mobile/v1`. Roles: S = STUDENT, T = TEACHER, D = DEVELOPER. Students are shared by
 *   the platform: any TEACHER works with any student, and a DEVELOPER opens the same student card (94 R4). "own"
 *   applies only to a teacher's own resources — lessons he leads or co-leads and his homework drafts; a foreign id
 *   there is a 404, never a 403.
 * - Lesson titles in every response are display titles, rendered by the server in the session locale and the
 *   device zone (94 R1); a lesson of a list or a board carries `LessonNaming` (98 R13), never `subject`.
 * - A method resolves to the wire body WITHOUT the `ok` flag and rejects with `ApiError` (`./errors`).
 * - "Errors" lists endpoint codes only. The global codes apply everywhere and are not repeated:
 *   `401 sessionExpired` (no valid session — the only code that signs the user out), `403 unauthorized`
 *   (wrong role; a DEVELOPER calling a TEACHER-only method), `403 developerRightsRequired` (developer-only
 *   endpoint called by a TEACHER), `403 legalRequired` (100 §8.1: a TEACHER or a DEVELOPER has not accepted the rules of the platform yet —
 *   every method but `getMeta`, `login`, `logout`, `getMe`, `getLegalDocuments`, `acceptTerms`, `suggestNumbers`, `subscribeRealtime`; the app
 *   shows `auth.terms`, it is not a role error), `400 invalidData`, `429 rateLimited` (+ `retryAfterSeconds`),
 *   `503 serviceUnavailable` (`retryAfterSeconds: 5`), `503 migrationMissing`,
 *   `500 saveFailed | deleteFailed | internalError`, `501 notImplemented` (mock only, 92 R19), and the client-only
 *   `network` (`status: 0`: no response, timeout, aborted `signal`). An endpoint 403 (`deleteOnlyPrimary`,
 *   `boardLocked`, `boardLeaderOnly`, `boardForeignSheet`, `boardPagesLimit`, `lessonCallLeaderOnly` …) never signs out and never re-fetches `/me`.
 * - Time limits (`REQUEST_TIMEOUTS`): 20 s without an answer → `network`; 120 s for the slow ones (topic import, broadcast
 *   and service actions, deletions with files, board image and submission); for uploads 120 s of silence.
 * - Three actions are safe to repeat by hand after a lost answer: `teacherStudents.createStudent` (2 min),
 *   `studentWork.uploadHomeworkPhotos` (10 min, the same bytes), `teacherStudents.issueHomework` and the issue of a draft
 *   (60 s, the same student, deadline and set) — the repeat answers with the first result.
 * - A method performs exactly one operation and never resolves synchronously (except `getHandoutUrl` and the two
 *   `subscribe…` methods, which return their unsubscribe function).
 *   Polling, optimistic state and query invalidation live in screen hooks above the client.
 * - Screens call across members: ownership follows the operation, not the screen.
 *
 * Implementations: `MockApiClient` (in-process, `src/mock`) now, `HttpApiClient` later. Screens receive the
 * client from `ApiProvider` (`./index`) and never import an implementation.
 */
import type {
  AccountCreateInput,
  AccountListPage,
  AccountListQuery,
  AiProfileRequest,
  AiProfileResponse,
  AssignBoardResponse,
  AddBoardPageResult,
  ApplyBoardOpsResult,
  AttendanceStatus,
  BoardImageFile,
  BoardImageUpload,
  BoardRegionInput,
  BoardStreamEvent,
  BoardSubscribeOptions,
  BoardView,
  BroadcastRequest,
  BroadcastResult,
  ChangePasswordRequest,
  ChangePasswordResponse,
  ConsentListQuery,
  CreateHomeworkPlanInput,
  CreateHomeworkPlanResponse,
  CreateLessonInput,
  CreateLessonResponse,
  CreateOpenLessonInput,
  CreateOpenLessonResponse,
  CreateTopicRequest,
  CreatedAccount,
  CreatedStudent,
  DeleteHomeworkPhotoResult,
  DeveloperPanelData,
  DownloadedFile,
  FileRef,
  FileUpload,
  FinishLessonResponse,
  GetHomeworkResponse,
  GetHomeworksResponse,
  GetLessonResponse,
  HandoutOptions,
  HintsMode,
  HomeworkAiEditView,
  HomeworkDeadlinesResponse,
  HomeworkMarkSeen,
  HomeworkNumberStatus,
  HomeworkPlanBoardModel,
  HomeworkPlanList,
  HomeworkPlanListQuery,
  HomeworkPlanNewModel,
  HomeworkPlanStatus,
  ImportApplyResult,
  ImportPreview,
  ImportTarget,
  InterfacePreferences,
  IsoDateTime,
  IssueHomeworkRequest,
  IssueHomeworkResponse,
  IssueResult,
  JoinDecision,
  JoinLessonResult,
  JournalExportFormat,
  JournalFeed,
  JournalQuery,
  LatestHomeworkCheckResponse,
  LegalDocumentsResponse,
  LegalStatus,
  LessonBankTopic,
  LessonBoardItem,
  LessonBoardModel,
  LessonCallFailureReport,
  LessonCallModeration,
  LessonCallPage,
  LessonCallPass,
  LessonItemResult,
  LessonListQuery,
  LessonListResponse,
  LessonLiveSnapshot,
  LessonNewFormModel,
  LessonPlanStatus,
  LessonStateResponse,
  LessonTargetChooser,
  LessonTargetQuery,
  Locale,
  LoginRequest,
  LoginResponse,
  MarkNotificationsReadRequest,
  MarkNotificationsReadResponse,
  MeResponse,
  MetaResponse,
  NotificationsResponse,
  NumberDetail,
  NumberSuggestResponse,
  NumbersChangePreview,
  PanelAction,
  PanelActionResult,
  ParentCallHistoryResponse,
  ParentCallsOverviewResponse,
  ParentCallsQuery,
  ParticipantPlanRequest,
  PhotoUpload,
  PlatformScheduleQuery,
  PlatformScheduleResponse,
  PlatformStatisticsQuery,
  PlatformStatisticsResponse,
  ProgressHistoryPage,
  RealtimeConnectionState,
  RealtimeEvent,
  RecordCallRequest,
  RecordCallResponse,
  RegenerateResponse,
  ReportPeriod,
  RetentionConfirmation,
  SaveNoteResponse,
  SaveSettingsResult,
  SchoolOffReason,
  ScheduleLessonResponse,
  ScheduleResponse,
  ServerMonitorView,
  SetAttendanceResponse,
  SetDeadlinesRequest,
  SetDeadlinesResponse,
  SetHomeworkPlanDeadlineResponse,
  SetItemResultResponse,
  SetLeadersResponse,
  SetNumberStatusResponse,
  SiteSettings,
  StartHomeworkCheckResult,
  StatisticsStudentsPage,
  StatisticsStudentsQuery,
  StatsPeriodQuery,
  StoredFileRef,
  StreakResponse,
  StudentAiConsent,
  StudentCardResponse,
  StudentConsentsPage,
  StudentConsentView,
  StudentCreateInput,
  StudentHomeworkDraft,
  StudentListQuery,
  StudentNumberDetailResponse,
  StudentOverviewResponse,
  StudentPortraitStatus,
  StudentProgressTopicsResponse,
  SubmitBoardRegionResult,
  SubmitLessonItemResult,
  TeacherHomeQuery,
  TeacherHomeSummary,
  TeacherStudentHomeworks,
  TeacherStudentLesson,
  TeacherStudentsPage,
  TheoryLibraryResponse,
  ThemeMode,
  TopicDetail,
  TopicImpact,
  TopicListItem,
  UpdateProfileRequest,
  UpdateProfileResponse,
  UpdateTopicRequest,
  UploadCallOptions,
  UploadHomeworkPhotosResult,
  WhiteboardItem,
  WhiteboardLiveChunk,
  WhiteboardCall,
  WhiteboardOp,
  WhiteboardPresenceUpdate,
} from "./types";

// ───────────────────────────── helper types ─────────────────────────────

/** Typed result = wire body without the `ok` flag. */
export type Res<T> = Omit<T, "ok">;

/** Options of a read that may be cancelled. An aborted call rejects with `ApiError { status: 0, code: "network" }`. */
export type Abortable = { signal?: AbortSignal };

/** Options of `shell.subscribeRealtime`. */
export type RealtimeSubscribeOptions = {
  /** Connection state changes, including a refused handshake (never thrown, never shown to the user). */
  onState?: (state: RealtimeConnectionState) => void;
};

/** Options of `content.uploadFile`. `previousFileId` = the file this upload replaces (deleted when unreferenced). */
export type UploadFileOptions = UploadCallOptions & { previousFileId?: string };

// ───────────────────────────── 1. shell — 00 §2.1 – §2.4 + 100 §7.1 (13 methods) ─────────────────────────────

/** Session, profile, notifications, streak, number search, realtime (owner spec 01), legal documents (100 §8). */
export interface ShellApi {
  /** `GET /meta` · no auth · Errors: — */
  getMeta(): Promise<MetaResponse>;

  /**
   * `POST /auth/login` · no auth · creates a server session and returns its opaque token. A `429 rateLimited`
   * answer writes the journal row `auth.login_blocked`, at most one per 10 minutes per login; a login that does not
   * exist on the platform is journaled masked. Only failures count against the address (60 / 10 min) and the two day
   * limits. `passwordWeak: true` = the password is made from the name or the login: the app asks to change it.
   * Errors: `400 empty` · `401 invalidCredentials` (does NOT sign out) · `429 rateLimited` (`params.minutes` 1..60,
   * `retryAfterSeconds`) · `503 database`.
   */
  login(input: LoginRequest): Promise<LoginResponse>;

  /** `POST /auth/logout` → 204 · S T D · deletes this one session · Errors: — */
  logout(): Promise<void>;

  /**
   * `GET /me` (alias `GET /auth/me`) · S T D · session restore; re-fetched after any 403. Any authenticated call extends
   * the session to now + 30 days, at most once a day; ≤ 20 sessions a user · Errors: —
   */
  getMe(): Promise<MeResponse>;

  /**
   * `PATCH /me` · S T D · Errors: `400 infoInvalid` · `409 infoNameTaken` (a student takes the name of a teacher or a
   * developer) · `429 rateLimited`.
   */
  updateProfile(input: UpdateProfileRequest): Promise<UpdateProfileResponse>;

  /**
   * `POST /me/password` · S T D · deletes every other session and returns a ROTATED token that replaces the stored one.
   * Errors: `400 passwordInvalid` (`details.problem: PasswordProblem`; "common" also for a password made from the name or
   * the login) · `400 passwordMismatch` ·
   * `403 passwordCurrent` · `429 rateLimited`.
   */
  changePassword(input: ChangePasswordRequest): Promise<ChangePasswordResponse>;

  /**
   * `GET /notifications?limit=20` · S T D · the newest 20, every older unread row (≤ 100 more) and the
   * count of all unread; `target` is computed by the server.
   * A DEVELOPER read lazily creates the parent-call reminder ("parent_call_due" — one summary of every student to call)
   * and alerts. Types may be "lesson-scheduled" / "lesson-join-decided" / "whiteboard-pdf"; "lesson-cancelled" may carry
   * `variant: "assigned"`; homework items link to the homework card; texts (lesson titles included) are rendered in the
   * session locale and the device zone (94 R1). Errors: —
   */
  listNotifications(): Promise<NotificationsResponse>;

  /** `POST /notifications/read` · S T D · `notificationId` omitted = all · Errors: — */
  markNotificationsRead(input: MarkNotificationsReadRequest): Promise<Res<MarkNotificationsReadResponse>>;

  /** `GET /student/streak` · S · + `mistakesThisWeek` · Errors: — */
  getStreak(): Promise<StreakResponse>;

  /**
   * `GET /number-suggest?q=<digits>` · S T D · the numbers that begin with what was typed, in the order of the bank; `more` —
   * there are more than six; `near` — only when `items` is empty. An empty, too long (> 20) or non-numeric `q` answers with
   * empty lists, not with an error. A row opens `numberFindTarget`: STUDENT → `student.number { number }`; TEACHER / DEVELOPER →
   * `content.number { topicId, number }`. Errors: `429 rateLimited` (240 / 60 s).
   */
  suggestNumbers(query: string): Promise<NumberSuggestResponse>;

  /**
   * `GET /realtime` (Server-Sent Events) · S T D · returns the unsubscribe function; synchronous, never throws.
   * One underlying stream per signed-in user regardless of the number of listeners (opened on the first
   * subscription, closed after the last unsubscribe, in the background and on logout). The `connected` frame is
   * swallowed. Handshake refusals (`429 tooManyConnections`, `429 rateLimited`, `503 serviceUnavailable`) are
   * reported through `onState` and retried after max(`retryAfterSeconds`, `reconnectDelay(n)`) — base min(60 s,
   * 4 s · 2^min(n, 4)) × 0.6 … 1.4; `401 sessionExpired` follows the sign-out rule. Delivery filter: `notifications-changed`
   * reaches only its `userId`, whatever the role (his bell is read again, the page is not); DEVELOPER — every other event; TEACHER — `students-changed`,
   * `topic-content-changed` and `schedule-changed` always, `lesson-activity` when the caller leads or co-leads the
   * lesson, `student-*` only for his focus set (favorites ∪ students of his lessons from 240 min ago to 7 days
   * ahead); STUDENT — never `students-changed`, always `topic-content-changed` and `schedule-changed`, the other
   * three only when `studentId` is the caller.
   */
  subscribeRealtime(listener: (event: RealtimeEvent) => void, options?: RealtimeSubscribeOptions): () => void;

  /**
   * `GET /legal` · no auth · the four legal documents as they are today (the policy depends on the settings of the panel) and the
   * operator. Errors: —
   */
  getLegalDocuments(): Promise<LegalDocumentsResponse>;

  /**
   * `POST /legal/terms` · T D · the rules of the platform are accepted, once; a repeat is a success. No version is sent: the text the
   * button stands under is the server's own (100 R37). A STUDENT accepts nothing → `403 unauthorized`.
   * Errors: `500 saveFailed` (`legal.gate.failed`).
   */
  acceptTerms(): Promise<LegalStatus>;
}

// ───────────────────────────── 2. studentStudy — 00 §2.5 + 91-sync-student + 94 R22 (10 methods) ─────────────────────────────

/**
 * Deadlines, theory, number detail, note, schedule, open-lesson signups and «Мой прогресс» (owner spec 02).
 * Role S on every method. The four signup methods write journal rows.
 */
export interface StudentStudyApi {
  /** `GET /student/homework-deadlines` · S · light list for home and calendar; items + `mistakesCount` · Errors: — */
  getHomeworkDeadlines(): Promise<HomeworkDeadlinesResponse>;

  /** `GET /student/theory` · S · only topics with a theory file · Errors: — */
  getTheoryLibrary(): Promise<TheoryLibraryResponse>;

  /**
   * `GET /student/numbers/{number}` · S · `number` = digits, recorded or normalised form; never contains answers;
   * + `topic.tasksFile`. Errors: `400 invalidNumber` · `404 numberNotFound`.
   */
  getNumberDetail(number: string): Promise<StudentNumberDetailResponse>;

  /**
   * `PUT /student/numbers/{homeworkNumberId}/note` · S · the server trims and cuts to 240; "" clears.
   * The student never changes the status. Errors: `403 statusReadOnly` · `404 numberNotFound`.
   */
  saveNumberNote(homeworkNumberId: string, note: string, signal?: AbortSignal): Promise<Res<SaveNoteResponse>>;

  /**
   * `GET /student/schedule` · S · own lessons + open lessons (signup state per row); rows + `otherTeacherNames`,
   * `studentNames` ([]), `topicTitles` (enrolled lessons, 94 R2), `boardPdfUntil` (own FINISHED lessons). Also the home screen's next-up lessons and
   * open-lesson count (one cached query, 94 R22). Errors: —
   */
  getSchedule(opts?: Abortable): Promise<ScheduleResponse>;

  /** `POST /student/lesson-signups` · S · before the scheduled start · Errors: `404 lessonNotFound` · `409 lessonFull` · `409 signupClosed`. */
  signUpForLesson(lessonId: string): Promise<void>;

  /**
   * `DELETE /student/lesson-signups?lessonId=` · S · before the scheduled start · Errors: `404 lessonNotFound` ·
   * `409 cancelClosed` · `409 cancelHasWork` (a result or a hand-in is in it; nothing is deleted).
   */
  cancelLessonSignup(lessonId: string): Promise<void>;

  /**
   * `POST /student/lesson-join-requests` · S · after the start of an open lesson, while it runs; one request per lesson.
   * Errors: `404 lessonNotFound` · `409 lessonFull` · `409 joinDeclined` · `409 joinClosed`.
   */
  requestToJoinLesson(lessonId: string): Promise<void>;

  /** `DELETE /student/lesson-join-requests?lessonId=` · S · a PENDING request only · Errors: `409 withdrawNotFound`. */
  withdrawJoinRequest(lessonId: string): Promise<void>;

  /**
   * `GET /student/progress-topics` · S · «Мой прогресс»: the bank topics (bank order) in which the student has at
   * least one marked number. Each topic has every one of its numbers and the counts; [] when the student has no marks.
   * Site: `getStudentProgressTopics` (read by the page). Errors: —
   */
  getProgressTopics(opts?: Abortable): Promise<StudentProgressTopicsResponse>;
}

// ───────────────────────────── 3. studentWork — 00 §2.6 – §2.7 + 91-sync-student (11 methods) ─────────────────────────────

/** Homeworks, photos, AI check, live lesson (owner spec 03; 90-addendum-5 Part A). Role S on every method. */
export interface StudentHomeworkLessonApi {
  /**
   * `GET /student/homeworks` · S · a missing table → `available: false`, not an error; items + `mistakesCount`,
   * numbers + `topicTasksFile`, `topicTheoryFile`; the student screens re-sort the active ones with
   * `sortHomeworksForStudent`; ✎ + `aiMode`, items + `handedIn`, `photosReviewed` (100 §7.3) · Errors: —
   */
  listHomeworks(opts?: Abortable): Promise<GetHomeworksResponse>;

  /**
   * `GET /student/homeworks/{assignmentId}` · S · same additions as `listHomeworks`, + `aiOff` · Errors: `404 homeworkNotFound`
   * (the screen replaces itself with `student.homeworks { gone: true }`).
   */
  getHomework(assignmentId: string, opts?: Abortable): Promise<GetHomeworkResponse>;

  /**
   * `POST /student/homeworks/{assignmentId}/photos` · S · multipart `files` × 1…N; a bad file does not refuse the others —
   * it is named in `rejected`; every file refused → the 400 of the first refusal. Accepts JPEG / PNG and
   * server-convertible images (HEIC, WEBP, GIF, AVIF, TIFF → JPEG ≤ 2560 px); stored as PNG / JPEG.
   * Errors: upload classes (`uploadInvalid`, `uploadNotMultipart`, `uploadLengthRequired`, `413 uploadTooLarge`,
   * `uploadUnsupportedType` (`params.name`), `uploadBadName`, `uploadRejected` (conversion failed or a frame over
   * 60 Mpx, `params.name`)) · `404 homeworkNotFound` ·
   * `400 photoLimit` (`params.max` = `homeworkPhotoLimit`: the setting while an AI checks, else 30) · `409 concurrentChange` · `503 serverBusy` (`retryAfterSeconds: 60`) ·
   * `429 uploadsInProgress` (`retryAfterSeconds: 15`).
   */
  uploadHomeworkPhotos(assignmentId: string, files: PhotoUpload[], opts?: UploadCallOptions): Promise<UploadHomeworkPhotosResult>;

  /** `DELETE /student/homeworks/{assignmentId}/photos/{photoId}` · S · `photoId` = `AttachedPhoto.id` · Errors: `404 photoNotFound`. */
  deleteHomeworkPhoto(assignmentId: string, photoId: string): Promise<DeleteHomeworkPhotoResult>;

  /**
   * `POST /student/homeworks/{assignmentId}/checks` · S · starts an AI check of the attached photos (status "PENDING"), at most
   * `maxPhotosPerAssignment` of them, the oldest first; the rest stay attached. The consent is read again when the check begins: gone — it
   * ends `FAILED` / `noConsent` and the photos stay (100 §4.2).
   * Errors, in this order: `503 queueFull` (`retryAfterSeconds: 120`) · `429 rateLimited` (hourly) · `503 checkDisabled` · `409 noConsent`
   * (the photos are with the teacher: said once, not repeatable) · `404 homeworkNotFound` ·
   * `400 attachPhotosFirst` · `400 noNumbers` · `409 alreadyRunning` · `409 photosChanged` ·
   * `409 editInProgress` (a fresh AI edit of the homework is pending) ·
   * `429 rateLimited` (the school-wide daily budget) · `429 dailyLimit` (the student's
   * personal daily share; WITHOUT `retryAfterSeconds`: the control is not locked).
   */
  startHomeworkCheck(assignmentId: string): Promise<StartHomeworkCheckResult>;

  /** `GET /student/homeworks/{assignmentId}/checks/latest` · S · poll; `check: null` = never checked · Errors: `404 homeworkNotFound`. */
  getLatestHomeworkCheck(assignmentId: string, opts?: Abortable): Promise<LatestHomeworkCheckResponse>;

  /**
   * `GET /student/lesson[?lesson={id}]` · S · no lesson → both `active` and `upcoming` are null; runs lazy finalisation first.
   * [MOBILE] `lessonId` — the lesson he has chosen of two that are on at once: it is `active` when he takes part in it and it is open for work, else
   * the server picks as ever — an unknown, foreign or closed one is no error (102 · 4.14).
   * ✎ + `active.teacherNames`, `upcoming.teacherNames` / `topicTitles`, `pendingJoinRequest.startsAt`,
   * `openBoardLessonId` (computed on every read, 94 R10); `active.call` = the video call of the lesson; items + `passed`,
   * submissions + `checkSkipped`. Titles are display titles (94 R1). Errors: —
   */
  getLiveLesson(opts?: Abortable & { lessonId?: string }): Promise<GetLessonResponse>;

  /**
   * `POST /student/lessons/{lessonId}/join` · S · once per entry; a failure never blocks the screen (marks attendance
   * PRESENT). Repeated by the screen until it arrives: 3, 10, 30, then every 60 s, while the tab is in front (96 R38).
   * Errors: `404 lessonNotFound` · `409 lessonNotActive`.
   */
  joinLesson(lessonId: string): Promise<JoinLessonResult>;

  /**
   * `POST /student/lessons/{lessonId}/items/{itemId}/submissions` · S · multipart `files` × 1…3, all or nothing (the first
   * refusal names the file). Status "PENDING"; no daily AI left, the check switched off or no consent to the AI is not an error: "DONE" +
   * `checkSkipped`, the teacher will look at it (100 §7.2).
   * Errors: `503 queueFull` (only when the AI is to check it) · upload classes · `400 photoLimit` (`params.max = 3`) ·
   * `404 itemNotFound` · `409 lessonNotActive` · `409 alreadyAccepted` (`params.number`) · `409 extraPartLocked` ·
   * `409 alreadyRunning` · `409 concurrentChange` · `429 rateLimited` (the hourly limit only) · `503 serverBusy`
   * (`retryAfterSeconds: 60`).
   */
  submitLessonItem(lessonId: string, itemId: string, files: PhotoUpload[], opts?: UploadCallOptions): Promise<SubmitLessonItemResult>;

  /**
   * `GET /student/lessons/{lessonId}/state` · S · poll; valid in any status, FINISHED ends the live screen; items +
   * `passed`, submissions + `checkSkipped` · Errors: `404 lessonNotFound`.
   */
  getLiveLessonState(lessonId: string, opts?: Abortable): Promise<LessonStateResponse>;

  /**
   * `GET /student/homeworks/{assignmentId}/pdf?format=pdf|html` · S · own homework, tasks only (never answers) ·
   * downloads into the app cache; the file is named by `homeworkPdfFileName` («ДЗ 2 · Тема — до 12 декабря.pdf»).
   * Errors: `404 homeworkNotFound` · `503 pdfRendererUnavailable` (then `format: "html"`) · `503 pdfBusy`
   * (`retryAfterSeconds: 60`; the HTML version is NOT offered for it).
   */
  downloadHomeworkPdf(assignmentId: string, opts?: { format?: "pdf" | "html" }): Promise<DownloadedFile>;
}

// ───────────────────────────── 4. teacherStudents — 00 §2.8 + 91-sync-teacher-students + 98 R12 (24 methods) ─────────────────────────────

/**
 * Teacher home, students (shared by the platform), the student card (opened by T and D, 94 R4), homework review /
 * assign / AI edit, progress history, report (owner spec 04).
 */
export interface TeacherStudentsApi {
  /**
   * `GET /teacher/home?students=all` · T · focus set = favorites ∪ students of his lessons for the next 7 days; pulse rows +
   * `nextLessonAt` (his own lesson only, 99 O3), `homeworkDueAt`; `students: "all"` — up to 40 rows instead of 8; attention
   * also carries submissions that need the teacher (14 days, every student of his lessons). Lessons come from
   * `planner.listLessons` · Errors: —
   */
  getTeacherHome(query?: TeacherHomeQuery): Promise<TeacherHomeSummary>;

  /**
   * `GET /teacher/students?scope=&q=&activity=&hw=&sort=&show=` · T · scope favorites (default when he has any) or
   * all; a query searches all (transliterated); portions `show` 30..300; rows + `nextLessonAt`, `redCount`;
   * `homeworkDueAt` and the `hw` filter = an OPEN homework with a deadline ahead; ✎ + `consents` (100 §6.3) · Errors: —
   */
  listStudents(query?: StudentListQuery): Promise<TeacherStudentsPage>;

  /** `PUT|DELETE /teacher/favorite-students/{studentId}` · T · D (his own favorites) · idempotent · Errors: `404 studentNotFound`. */
  setStudentFavorite(studentId: string, favorite: boolean): Promise<{ favorite: boolean }>;

  /**
   * `POST /teacher/students` → 201 · T · the created student becomes his favorite; `loginAuto` = the suggested
   * login may be replaced by a free numbered one; a repeat of the same input within 2 min returns the first student.
   * ✎ + `parentLink`: his parent's personal link, for the second message of the window — in memory only (100 R24).
   * Errors: `400 invalidData` (also a password made from the name) · `409 exists` · `429 rateLimited` (60 / 10 min).
   */
  createStudent(input: StudentCreateInput): Promise<{ student: CreatedStudent }>;

  /**
   * `DELETE /teacher/students/{studentId}` · D only (T → `403 developerRightsRequired`) · deletes his upcoming one-to-one
   * lessons; marks of the held ones move to `Lesson.goneAttendance` · Errors: `404 studentNotFound`.
   */
  deleteStudent(studentId: string): Promise<void>;

  /**
   * `POST /teacher/students/{studentId}/password` · T any · D any · body `{ password }` · Errors: `400 invalidData` (also a
   * password made from the student's name or login) · `404 studentNotFound` · `429 rateLimited`.
   */
  resetStudentPassword(studentId: string, password: string): Promise<void>;

  /** `GET /teacher/students/{studentId}` · T · D · header of the student card + `deletion` (D; null for T) · Errors: `404 studentNotFound`. */
  getStudentCard(studentId: string): Promise<StudentCardResponse>;

  /**
   * `GET /teacher/students/{studentId}/overview` · T · D · facts of the «Об ученике» tab + AI profile + portrait
   * state; + `hasWorkFacts`; lesson dates by `lessonHistoryDate`; every homework, the average over fully marked
   * lessons · Errors: `404 studentNotFound`.
   */
  getStudentOverview(studentId: string): Promise<StudentOverviewResponse>;

  /** `GET /teacher/students/{studentId}/portrait` · T · D · poll while `pending` · Errors: `404 studentNotFound`. */
  getStudentPortrait(studentId: string): Promise<StudentPortraitStatus>;

  /**
   * `POST /teacher/students/{studentId}/portrait` · T · D · starts a portrait when missing / stale (`force` = now).
   * Without his consent to the AI nothing is written: `{ pending: false }`, with `force` → `409 noConsent` (100 §7.2).
   * Errors: `404 studentNotFound` · `503 plannerUnavailable` (first) · `409 noConsent` · `429 budgetExhausted` · `503 queueFull` · `429 rateLimited`.
   */
  requestStudentPortrait(studentId: string, force?: boolean): Promise<{ pending: boolean }>;

  /** `PATCH /teacher/students/{studentId}/ai-profile` · T · D · full overwrite (speed integer 1..10 or null; aiNote ≤ 300) · Errors: `404 studentNotFound`. */
  setStudentAiProfile(studentId: string, input: AiProfileRequest): Promise<AiProfileResponse>;

  /**
   * `GET /teacher/students/{studentId}/homeworks` · T · D (D: `canCancel` always true) · review tab (photo gallery,
   * AI edit state); + `issuedByName`, `issuedByViewer`; ✎ + `aiConsent`, assignments + `handedIn` · Errors: `404 studentNotFound`.
   */
  getStudentHomeworks(studentId: string): Promise<TeacherStudentHomeworks>;

  /** `GET /teacher/students/{studentId}/assign-board` · T · D · numbers carry `inHomeworkUntil` (94 R13) · Errors: `404 studentNotFound`. */
  getAssignBoard(studentId: string): Promise<AssignBoardResponse>;

  /**
   * `POST /teacher/homeworks` → 201 · T · D · numbers may come from several topics (`topicId` optional, the main
   * topic is picked from the numbers); records `issuedById`; the same student + deadline + set within 60 s answers with
   * the homework already issued.
   * Errors: `400 invalidData` (no / unparsable deadline, or outside 2000–2100) · `400 deadlinePassed` (deadline ≤ now) ·
   * `400 tooManyHomeworkNumbers` (`params.max = 100`) ·
   * `404 studentOrNumberNotFound` · `409 solvedConflict` (`params.numbers`, `details.conflictNumbers: string[]`) ·
   * `503 migrationMissing`.
   */
  issueHomework(input: IssueHomeworkRequest): Promise<IssueHomeworkResponse>;

  /**
   * `DELETE /teacher/homeworks/{assignmentId}` · the issuing TEACHER or D · a homework issued from a draft makes the
   * student's part of it a draft again; the notices about its solution go (98 R20, R22). Errors: `404 homeworkNotFound` ·
   * `403 cancelNotIssuer` · `503 migrationMissing`.
   */
  cancelHomework(assignmentId: string): Promise<void>;

  /**
   * `GET /teacher/students/{studentId}/homework-drafts` · T own drafts · D every draft · homework prepared for this student
   * and not issued to him, newest first, at most 5 (98 R12). Errors: `404 studentNotFound`.
   */
  getStudentHomeworkDrafts(studentId: string): Promise<StudentHomeworkDraft[]>;

  /**
   * `POST /teacher/homeworks/{assignmentId}/ai-edit` · the issuing TEACHER or D · applied without confirmation when
   * ready; poll `getHomeworkAiEdit`. Without his consent it runs on the wish alone (100 §6.5). Errors: `404 homeworkNotFound` · `403 editNotIssuer` · `409 editWhileChecking` ·
   * `400 editInstructionRequired` · `429 budgetExhausted` · `503 plannerUnavailable` · `503 queueFull` · `429 rateLimited`.
   */
  requestHomeworkAiEdit(assignmentId: string, instruction: string): Promise<{ edit: HomeworkAiEditView; alreadyRunning: boolean }>;

  /** `GET /teacher/homeworks/{assignmentId}/ai-edit` · T · D · state of the last AI edit · Errors: `404 homeworkNotFound`. */
  getHomeworkAiEdit(assignmentId: string): Promise<{ edit: HomeworkAiEditView | null }>;

  /**
   * `GET /teacher/homeworks/{assignmentId}/pdf[?answers=1]` · T · D · tasks or answers, the lesson-handout layout ·
   * downloads into the app cache. Errors: `404 homeworkNotFound` · `503 pdfRendererUnavailable` · `503 pdfBusy`
   * (`retryAfterSeconds: 60`).
   */
  downloadHomeworkPdf(assignmentId: string, part: "tasks" | "answers"): Promise<DownloadedFile>;

  /**
   * `PUT /teacher/students/{studentId}/numbers/{homeworkNumberId}/status` · T · D · body `{ status, assignmentId?,
   * photosSeenAt? }`, `null` clears. `seen` — the homework on whose card the mark was made and the newest photo shown there: the
   * mark closes only those photos (99 O10). A homework that is not this student's or has no such number is ignored, never
   * refused. Errors: `404 studentOrNumberNotFound`.
   */
  setNumberStatus(
    studentId: string,
    homeworkNumberId: string,
    status: HomeworkNumberStatus | null,
    seen?: HomeworkMarkSeen,
  ): Promise<Res<SetNumberStatusResponse>>;

  /**
   * `PUT /teacher/students/{studentId}/deadlines` · T · no screen calls it in v1.
   * Errors: `404 studentOrNumberNotFound` · `503 migrationMissing`.
   */
  setNumberDeadlines(studentId: string, input: SetDeadlinesRequest): Promise<SetDeadlinesResponse>;

  /**
   * `GET /progress-history?studentId=&homeworkNumberId=&cursor=` · T any student · D any · page size 20;
   * + `notRecordedBefore`; `reference.kind === "homework"` is never sent to a DEVELOPER.
   * Errors: `400 paramsRequired` · `403 unauthorized` · `404 historyNotFound`.
   */
  getProgressHistory(studentId: string, homeworkNumberId: string, cursor?: string): Promise<ProgressHistoryPage>;

  /**
   * `GET /teacher/students/{studentId}/lessons` · T (lessons he leads or co-leads) · D (every LESSON lesson of the
   * student) · `createdAt` desc · Errors: `404 studentNotFound`.
   */
  listStudentLessons(studentId: string): Promise<{ lessons: TeacherStudentLesson[] }>;

  /**
   * `GET /teacher/students/{studentId}/report.pdf?period=7d|30d|year` · T · D · downloads into the app cache.
   * Errors: `404 studentNotFound` · `503 reportsBusy` (`retryAfterSeconds: 30`) · `500 exportFailed` · `429 rateLimited`
   * (40 / 5 min).
   */
  downloadStudentReport(studentId: string, period: ReportPeriod): Promise<DownloadedFile>;
}

// ───────────────────────────── 5. accounts — 00 §2.9 + 91-sync-developer C1–C3 (4 methods) ─────────────────────────────

/** Developer accounts (owner spec 04 S9). Role D on every method (else `403 developerRightsRequired`). */
export interface DeveloperAccountsApi {
  /**
   * `GET /developer/accounts?role=&scope=&q=&activity=&hw=&lessons=&sort=&show=` · D · one tab per role, search
   * inside the tab, portions `show` 30..300. Students: `scope` (default favorites while the developer has any;
   * ignored with `q`), `counts.favorites`, rows + `favorite`, `nextLessonAt`, `redCount`; `homeworkDueAt` = an
   * open homework; ✎ + `consents` (students), teachers + `callsEnabled` · Errors: —
   */
  listAccounts(query?: AccountListQuery): Promise<AccountListPage>;

  /**
   * `POST /developer/accounts` → 201 · D · a created STUDENT becomes the developer's favorite and brings `parentLink` · Errors: `400 invalidData`
   * (also a password made from the name) · `409 exists` · `429 rateLimited`.
   */
  createAccount(input: AccountCreateInput): Promise<{ account: CreatedAccount }>;

  /**
   * `POST /developer/teachers/{teacherId}/password` · D · body `{ password }` · Errors: `400 invalidData` (also a password
   * made from the teacher's name or login) · `404 teacherNotFound` · `429 rateLimited`.
   */
  resetTeacherPassword(teacherId: string, password: string): Promise<void>;

  /**
   * `DELETE /developer/teachers/{teacherId}` · D · his lessons and drafts stay with `teacherId = null` (open lessons
   * can be taken by another teacher); nobody inherits students. Errors: `404 teacherNotFound`.
   */
  deleteTeacher(teacherId: string): Promise<{ releasedLessons: number }>;
}

// ───────────────────────────── 6. planner — 00 §2.10 + 91 / 95 / 97-sync-staff (31 methods) ─────────────────────────────

/**
 * Lessons, live board, homework drafts, open lessons, the schedule (owner spec 05). Roles on every method unless
 * stated: T own (a lesson he leads or co-leads, his drafts) · D any. Planner screens are registered for T and D.
 */
export interface TeacherPlannerApi {
  /**
   * `GET /teacher/lessons?upcoming=&past=` · T own · D any · runs lazy finalisation first; rows + `pendingCount`,
   * `manage`, `boardPdfUntil`. Untimed (not finished) and today's lessons in full, the nearest `upcoming` (default 30), past ones only
   * when `past` is given (owner 23.12.2026); both 30…300, clamped. NOT the site's rule in one case: a lesson that began
   * before the viewer's midnight and is not over comes with today's, never among the past ones — the teacher's home reads
   * its running lesson from this answer (95-sync-lessons §3.5 rule 1). Errors: —
   */
  listLessons(query?: LessonListQuery): Promise<LessonListResponse>;

  /**
   * `GET /teacher/lessons/new-options?scope=&q=&show=` · T · D · the student chooser (favorites by default, search
   * over all; D always all); `login` for namesakes only · Errors: —
   */
  getLessonTargets(query?: LessonTargetQuery): Promise<LessonTargetChooser>;

  /**
   * `GET /teacher/lessons/new-form?studentId=` · T · D · individual lesson only; carries the statements of the first
   * compose topic only; numbers carry `lessonMark` + `inHomeworkUntil`; `login` for a namesake only. Errors:
   * `404 studentNotFound`.
   */
  getLessonNewForm(target: { studentId: string }): Promise<LessonNewFormModel>;

  /** `GET /teacher/number-bank` · T · D · shared bank, cache on the device · Errors: — */
  getNumberBank(): Promise<{ topics: LessonBankTopic[] }>;

  /**
   * `POST /teacher/lessons` → 201 for EVERY `plan` outcome (including "unavailable") · T · D. `startsAt` is required
   * (owner 09.12.2026), a past start is refused (owner 18.12.2026). Empty title → auto-title snapshot «Математика,
   * суббота 18:00» (`autoTitle: true`); `numberIds` deduplicated, nothing is cut.
   * Notifies each student (`lesson-scheduled`); journal `lesson.create`.
   * Errors: `400 selectAtLeastOneStudent` · `400 tooManyStudents` (`params.max = 30`) · `400 startsAtRequired` ·
   * `400 invalidStartsAt` (also outside 2000–2100) · `400 startsAtInPast` · `400 tooManyNumbers` (`params.max = 40`) ·
   * `500 createFailed` · `429 rateLimited`.
   */
  createLesson(input: CreateLessonInput): Promise<CreateLessonResponse>;

  /**
   * `GET /teacher/lessons/{lessonId}` · T own · D any · join requests of an open lesson; + `leaders`, `manage`
   * (every role); `leaderControl` for D only (leaders + `isTeacher`); participants + `editedAfterPlan`, `inHomeworkUntil`;
   * items + `inHomeworkUntil`, `createdAt`, `markedAt`, `studentStatus` = the colour before the lesson; submissions +
   * `checkSkipped`; + `signature`, `boardPdfUntil`, `call`. Errors: `404 lessonNotFound` (also when the id is a draft).
   */
  getLessonBoard(lessonId: string): Promise<LessonBoardModel>;

  /** `GET /teacher/lessons/{lessonId}/status` · T own · D any · poll · Errors: `404 lessonNotFound`. */
  getLessonStatus(lessonId: string): Promise<LessonPlanStatus>;

  /**
   * `GET /teacher/lessons/{lessonId}/live` · T own · D any · fallback poll (15 s); the signature is comparable with the
   * board's, `serverNow` corrects its clock · Errors: `404 lessonNotFound`.
   */
  getLessonLive(lessonId: string): Promise<LessonLiveSnapshot>;

  /**
   * `PATCH /teacher/lessons/{lessonId}` · T own · D any · body `{ startsAt }` · only before the start by schedule; an
   * untimed lesson until it is finished. An auto-title is recomputed; notifies the students (`lesson-scheduled`,
   * `scheduled` / `moved`); the whiteboard learns about it (`moved`), the call is checked against the new time.
   * Errors: `400 invalidStartsAt` · `400 startsAtInPast` · `404 lessonNotFound` · `409 alreadyFinished` ·
   * `409 alreadyStarted` · `500 scheduleFailed`.
   */
  scheduleLesson(lessonId: string, startsAt: IsoDateTime): Promise<Res<ScheduleLessonResponse>>;

  /**
   * `POST /teacher/lessons/{lessonId}/finish` · T own · D any · emits `lesson-activity` to each student as well; submissions
   * nobody checked stay open; ends the video call. Errors: `404 lessonNotFound` · `409 lessonNotActive` (also in the
   * 5 minutes before the start) · `500 finishFailed`.
   */
  finishLesson(lessonId: string): Promise<Res<FinishLessonResponse>>;

  /**
   * `DELETE /teacher/lessons/{lessonId}` · T primary leader · D any. A co-leader → `403 deleteOnlyPrimary` (he may
   * `releaseLessonLead`). A lesson deleted before its start notifies its students (`lesson-cancelled`; `variant:
   * "assigned"` for a lesson that was set for them); the whiteboard («cancelled») and the call are closed. Then open
   * `planner.lessons`.
   * Errors: `403 deleteOnlyPrimary` · `404 lessonNotFound`.
   */
  deleteLesson(lessonId: string): Promise<void>;

  /**
   * `PATCH /teacher/lessons/{lessonId}/participants/{participantId}/items` · T own · D any · lessons AND drafts
   * (alias `PATCH /teacher/homework-plans/{planId}/participants/{participantId}/items`, same handler).
   * Body `SaveSetRequest` (`main` → `homeworkNumberIds`, `extra` → `extraHomeworkNumberIds`, `known` →
   * `knownHomeworkNumberIds`). `known` = every number the sender saw in the set: numbers another leader has added since
   * are kept (without `known` the lists replace the set). A part over 40 that GREW is refused; an older, larger set can
   * be shortened.
   * Resolves to the whole set after the change (items carry `inHomeworkUntil`); a draft reads only the fields a
   * draft has. A manual change of a set is recorded (`editedAfterPlan`), a draft's too; the topic and the auto-title of a draft
   * follow its set.
   * Errors: `400 numbersRequired` · `400 tooManyMain` · `400 tooManyExtra` (`params.max = 40`) ·
   * `404 participantNotFound` · `409 homeworkAlreadyIssued` · `409 blockedNumbers` (`details.numbers: string[]`; a
   * submission, or a result other than «не успел»).
   */
  saveLessonItems(lessonOrPlanId: string, participantId: string, main: string[], extra?: string[], known?: string[]): Promise<LessonBoardItem[]>;

  /**
   * `POST /teacher/lessons/{lessonId}/participants/{participantId}/regenerate` · T own · D any · lessons AND drafts
   * (alias under `/teacher/homework-plans/{planId}/…`). `planRequestedAt` anchors the 15-minute stale timer.
   * `params` absent = repeat with the stored params; `{ teacherNote }` = pick / replace (stored in the
   * participant's `planParams`), `+ addCount` = append (lessons; ignored for a draft), `edit: true` = edit by request.
   * Errors: `404 participantNotFound` · `409 homeworkAlreadyIssued` · `400 editInstructionRequired` ·
   * `400 editNeedsItems` · `409 setFull` · `429 budgetExhausted` (NO
   * `retryAfterSeconds`; optional `details.resetAt`) · `503 plannerUnavailable` · `503 queueFull` · `429 rateLimited`.
   */
  regenerateParticipant(lessonOrPlanId: string, participantId: string, params?: ParticipantPlanRequest): Promise<Res<RegenerateResponse>>;

  /**
   * `PATCH /teacher/lessons/{lessonId}/participants/{participantId}/items/{itemId}/result` · T own · D any ·
   * `null` clears (any time); a result before the start by schedule → `409 lessonNotStarted`. The result mirrors
   * onto the number status; clearing returns the colour from before the lesson. `savedAt` = the server's clock.
   * Errors: `400 invalidResult` · `404 itemNotFound` · `409 lessonNotStarted`.
   */
  setItemResult(lessonId: string, participantId: string, itemId: string, result: LessonItemResult | null): Promise<Res<SetItemResultResponse>>;

  /**
   * `GET /teacher/lessons/{lessonId}/handout?format=pdf|html&studentId=&answers=0|1` · T own · D any.
   * Synchronous URL builder — the only non-Promise member; the request itself is made by the file viewer.
   * Errors of that request: `404 lessonNotFound` · `404 noHomeworkHandout` · `503 pdfRendererUnavailable`
   * (`format=pdf` only; the app then offers `format=html`) · `503 pdfBusy` (`retryAfterSeconds: 60`; «Повторить», never
   * the HTML version).
   */
  getHandoutUrl(lessonId: string, opts: HandoutOptions): string;

  /**
   * `GET /teacher/homework-plans?drafts=&issued=` · T own · D any · `createdAt` desc. A draft is issued when it has students
   * and all of them have the homework. Both numbers 30…300, clamped; `issued` absent or 0 = folded: those rows are not read.
   * Errors: —
   */
  listHomeworkPlans(query?: HomeworkPlanListQuery): Promise<HomeworkPlanList>;

  /**
   * `GET /teacher/homework-plans/new-form?lessonId=[&studentId=]` | `?studentId=` · T own · D any · `topics` with the marks
   * of the only member, without marks for several.
   * Errors: `404 lessonNotFound` · `404 studentNotFound`.
   */
  getHomeworkPlanNewForm(src: { lessonId: string; studentId?: string } | { studentId: string }): Promise<HomeworkPlanNewModel>;

  /**
   * `POST /teacher/homework-plans` → 201 · T own · D any · then open the draft board for every `plan` outcome.
   * `numberIds` present = a set picked by hand: deduplicated, unknown ids dropped, sorted by number, ready at once,
   * `plan: "skipped"`; no AI, no budget, works with the AI off. Absent = the AI selects: topics come from `teacherNote`
   * (or the source lesson).
   * Errors in this order: `400 topicAndDeadlineRequired` (missing, outside 2000–2100, not in the future) ·
   * `404 topicNotFound` (legacy `topicId`) · `400 selectAtLeastOneStudent` · `400 tooManyStudents` · `400 pickNumbers`
   * (nothing known in the array) · `400 tooManyMain` (`params.max = 40`, never cut) · `500 createFailed` · `429 rateLimited`.
   */
  createHomeworkPlan(input: CreateHomeworkPlanInput): Promise<CreateHomeworkPlanResponse>;

  /** `GET /teacher/homework-plans/{planId}` · T own · D any · Errors: `404 draftNotFound`. */
  getHomeworkPlanBoard(planId: string): Promise<HomeworkPlanBoardModel>;

  /**
   * `PATCH /teacher/homework-plans/{planId}` body `{ deadlineAt }` · T own · D any · homework already issued from the draft
   * keeps its own deadline; no journal row, no notification. Bucket of `api:homework-plan`, 30 / 60 s, with issue and delete.
   * Errors: `400 topicAndDeadlineRequired` (missing, not storable, not in the future) · `404 draftNotFound` · `429 rateLimited`.
   */
  setHomeworkPlanDeadline(planId: string, deadlineAt: IsoDateTime): Promise<SetHomeworkPlanDeadlineResponse>;

  /** `GET /teacher/homework-plans/{planId}/status` · T own · D any · poll · Errors: `404 draftNotFound`. */
  getHomeworkPlanStatus(planId: string): Promise<HomeworkPlanStatus>;

  /**
   * `POST /teacher/homework-plans/{planId}/issue` · T own · D any · body `{ participantIds? }` (empty = all).
   * Partial success is a 200: per-participant failures are in `failed[]`. A draft with an auto-title gives the homework
   * `title: null` («ДЗ · Тема», from the second on «ДЗ N · Тема», is built when shown).
   * Errors: `400 missingTopicOrDeadline` · `400 deadlinePassed` · `404 draftNotFound`.
   */
  issueHomeworkPlan(planId: string, participantIds?: string[]): Promise<Res<IssueResult>>;

  /** `DELETE /teacher/homework-plans/{planId}` · T own · D any · then open `planner.drafts` · Errors: `404 draftNotFound`. */
  deleteHomeworkPlan(planId: string): Promise<void>;

  /**
   * `GET /teacher/schedule` · T only (D → `403 unauthorized`, he reads `getPlatformSchedule`) · every open lesson + the
   * caller's lessons, `lead` state per row, `canOpenBoard`; rows + `otherTeacherNames`, `studentNames` (94 R2),
   * `boardPdfUntil`, `manage` (null for a lesson he does not lead) · Errors: —
   */
  getSchedule(opts?: Abortable): Promise<ScheduleResponse>;

  /**
   * ★ `GET /developer/schedule?day=&month=&show=` · D (T → `403 developerRightsRequired`) · counts per day of the whole grid of the month,
   * every lesson of the day, the nearest lessons in portions. Rubbish in the query means today. Errors: —
   */
  getPlatformSchedule(query: PlatformScheduleQuery, opts?: Abortable): Promise<PlatformScheduleResponse>;

  /**
   * `POST /teacher/open-lessons` → 201 · T (becomes the leader) · D (no leader unless `teacherId`).
   * Errors: `400 startsAtRequired` (also outside 2000–2100) · `400 startsAtInPast` · `404 teacherNotFound` · `500 openLessonCreateFailed` ·
   * `429 rateLimited`.
   */
  createOpenLesson(input: CreateOpenLessonInput): Promise<CreateOpenLessonResponse>;

  /**
   * `POST /teacher/open-lessons/{lessonId}/lead` · T only (D → `403 unauthorized`) · primary when there is none,
   * else co-leader. Errors: `404 lessonNotFound` · `409 leadClosed` · `409 leadersFull` · `500 leadFailed`.
   */
  takeLessonLead(lessonId: string): Promise<void>;

  /**
   * `DELETE /teacher/open-lessons/{lessonId}/lead` · T only (D → `403 unauthorized`) · before the start; a leaving
   * primary hands over to the earliest co-leader. Also called from the lesson board («Отказаться»).
   * Errors: `404 lessonNotFound` · `409 releaseClosed` · `500 leadFailed`.
   */
  releaseLessonLead(lessonId: string): Promise<void>;

  /**
   * `PUT /teacher/lessons/{lessonId}/teacher` · D only (T → `403 developerRightsRequired`) · body `{ teacherIds }`
   * (first = primary, `[]` = no leader); a developer who already leads the lesson is a valid id. Errors: `400 tooManyLeaders` (> 10) · `400 teacherNotFound` ·
   * `404 lessonNotFound` · `500 leadFailed`.
   */
  setLessonLeaders(lessonId: string, teacherIds: string[]): Promise<Res<SetLeadersResponse>>;

  /**
   * `PATCH /teacher/lessons/{lessonId}/join-requests/{requestId}` · T own · D any · approve creates the participant;
   * notifies the student (`lesson-join-decided`); journal `open_lesson.join_decide`.
   * Errors: `404 lessonNotFound` · `404 joinRequestNotFound` · `409 joinRequestDecided` · `409 lessonEnded` ·
   * `409 noSeatsLeft` · `500 joinDecisionFailed`.
   */
  decideJoinRequest(lessonId: string, requestId: string, decision: JoinDecision): Promise<void>;

  /**
   * `PATCH /teacher/lessons/{lessonId}/participants/{participantId}/attendance` · T own · D any · lessons of kind
   * LESSON only; journal `lesson.attendance`, merged within 2 min. Errors: `400 invalidMark` · `404 participantNotFound`.
   */
  setAttendance(lessonId: string, participantId: string, attendance: AttendanceStatus): Promise<Res<SetAttendanceResponse>>;
}

// ───────────────────────────── 7. calls — 00 §2.11 + 91-sync-teacher-students (3 methods) ─────────────────────────────

/** Parent calls (owner spec 06): the second page of «Ученики» (T) / «Аккаунты» (D). */
export interface ParentCallsApi {
  /**
   * `GET /teacher/parent-calls?scope=&q=&activity=&hw=&show=&studentId=` · T · D — both resolve `scope` (favorites ∪
   * students of the lessons he leads this week, or all); `canRecord` = T. Rows by urgency over the whole selection, a
   * portion of `show` 30…300; `counts` over the selection; `nextShow`; the linked student is always in the portion ·
   * Errors: —
   */
  getParentCallsOverview(query?: ParentCallsQuery): Promise<ParentCallsOverviewResponse>;

  /** `GET /teacher/parent-calls/students/{studentId}/history?limit=100&before=<callId>` · T · D · Errors: `404 studentNotFound`. */
  getParentCallHistory(studentId: string, page?: { limit?: number; before?: string }): Promise<ParentCallHistoryResponse>;

  /**
   * `POST /teacher/parent-calls` → 201 · T only (D → `403 unauthorized`) · any student · `comment` ≤ 4000, personal
   * data · `calledAt?` (omitted = now; ≤ 60 days back) · answers the call and the student's fresh row.
   * Errors: `400 studentRequired` · `400 outcomeRequired` · `400 callDateInvalid` · `400 callDateFuture` ·
   * `400 callDateTooOld` · `404 studentNotFound`.
   */
  recordParentCall(input: RecordCallRequest): Promise<RecordCallResponse>;
}

// ───────────────────────────── 8. stats — 95-sync-developer §3.2 + 96 R32 (3 methods) ─────────────────────────────

/** Statistics — a page of the developer panel. Role D on every method (else `403 developerRightsRequired`). */
export interface StatisticsApi {
  /**
   * `GET /developer/statistics?period=week|prev-week|month|prev-month|custom&from=&to=&sort=homework|checked|calls|
   * students|active` · unknown values fall back to month / homework; dates are clamped (`parseStatsSelection`). Rows come
   * sorted by `sort`. Errors: —
   */
  getPlatformStatistics(query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse>;

  /** ★ `GET /developer/statistics/students?q=&topic=&show=` · portions of 20, ≤ 1000; `q` wins over `topic`. Errors: — */
  listStatisticsStudents(query?: StatisticsStudentsQuery): Promise<StatisticsStudentsPage>;

  /**
   * ★ `GET /developer/statistics/hours?period=&from=&to=` → .xlsx · the page's period · downloads into the app cache.
   * Errors: `429 rateLimited` (10 / 60 s).
   */
  exportTeacherHours(query?: StatsPeriodQuery): Promise<DownloadedFile>;
}

// ───────────────────────────── 9. content — 00 §2.12 + POST /uploads (19 methods) ─────────────────────────────

/** Topics, numbers, statements / answers, import, upload (owner spec 07). T reads; D manages. */
export interface ContentApi {
  /** `GET /topics` · T · D · ordered by displayOrder, createdAt; resolves to the bare `topics` array · Errors: — */
  listTopics(): Promise<TopicListItem[]>;

  /** `GET /topics/{topicId}` · T · D · Errors: `404 topicNotFound`. */
  getTopic(topicId: string): Promise<TopicDetail>;

  /** `GET /topics/{topicId}/numbers/{number}` · T · D · `number` = digits, matched by normalised form · Errors: `404 numberNotFound`. */
  getNumber(topicId: string, number: string): Promise<NumberDetail>;

  /**
   * `GET /topics/{topicId}/conditions` · T · D · resolves to the bare record `homeworkNumberId → conditionLatex | null`.
   * An unknown or empty topic id answers `{}`. Errors: `503 serviceUnavailable` (a failed read).
   */
  getTopicConditions(topicId: string): Promise<Record<string, string | null>>;

  /**
   * `POST /uploads` → 201 · D · multipart `file`, `previousFileId?`; ≤ 15 MiB; `.pdf .docx .png .jpg .jpeg`.
   * Errors: `400 fileRequired` · `400 uploadUnsupportedType` · `400 uploadBadName` (`params.max = 255`) ·
   * `400 uploadRejected` · `413 uploadTooLarge` · `500 uploadFailed` · `429 rateLimited`.
   */
  uploadFile(file: FileUpload, opts?: UploadFileOptions): Promise<StoredFileRef>;

  /** `POST /topics` → 201 · D · files pre-uploaded by the same user · Errors: `400 formInvalid` · `400 filesUnavailable`. */
  createTopic(input: CreateTopicRequest): Promise<{ topicId: string }>;

  /** `POST /topics/{topicId}/numbers-preview` · D · body `{ numbers }`, read-only · Errors: `400 emptyNumbers` · `400 numbersTwin` · `404 topicNotFound`. */
  previewNumbersChange(topicId: string, numbers: string): Promise<NumbersChangePreview>;

  /**
   * `PATCH /topics/{topicId}` · D · the `numbers` field replaces the whole set.
   * Errors: `400 numbersTwin` · `409 numbersConfirm` · `409 numbersAssigned` (`details` = fresh
   * `NumbersChangePreview` for both) · `404 topicNotFound`.
   */
  updateTopic(topicId: string, input: UpdateTopicRequest): Promise<TopicDetail>;

  /** `DELETE /topics/{topicId}/files/{kind}` · D · idempotent · Errors: — */
  deleteTopicFile(topicId: string, kind: "theory" | "homework"): Promise<void>;

  /** `GET /topics/{topicId}/impact` · D · what deleting the topic destroys · Errors: `404 topicNotFound`. */
  getTopicImpact(topicId: string): Promise<TopicImpact>;

  /**
   * `DELETE /topics/{topicId}?acknowledgedNumbersWithWork=<int>` · D · pass `TopicImpact.summary.numbersWithWork`
   * the user saw; homework with numbers of other topics survives (its main topic moves); then open
   * `content.topics`. Errors: `409 deleteChanged` (`details` = fresh `TopicImpact`) ·
   * `404 topicNotFound`.
   */
  deleteTopic(topicId: string, acknowledgedNumbersWithWork: number): Promise<void>;

  /** `PUT /topics/order` · D · body `{ orderedTopicIds }` (the full order); resolves to the stored order · Errors: `409 listChanged` · `400 invalidRequest`. */
  reorderTopics(orderedTopicIds: string[]): Promise<string[]>;

  /** `PUT /numbers/{homeworkNumberId}/condition` · D · resolves to the stored `conditionLatex` · Errors: `400 latexRequired` · `404 numberNotFound`. */
  saveCondition(homeworkNumberId: string, conditionLatex: string): Promise<string>;

  /** `DELETE /numbers/{homeworkNumberId}/condition` · D · Errors: `404 numberNotFound`. */
  deleteCondition(homeworkNumberId: string): Promise<void>;

  /** `PUT /numbers/{homeworkNumberId}/answer` · D · resolves to the stored `answerLatex` · Errors: `400 latexRequired` · `404 numberNotFound`. */
  saveAnswer(homeworkNumberId: string, answerLatex: string): Promise<string>;

  /** `DELETE /numbers/{homeworkNumberId}/answer` · D · Errors: `404 numberNotFound`. */
  deleteAnswer(homeworkNumberId: string): Promise<void>;

  /** `GET /topic-import/prompt` · D · resolves to the bare prompt text · Errors: — */
  getImportPrompt(): Promise<string>;

  /**
   * `POST /topic-import` with `mode: "preview"` · D · writes nothing; + `brokenFormulas` (a warning, never a refusal).
   * Errors: `400 topicMissing` · `400 importInvalid` · `404 topicDeleted` · `413 fileTooBig` (> 2 MiB) · `429 rateLimited`.
   */
  previewImport(input: { text: string; target: ImportTarget }): Promise<ImportPreview>;

  /**
   * `POST /topic-import` with `mode: "apply"` · D · never deletes numbers; filled statements / answers are
   * overwritten only with `overwriteFilled`.
   * Errors: `400 topicMissing` · `400 importInvalid` · `404 topicDeleted` · `413 fileTooBig` · `500 createFailed` ·
   * `500 writeFailed` · `429 rateLimited`.
   */
  applyImport(input: { text: string; target: ImportTarget; overwriteFilled?: boolean }): Promise<ImportApplyResult>;
}

// ───────────────────────────── 10. developer — 00 §2.12 panel / journal + 91 / 93-sync-developer (7 methods) ─────────────────────────────

/** Developer panel, server monitor, settings, actions, broadcast, journal (owner spec 07). Role D on every method. */
export interface DeveloperApi {
  /** `GET /developer/panel` · D · students + `login`, `teachers`, `callsConfigured` · Errors: — */
  getPanel(): Promise<DeveloperPanelData>;

  /**
   * `GET /developer/server-monitor` · D · server state and the external availability monitor of the «Статус» tab
   * (read-only; a mock simulation, 94 R24); + `video` (the video server), `eventLoopMaxMs` · Errors: `403 developerRightsRequired`.
   */
  getServerMonitor(): Promise<ServerMonitorView>;

  /**
   * `PUT /developer/settings` · D · body `Partial<SiteSettings>` (the server clamps); the journal row text is the
   * settings diff (`formatSettingChanges`). An AI model of a vendor the legal documents do not name is saved, too, and the server writes a
   * `legal.ai_vendor_mismatch` failure into the journal (100 R25). `retention` in the answer = nothing was saved: ask, then call again with the
   * term the person confirmed · Errors: `500 saveFailed`.
   */
  saveSettings(values: Partial<SiteSettings>, confirmation?: RetentionConfirmation): Promise<SaveSettingsResult>;

  /**
   * `POST /developer/actions/{action}` · D · `PanelAction` includes "check-availability" and "test-telegram";
   * `ok: false` is a normal 200 (`ok` is DATA here); "run-retention" asks the same question as `saveSettings` · Errors: —
   */
  runAction(action: PanelAction, confirmation?: RetentionConfirmation): Promise<PanelActionResult>;

  /** `POST /developer/broadcast` · D · `ok: false` is a normal 200; journal text and target label (developer C2) · Errors: — */
  broadcast(input: BroadcastRequest): Promise<BroadcastResult>;

  /**
   * `GET /developer/journal?q=&section=a,b&category=&actor=&action=&outcome=failed|broken&days=&show=` · D · a feed newest
   * first, portions `show` 50..500; `section` = OR of journal sections; `q` searches people only; `outcome=broken` — only the
   * failures of the site itself (99 §4); strings rendered for the request language · Errors: —
   */
  getJournal(query: JournalQuery): Promise<JournalFeed>;

  /**
   * `GET /developer/journal/export?format=csv|json&<filters>` · D · same filters (`section` included) and search,
   * ≤ 20 000 rows · downloads into the app cache. Errors: `429 rateLimited` (10 / 60 s).
   */
  exportJournal(query: JournalQuery, format: JournalExportFormat): Promise<DownloadedFile>;
}

// ───────────────────────────── 11. board — 93 / 95-sync-whiteboard §3.2 + 94 R6 + 101 §8 (11 methods) ─────────────────────────────

/**
 * The lesson whiteboard (site `app/api/lesson-boards/**`, `app/board/[lessonId]`). Roles S T D on every method:
 * DEVELOPER and the lesson's leaders are "leader", its participants "student"; anyone else → `404 lessonNotFound`.
 * Writes (`applyOps`, `sendLive`, `sendPresence`, `uploadImage`) go through the board's own idempotent outbox, which
 * retries after 2, 4, 8, 15 s on `rateLimited` / `serviceUnavailable` / `network` — not a TanStack mutation retry (96
 * R38). `addPage` and `callStudents` are requests, not ops: never queued, never repeated by themselves (101 R17). Any write may answer `429 rateLimited` with `details: { reason: "busy" }` (a real server only).
 * `clientId` matches `^[A-Za-z0-9_-]{4,40}$`; the screen makes one per mount: `"c" + newWhiteboardItemId()`.
 */
export interface BoardApi {
  /**
   * `GET /board/{lessonId}` · S T D · the board page: phase, window, role, `submitWindow` (a student);
   * `snapshot` (and `conditions` for a leader) only when open. A participant who came after the board was opened gets his named sheet first. Also the
   * resync read. Scope `api:whiteboard-read`.
   * Errors: `404 lessonNotFound` (no such lesson, kind ≠ LESSON, or the caller neither leads it, nor takes part,
   * nor is a DEVELOPER) · `429 rateLimited`.
   */
  getBoard(lessonId: string, opts?: Abortable): Promise<BoardView>;

  /**
   * `POST /board/{lessonId}` · S T D · a batch of 1 … 200 ops, ≤ 30 000 points, ≤ 16 000 ids, validated all-or-nothing by
   * `parseWhiteboardOps(ops, WHITEBOARD_PAGE_CEILING)`; a TEXT is a condition card (`card: true`) that only a leader puts;
   * what lies beside the sheet is cut or moved onto it. A create on a sheet that is not there, or on another pupil's, is skipped and NOT in `taken`. A `state`
   * op has no `pageCount`: a sheet is added by `addPage`. Scope `api:whiteboard-ops`. Publishes `items` / `state`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `403 boardLocked` · `403 boardLeaderOnly` (a `state` op or a card of a student) ·
   * `413 boardTooMany` (items, weight, images, bytes, cards) · `429 rateLimited`.
   */
  applyOps(lessonId: string, input: { clientId: string; ops: WhiteboardOp[] }): Promise<ApplyBoardOpsResult>;

  /**
   * `POST /board/{lessonId}/live` · S T D · a chunk of the line being drawn; broadcast as `live`, stored nowhere.
   * A `cancel` chunk is accepted while locked. Scope `api:whiteboard-live`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `403 boardLocked` · `400 boardBadPage` · `403 boardForeignSheet` (not for a `cancel`) · `429 rateLimited`.
   */
  sendLive(lessonId: string, input: { clientId: string } & WhiteboardLiveChunk): Promise<void>;

  /**
   * `POST /board/{lessonId}/presence` · S T D · pointer, laser trail, visible box; broadcast as `cursor`; the sheet is kept as `WhiteboardMember.page`. The
   * `clientId` must be joined by this user's open `subscribe`. Scope `api:whiteboard-presence`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `429 rateLimited`.
   */
  sendPresence(lessonId: string, input: { clientId: string } & WhiteboardPresenceUpdate): Promise<void>;

  /**
   * ★ `POST /board/{lessonId}/pages` · S T D · a new sheet; its number is given by the server, so two who press at once have two. A pupil's is his own on a
   * named board, a leader's is shared and becomes `teacherPage`. Scope `api:whiteboard-page`. Publishes `state`. Not an op: never queued, never repeated by
   * itself; after a lost answer the board is read — the sheet may be there.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` · `403 boardLocked` · `403 boardPagesLimit` (a leader) ·
   * `403 boardStudentPagesLimit` (a pupil: the last five, or his ten) · `429 rateLimited`.
   */
  addPage(lessonId: string, input: { clientId: string }): Promise<AddBoardPageResult>;

  /**
   * ★ `POST /board/{lessonId}/call` · leaders · «Все ко мне» (`teacher`) / «Все по своим листам» (`own`); reaches who is on the board now, stored nowhere. `page` —
   * the caller's sheet. Scope `api:whiteboard-call`. Publishes `call`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` · `403 boardLeaderOnly` · `400 invalidData` ·
   * `429 rateLimited`.
   */
  callStudents(lessonId: string, input: { clientId: string; to: WhiteboardCall; page: number }): Promise<void>;

  /**
   * `POST /board/{lessonId}/images` (multipart) · S T D · idempotent for a retry of the same id by the same author (his
   * picture of this id is looked for before the lock, the sheet and the caps: 101 §18.3). ≤ 4 MiB, ≤ 60 Mpx, sniffed; `w` / `h` 8 … 20 000; page < pageCount. Scope `api:whiteboard-image`. Publishes `items`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 boardBadImage` · `400 boardTooManyPixels` · `400 boardBadPage` · `403 boardLocked` · `403 boardForeignSheet` · `413 boardTooMany` · `409 boardIdTaken` ·
   * `429 rateLimited`.
   */
  uploadImage(lessonId: string, input: BoardImageUpload, opts?: UploadCallOptions): Promise<{ item: WhiteboardItem }>;

  /**
   * `GET /board/{lessonId}/images/{itemId}` · S T D · the image as a local file, cached per item for the session.
   * A removed item is served (undo) to a leader and to its author only. Scope `api:whiteboard-image-read`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `404 boardImageNotFound` · `429 rateLimited` · `network`.
   */
  readImage(lessonId: string, itemId: string, opts?: Abortable): Promise<BoardImageFile>;

  /**
   * ★ `POST /board/{lessonId}/submissions` · S only (T, D → `403 unauthorized`) · hands in a framed part of the board: the
   * server draws the picture, finds the number (or answers `needsChoice`) and submits it like
   * `studentWork.submitLessonItem`. Scope `api:lesson-checks`, shared with that method. Never retried by itself. Without the AI it is accepted
   * all the same (`checkSkipped`), and of several numbers that are open he is asked (`needsChoice`) before the picture is made (100 §7.2).
   * Errors: `503 queueFull` (`retryAfterSeconds: 120`; only when the AI is to check it) · `429 rateLimited` · `400 invalidData` ·
   * `404 itemNotFound` · `409 lessonNotActive` · `403 boardForeignSheet` (the solution on another pupil's sheet is not his) · `409 boardNothingToSubmit` · `400 boardEmptyArea` · `503 boardBusy` (`retryAfterSeconds: 60`) ·
   * `503 boardSnapshotFailed` · `409 alreadyAccepted` (`params.number`) ·
   * `409 extraPartLocked` · `409 alreadyRunning` · `409 concurrentChange`.
   */
  submitRegion(lessonId: string, input: BoardRegionInput, opts?: Abortable): Promise<SubmitBoardRegionResult>;

  /**
   * ★ `GET /board/{lessonId}/pdf` · S T D (the same people as the board) in any phase · the PDF of the closed board, kept
   * 7 days. Scope `whiteboard-pdf` (30 / 60 s). Errors: `404 lessonNotFound` (no access, no PDF, expired) ·
   * `429 rateLimited`.
   */
  downloadPdf(lessonId: string): Promise<DownloadedFile>;

  /**
   * `GET /board/{lessonId}/events?clientId=` (SSE) · S T D · returns the unsubscribe function; synchronous, never
   * throws. First frame `{ type: "connected" }` (the screen resyncs on each), then `WhiteboardEvent`s. A refused
   * handshake (`429 tooManyConnections` — more than 4 board streams of one user; `429 rateLimited`, scope
   * `api:whiteboard-connect`; `503 serviceUnavailable`) goes to `onState` and is retried after 5 s. A closed phase or
   * `closesAt` passing (`expired`), a deleted lesson (`cancelled`), lost access (`noAccess`) deliver `{ type: "closed",
   * reason }` and end the stream (no retry). `{ type: "moved" }`: the lesson has another time — read the page again.
   * `401 sessionExpired` follows the sign-out rule. Unsubscribing leaves the presence list.
   */
  subscribe(lessonId: string, clientId: string, listener: (event: BoardStreamEvent) => void, options?: BoardSubscribeOptions): () => void;
}

// ───────────────────────────── 12. lessonCalls — 95-sync-lesson-call §3.2 + 96 R6 (4 methods) ─────────────────────────────

/**
 * The lesson video call (site `app/api/lesson-calls/**`, `app/call/[lessonId]`). Not `calls` — those are parent calls.
 * Roles S T D on every method unless stated: DEVELOPER and the lesson's leaders are "leader", its participants "student".
 */
export interface LessonCallsApi {
  /**
   * ★ `GET /lesson-calls/{lessonId}` · S T D · the state of the call: role, window, who is inside; resolves in every
   * phase and with `enabled: false`. Polled every 10 s while the call is open and its button or page is on screen.
   * Scope `api:lesson-call-state` (60 / 60 s). Errors: `404 lessonNotFound` (no such lesson, kind ≠ LESSON, or the caller
   * neither leads it, nor takes part, nor is a DEVELOPER) · `429 rateLimited`.
   */
  getCall(lessonId: string, opts?: Abortable): Promise<LessonCallPage>;

  /**
   * ★ `POST /lesson-calls/{lessonId}/token` · S T D · a pass into the room, valid 90 s, for entering only. `device` =
   * `^[A-Za-z0-9_-]{4,40}$`; `takeover: true` moves the call here from the caller's other device. Marks a student present
   * (96 R12). Called by the engine, never by a screen, never retried by TanStack. Scope `api:lesson-call-token` (30 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `409 lessonCallNotOpenYet` · `409 lessonCallUnscheduled` ·
   * `410 lessonCallClosed` · `400 invalidData` · `409 lessonCallRemoved` · `409 lessonCallElsewhere` ·
   * `409 lessonCallFull` · `503 lessonCallServerDown` · `429 rateLimited`.
   */
  issueCallToken(lessonId: string, input: { device: string; takeover?: boolean }): Promise<LessonCallPass>;

  /**
   * ★ `POST /lesson-calls/{lessonId}/moderate` · T D (leader) · acts on a STUDENT of the lesson. `remove` works also when
   * he is not in the call now; `allow` lets him back. Scope `api:lesson-call-moderate` (60 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `403 lessonCallLeaderOnly` · phase codes as above ·
   * `400 invalidData` · `409 lessonCallNotInCall` · `503 lessonCallServerDown` · `429 rateLimited`.
   */
  moderateCall(lessonId: string, input: { userId: string; action: LessonCallModeration }): Promise<void>;

  /**
   * ★ `POST /lesson-calls/{lessonId}/report` · S T D · «could not join», for the developer's journal: at most one row per
   * person, lesson and reason in 5 min. Fire and forget. Scope `api:lesson-call-report` (20 / 60 s).
   * Errors: `404 lessonNotFound` · `409 lessonCallDisabled` · `429 rateLimited`.
   */
  reportCallFailure(lessonId: string, input: LessonCallFailureReport): Promise<void>;
}

// ───────────────────────────── 13. consent — 100 §7.1 (7 methods) ─────────────────────────────

/**
 * Consent to the AI: the pupil's own answer, and the teacher's side of all three (100 §4, §6). MEMORY ONLY: names of parents and the
 * parent's personal link — the right to answer for him — never reach the disk, a log, a title or the journal.
 * Every change of an answer publishes `student-deadlines-changed`.
 */
export interface ConsentApi {
  /** `GET /student/ai-consent` · S · the answers; only `asksAtEntry` knows the switches of the panel too (101 R18). Errors: — */
  getAiConsent(): Promise<StudentAiConsent>;

  /**
   * `POST /student/ai-consent` · S · `version` = the `CONSENT_VERSION` of the words he was shown; it is recorded, so nobody is written down
   * as agreed to words he has not seen (100 R7): a text older than `CONSENT_VALID_SINCE` leaves the mode at "ask". `allow: false` is never
   * refused; his open «no» again writes nothing, the same press within 60 s neither.
   * Errors: `400 invalidData` · `409 aiConsentBlocked` (his parent or the school is against) · `429 rateLimited` (`allow: true` only,
   * `apiStudent.aiConsent.tooOften`) · `500 saveFailed`.
   */
  setAiConsent(input: { allow: boolean; version: string }): Promise<StudentAiConsent>;

  /**
   * `GET /teacher/consents?scope=&q=&show=&ai=off` · T D · sorted by the parent's state (remind → not sent → waiting → answered), inside one by time
   * (`sortConsentRows`). Errors: —
   */
  listStudentConsents(query?: ConsentListQuery): Promise<StudentConsentsPage>;

  /** `GET /teacher/students/{studentId}/consent` · T D · makes the personal link when there is none. Errors: `404 studentNotFound`. */
  getStudentConsent(studentId: string): Promise<StudentConsentView>;

  /**
   * `POST /teacher/students/{studentId}/consent/link-sent` body `{ kind }` · T D · after the message was shared or copied, never on a
   * dismissed share sheet (100 R15). Errors: `404 studentNotFound` · `500 saveFailed` (`consent.teacher.markFailed`).
   */
  markConsentLinkSent(studentId: string, kind: "link" | "reminder"): Promise<StudentConsentView>;

  /**
   * `POST /teacher/students/{studentId}/consent/ai-off` body `{ reason }` · T D · the school's «no»; `under-age` also cancels a «yes» of the
   * pupil. What the AI wrote about him is erased. Errors: `404 studentNotFound` · `500 saveFailed` (`consent.teacher.failed`).
   */
  turnStudentAiOff(studentId: string, reason: SchoolOffReason): Promise<StudentConsentView>;

  /**
   * `DELETE /teacher/students/{studentId}/consent/answers/{answerId}` · T D · the parent's answer (his link changes, his earlier answer is back)
   * or the school's «no» — «Включить нейросеть».
   * Errors: `404 studentNotFound` · `409 consentChanged` · `500 saveFailed` (`consent.teacher.failed`).
   */
  cancelConsentAnswer(studentId: string, answerId: string): Promise<StudentConsentView>;
}

// ───────────────────────────── composition ─────────────────────────────

/** Every server operation of the app. Implemented by `MockApiClient` now and `HttpApiClient` later. */
export interface ApiClient {
  /** 01 — session, profile, notifications, streak, number search, realtime, legal documents (13). */
  shell: ShellApi;
  /** 02 — deadlines, theory, number detail, note, schedule and signups, «Мой прогресс» (10). */
  studentStudy: StudentStudyApi;
  /** 03 — homeworks, photos, AI check, live lesson, homework PDF (11). */
  studentWork: StudentHomeworkLessonApi;
  /** 04 — teacher home, students, «Об ученике», homework review / assign / AI edit, progress history, report, his drafts (24). */
  teacherStudents: TeacherStudentsApi;
  /** 04 — developer accounts (4). */
  accounts: DeveloperAccountsApi;
  /** 05 — lessons, live board, homework drafts, open lessons, schedule, attendance (31). */
  planner: TeacherPlannerApi;
  /** 06 — parent calls (3). */
  calls: ParentCallsApi;
  /** stats — platform statistics, students, hours export (3). */
  stats: StatisticsApi;
  /** 07 — topics, numbers, statements / answers, import, upload (19). */
  content: ContentApi;
  /** developer — panel, monitor, journal (7). */
  developer: DeveloperApi;
  /** 93 / 95 — lesson whiteboard (9). */
  board: BoardApi;
  /** 95 — lesson video call (4). */
  lessonCalls: LessonCallsApi;
  /** 100 — consent to the AI (7). */
  consent: ConsentApi;
}

export type ApiMember = keyof ApiClient;
export type ApiMethodName<M extends ApiMember> = keyof ApiClient[M] & string;

/**
 * The complete method list (100 §7.1), checked by the compiler against the interfaces above: a missing or an
 * extra name is a type error. Used by the completeness test of each implementation and by `qk`.
 */
const API_METHOD_TABLE = {
  shell: {
    getMeta: true, login: true, logout: true, getMe: true, updateProfile: true, changePassword: true,
    listNotifications: true, markNotificationsRead: true, getStreak: true, suggestNumbers: true, subscribeRealtime: true,
    getLegalDocuments: true, acceptTerms: true,
  },
  studentStudy: {
    getHomeworkDeadlines: true, getTheoryLibrary: true, getNumberDetail: true, saveNumberNote: true, getSchedule: true,
    signUpForLesson: true, cancelLessonSignup: true, requestToJoinLesson: true, withdrawJoinRequest: true,
    getProgressTopics: true,
  },
  studentWork: {
    listHomeworks: true, getHomework: true, uploadHomeworkPhotos: true, deleteHomeworkPhoto: true,
    startHomeworkCheck: true, getLatestHomeworkCheck: true, getLiveLesson: true, joinLesson: true,
    submitLessonItem: true, getLiveLessonState: true, downloadHomeworkPdf: true,
  },
  teacherStudents: {
    getTeacherHome: true, listStudents: true, setStudentFavorite: true, createStudent: true, deleteStudent: true,
    resetStudentPassword: true, getStudentCard: true, getStudentOverview: true, getStudentPortrait: true,
    requestStudentPortrait: true, setStudentAiProfile: true, getStudentHomeworks: true, getAssignBoard: true,
    issueHomework: true, cancelHomework: true, getStudentHomeworkDrafts: true, requestHomeworkAiEdit: true, getHomeworkAiEdit: true,
    downloadHomeworkPdf: true, setNumberStatus: true, setNumberDeadlines: true, getProgressHistory: true,
    listStudentLessons: true, downloadStudentReport: true,
  },
  accounts: { listAccounts: true, createAccount: true, resetTeacherPassword: true, deleteTeacher: true },
  planner: {
    listLessons: true, getLessonTargets: true, getLessonNewForm: true, getNumberBank: true, createLesson: true,
    getLessonBoard: true, getLessonStatus: true, getLessonLive: true, scheduleLesson: true, finishLesson: true,
    deleteLesson: true, saveLessonItems: true, regenerateParticipant: true, setItemResult: true, getHandoutUrl: true,
    listHomeworkPlans: true, getHomeworkPlanNewForm: true, createHomeworkPlan: true, getHomeworkPlanBoard: true,
    setHomeworkPlanDeadline: true,
    getHomeworkPlanStatus: true, issueHomeworkPlan: true, deleteHomeworkPlan: true, getSchedule: true,
    getPlatformSchedule: true, createOpenLesson: true, takeLessonLead: true, releaseLessonLead: true,
    setLessonLeaders: true, decideJoinRequest: true, setAttendance: true,
  },
  calls: { getParentCallsOverview: true, getParentCallHistory: true, recordParentCall: true },
  stats: { getPlatformStatistics: true, listStatisticsStudents: true, exportTeacherHours: true },
  content: {
    listTopics: true, getTopic: true, getNumber: true, getTopicConditions: true, uploadFile: true, createTopic: true,
    previewNumbersChange: true, updateTopic: true, deleteTopicFile: true, getTopicImpact: true, deleteTopic: true,
    reorderTopics: true, saveCondition: true, deleteCondition: true, saveAnswer: true, deleteAnswer: true,
    getImportPrompt: true, previewImport: true, applyImport: true,
  },
  developer: {
    getPanel: true, getServerMonitor: true, saveSettings: true, runAction: true, broadcast: true, getJournal: true,
    exportJournal: true,
  },
  board: {
    getBoard: true, applyOps: true, sendLive: true, sendPresence: true, addPage: true, callStudents: true, uploadImage: true, readImage: true,
    submitRegion: true, downloadPdf: true, subscribe: true,
  },
  lessonCalls: { getCall: true, issueCallToken: true, moderateCall: true, reportCallFailure: true },
  consent: {
    getAiConsent: true, setAiConsent: true, listStudentConsents: true, getStudentConsent: true, markConsentLinkSent: true,
    turnStudentAiOff: true, cancelConsentAnswer: true,
  },
} as const satisfies { [M in ApiMember]: Record<keyof ApiClient[M], true> };

function methodNames<M extends ApiMember>(member: M): readonly ApiMethodName<M>[] {
  return Object.keys(API_METHOD_TABLE[member]) as ApiMethodName<M>[];
}

/** The thirteen member names, in composition order. */
export const API_MEMBERS = Object.keys(API_METHOD_TABLE) as readonly ApiMember[];

/** Method names per member — 13 + 10 + 11 + 24 + 4 + 31 + 3 + 3 + 19 + 7 + 11 + 4 + 7 = 147, each name unique within its member. */
export const API_METHODS: { readonly [M in ApiMember]: readonly ApiMethodName<M>[] } = {
  shell: methodNames("shell"),
  studentStudy: methodNames("studentStudy"),
  studentWork: methodNames("studentWork"),
  teacherStudents: methodNames("teacherStudents"),
  accounts: methodNames("accounts"),
  planner: methodNames("planner"),
  calls: methodNames("calls"),
  stats: methodNames("stats"),
  content: methodNames("content"),
  developer: methodNames("developer"),
  board: methodNames("board"),
  lessonCalls: methodNames("lessonCalls"),
  consent: methodNames("consent"),
};

export const API_METHOD_COUNT = 147;

// ───────────────────────────── services that live next to ApiClient ─────────────────────────────

/** A file reference `FileService.download` accepts: a `FileRef`, or one without `size` (e.g. an `AttachedPhoto` mapped to its file). */
export type DownloadableFile = FileRef | { id: string; originalName: string; mimeType: string };

/**
 * File bytes (`GET /files/{fileId}[?thumb=1][&download=1]`). NOT a member of `ApiClient`: it returns image
 * sources / local URIs, not DTOs. A response never contains a URL — screens pass a `fileId` / `FileRef` here.
 * Access: a student reads topic theory / homework files and own photos only; a missing or not permitted file
 * is `404 fileNotFound`. Files are immutable, so downloads are cached by `fileId` and never re-validated.
 */
export interface FileService {
  /** Remote URL + auth headers for streaming components (images). `"thumb"` = WebP thumbnail (falls back to the original). */
  source(fileId: string, variant?: "original" | "thumb"): { uri: string; headers: Record<string, string> };

  /**
   * Downloads once into the app cache and resolves to a local file URI. `onProgress` receives a fraction 0..1
   * (only when the size is known). Rejects with `ApiError` (`404 fileNotFound`, `429 rateLimited`, `network`).
   */
  download(file: DownloadableFile, onProgress?: (fraction: number) => void): Promise<string>;

  /**
   * The stored file's own name, type and size, after the same access check as `download` (HTTP: the
   * `Content-Type` / `Content-Disposition` / `Content-Length` of the file response). The viewer route types a
   * file its link names by id alone from this, never from the link. Rejects like `download`.
   */
  describe(fileId: string): Promise<FileRef>;
}

/**
 * Device preferences (theme, hints, language). NOT a member of `ApiClient`: device storage only, one
 * implementation for both modes, never sent to a server in v1, survives logout.
 */
export interface PreferencesStore {
  /** Validated per field, defaults applied (`DEFAULT_INTERFACE_PREFERENCES`). */
  load(): Promise<InterfacePreferences>;
  setThemeMode(mode: ThemeMode): Promise<void>;
  setHints(hints: HintsMode): Promise<void>;
  /** `{ ok: false }` when the value is not a known locale. */
  setLocale(locale: Locale): Promise<{ ok: true; locale: Locale } | { ok: false }>;
}

/** What the composition root provides to the UI. */
export interface AppServices {
  api: ApiClient;
  files: FileService;
  preferences: PreferencesStore;
}
