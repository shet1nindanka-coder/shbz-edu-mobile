/**
 * `MockContext` — everything a mock `ApiClient` member needs, built once per client and shared by all thirteen
 * members (one store, one emitter, one limiter — docs/spec/90-addendum-5.md B.6 rule 2).
 *
 * A member is a factory `create<Member>(ctx): <MemberInterface>` in `src/mock/members/`. Its methods are
 * plain functions of the store; the client wraps each of them with latency, the offline check, the forced
 * errors of the demo screen, the due deferred jobs and persistence — a member never deals with those.
 *
 * Shape of a typical method:
 *
 * ```ts
 * async getStudentCard(studentId) {
 *   const user = ctx.auth.requireUser("TEACHER");            // 401 sessionExpired · 403 unauthorized
 *   const student = ctx.guard.student(user, studentId);      // 404 studentNotFound for a foreign id
 *   ctx.limits.enforce("api:progress-history");              // 429 rateLimited (only where the site limits)
 *   …read with ctx.q / ctx.store, mutate inside ctx.store.transaction(() => { … })…
 *   ctx.emit({ kind: "student-progress-changed", studentId: student.id });   // the event the site publishes
 *   return dto;                                              // a projection — never a stored row as is
 * }
 * ```
 *
 * Rules every member follows: the user is resolved (`ctx.auth.require…`) before the method's first await —
 * the client scopes the token a call was issued with to the synchronous part of the member only;
 * "now" is `ctx.now()` (never `Date.now()`); texts come from `ctx.dict()` /
 * `ctx.m()`; colours of numbers change only through `ctx.progress.write`; a field the caller's role may not
 * see is absent from the DTO (docs/spec/09-data-i18n-math.md §1.5); the title of a LESSON goes into a DTO only
 * through `ctx.titles` (94 R1): `lesson(row)` where only the title travels, `naming(row)` for a `LessonNaming` DTO (98 R13).
 */
import type { Lesson, LessonNaming, Locale, SiteSettings } from "@/api/types";
import { lessonDisplayTitle, lessonNameNearTime } from "@/domain/auto-title";
import { DEVICE_ZONE } from "@/domain/time-zone";

import { MOCK_DOCUMENT_SAMPLES, mockSampleUrl, type MockDocumentKind, type MockDocumentRequest } from "./assets";
import type { MockClock } from "./clock";
import type { MockControls } from "./controls";
import { cascade } from "./store";
import type { MockStore } from "./store/store";
import { createAudit, type MockAudit } from "./rules/audit";
import { createAi, createConsent, type MockAi, type MockConsent } from "./rules/consent";
import { createLegal, type MockLegal } from "./rules/legal";
import { createAuth, type MockAuth } from "./rules/auth";
import { createBoards, type MockBoards, type RenderBoardRegion } from "./rules/board";
import { createCore, type MockCore } from "./rules/core";
import { createFiles, type MockFileHooks, type MockFiles } from "./rules/files";
import { createGuards, type MockGuards } from "./rules/guards";
import { createHomework, type MockHomework } from "./rules/homework-issue";
import { MOCK_TIMINGS, createJobs, type MockJobs } from "./rules/jobs";
import { createLessonCallRooms, type MockLessonCalls } from "./rules/lesson-call";
import { createLessons, type MockLessons } from "./rules/lesson-finalize";
import { createSubmissions, type MockLessonSubmissions } from "./rules/lesson-submission";
import { createNotifications, type MockNotifications } from "./rules/notifications";
import { createProgress, type MockProgress } from "./rules/progress";
import { createQueries, type MockQueries } from "./rules/queries";
import { createLimiter, type MockLimiter } from "./rules/rate-limit";
import { createRealtime, type MockRealtime, type RealtimeEventInput } from "./rules/realtime";
import { validation, type MockValidation } from "./rules/validation";

/** Delete rules of the database bound to the context's store (docs/spec/09-data-i18n-math.md §1.3). */
export interface MockCascade {
  /** A student with statuses, progress events, notifications, profile, homeworks, lesson participations, parent calls, sessions. */
  deleteStudent(studentId: string): void;
  /**
   * A teacher (91-sync-developer C2): lessons pass to the earliest co-leader or stay with `teacherId = null`,
   * uploads pass to `heirId` (the acting developer), favorites / co-teacher rows / sessions go, calls and
   * `issuedById` → null. Returns `releasedLessons` (lessons left without a leader).
   */
  deleteTeacher(teacherId: string, heirId: string): number;
  /**
   * A topic with its numbers; homeworks holding only its numbers are deleted, mixed ones get a new main topic;
   * `Lesson.topicId` → null. Returns the number of files removed.
   */
  deleteTopic(topicId: string): number;
  /** One number: statuses, progress events, homework links, lesson items, check results. */
  deleteNumber(homeworkNumberId: string): void;
  /** A homework with numbers, attached photos and checks. Recompute the mirrored deadlines afterwards (`ctx.homework.recomputeDeadlines`). */
  deleteHomework(assignmentId: string): void;
  /** One homework check with its results and snapshot photos. */
  deleteHomeworkCheck(checkId: string): void;
  /**
   * A lesson or a homework draft with its participants, items, submissions, co-leaders and join requests; its
   * whiteboard is closed too (`board.forget`: rows and PDF deleted, `closed` published, streams ended), and so is its
   * video call.
   */
  deleteLesson(lessonId: string): void;
  /** One participant with items and submissions. */
  deleteParticipant(participantId: string): void;
  /** One item of a set with its submissions. */
  deleteLessonItem(itemId: string): void;
  /** One lesson submission with its photos. */
  deleteLessonSubmission(submissionId: string): void;
  /** Every session of a user (password reset by staff signs the user out everywhere). */
  deleteUserSessions(userId: string): number;
}

/** Read access to the demo-screen switches plus the one-shot ones a member consumes. */
export interface MockSwitches {
  /** Current control values (`store.controls`). */
  current(): Readonly<MockControls>;
  /**
   * Takes the one-shot outcome armed for the next started check (precedence 1 of rule V) and resets it.
   * Returns null when nothing is armed. Call it at the terminal moment of a homework check / lesson submission.
   */
  takeNextCheckOutcome(): MockControls["nextCheckOutcome"];
  /** Takes the one-shot generation-time error armed for the next generated participant and resets it. */
  takeNextPlanOutcome(): MockControls["nextPlanOutcome"];
}

/** Sample documents standing in for files the server would generate (PDF reports, lesson handouts). */
export interface MockDocuments {
  /**
   * "Downloads" a generated document: resolves to a local file URI of the bundled sample (through the
   * `materializeDocument` option of the client) — what `downloadStudentReport` / the homework PDFs / the journal
   * export put into `DownloadedFile.uri`. `fileName` is the name the server would send (e.g. `"otchet-ilya.pdf"`).
   */
  download(kind: MockDocumentKind, fileName: string): Promise<string>;
  /**
   * A `mock-sample://` URL of a sample document for the one synchronous URL builder (`planner.getHandoutUrl`);
   * the query is kept so the viewer can tell the requests apart.
   */
  url(kind: MockDocumentKind, query?: Record<string, string | undefined>): string;
}

/** The fields of a lesson its names are rendered from. */
export type LessonTitleSource = Pick<Lesson, "title" | "autoTitle" | "subject" | "startsAt" | "kind">;

/** Server-rendered display texts (94 R1). */
export interface MockTitles {
  /**
   * The title of a lesson as a DTO carries it: an auto-titled LESSON is rebuilt from subject + start in the
   * session language and the device zone (`lessonDisplayTitle`, «Математика, суббота 18:00»); a teacher's own
   * title and every HOMEWORK draft come as stored. Every mock read that returns a lesson title uses it.
   */
  lesson(row: LessonTitleSource): string;
  /** The name beside a day or a time (`lessonNameNearTime`): «Математика» for an auto-titled lesson, else the own title. */
  lessonNearTime(row: LessonTitleSource): string;
  /**
   * `LessonNaming` of a DTO (98 R13): `{ …ctx.titles.naming(lesson), id: … }`. Every member spreads it; nobody fills the
   * three fields by hand.
   */
  naming(row: LessonTitleSource): LessonNaming;
}

export interface MockContext extends MockCore {
  /** Sessions and role checks: `requireUser(roles?)`, `requireStudent()`, `requireStaff()`, `requireDeveloper()`. */
  readonly auth: MockAuth;
  /** Access guards (foreign resource → 404): `student`, `lesson` (led or co-led), `participant`, `ownHomework`, `topic`, … */
  readonly guard: MockGuards;
  /** Read helpers ("joins") with the site's ordering: favorites, focus set, leaders, numbers of a topic, items of a participant, … */
  readonly q: MockQueries;
  /**
   * Rate limits and AI budgets: `enforce(scope)`, `consumeBudget(scope)`, `releaseBudget(scope)`, the personal daily
   * shares `takeStudentAiSlot` / `takeTeacherPlanSlots` (96 R14).
   */
  readonly limits: MockLimiter;
  /** Input helpers: `text`, `ids`, `instant`, `integer`, `oneOf`, `digits`. */
  readonly validate: MockValidation;
  /** The only way to change a number's colour; appends the history event and the journal row. */
  readonly progress: MockProgress;
  /**
   * Notifications: `create`, `list`, `markRead`, lazy reminders and alerts; the bell of a sent solution —
   * `homeworkSubmitted(assignmentId, news)` and `pruneHomeworkSubmitted()`, always after the write (98 R22).
   */
  readonly notify: MockNotifications;
  /** Audit journal: `write({ category, action, actor, text, merge? })`, `throttled(key, cooldownMs, write)`. */
  readonly audit: MockAudit;
  /** Names of lessons rendered by the server: `lesson(row)` (94 R1), `lessonNearTime(row)`, `naming(row)` (98 R13). */
  readonly titles: MockTitles;
  /**
   * The ONLY «may the AI» of a pupil (100 §4.2): `mode(id, "homework" | "lesson")`, `off(id)` for a check, a hand-in and his screens; `hasConsent(id)` for
   * a pick, an edit and the summary. No member reads an answer, nor `settings.aiEnabled` for a pupil. Ask it before the slot of a limit is
   * taken and again when the job runs.
   */
  readonly ai: MockAi;
  /** The only writer of answers about the AI: `record`, `cancel`, `markSent`, `eraseIfDue` (after every result of the AI), `view`, `countsFor`. */
  readonly consent: MockConsent;
  /** The rules of the platform a teacher accepts once, and the legal documents by the settings of now (100 §8). */
  readonly legal: MockLegal;
  /** The lesson whiteboards: per-lesson streams, presence, `forget`, `recheck`, `prune` (93-sync-whiteboard §3.6.5). */
  readonly board: MockBoards;
  /** The lesson video calls: `view` for the DTOs, the rooms, the hooks `close` / `sync` / `removeUser` (96 R6). */
  readonly lessonCalls: MockLessonCalls;
  /** Deferred work on the mock clock: `schedule`, `handle`, `touch`. Timings: `ctx.timings`. */
  readonly jobs: MockJobs;
  /** File metadata: `ref`, `storedRef`, `createFromUpload`, `removeIfUnreferenced`, `resolveForRead`, `lookup`. */
  readonly files: MockFiles;
  /** Sample PDF / HTML documents for the download and handout methods. */
  readonly documents: MockDocuments;
  /** Homework issue (shared by the manual assign and the draft issue) and the deadline mirror. */
  readonly homework: MockHomework;
  /**
   * Lazy finalisation of finished lessons — call `finalizeDue(scope)` before returning lessons — and the presence of a
   * student: `markPresence` (the tab, a hand-in), the silent `notePresence` (the board, the call).
   */
  readonly lessons: MockLessons;
  /**
   * Hand-ins of lesson items: `acceptLessonItemSubmission` (photos and board alike), `failSubmission`, the reopening of a
   * number after «не решил», `toStudentDto` (96 R13).
   */
  readonly submissions: MockLessonSubmissions;
  /** The realtime emitter behind `shell.subscribeRealtime`. Members use `emit`. */
  readonly realtime: MockRealtime;
  /** Publishes the realtime event the site publishes for a mutation (01 §5.3). Shorthand for `realtime.publish`. */
  emit(event: RealtimeEventInput): void;
  /**
   * The site's `announceScheduleChange`: publishes `schedule-changed` (every role) after any change of the
   * open-lesson schedule — create, delete, reschedule, signup, cancel, lead, leaders, join decisions.
   */
  announceScheduleChange(lessonId?: string): void;
  /** Delete cascades bound to the store. */
  readonly cascade: MockCascade;
  /** Demo-screen switches. */
  readonly switches: MockSwitches;
  /** The one timing table of deferred work (check 1 s + 7 s, plan 5 / 6 / 7 s). */
  readonly timings: typeof MOCK_TIMINGS;
  /**
   * The formulas of a text that KaTeX cannot read, as their sources (96 R18); `[]` without the device hook
   * `findBrokenFormulas`. A warning for the developer, never a reason to refuse.
   */
  brokenFormulas(value: string): string[];
  /** Runtime settings of the developer panel (`store.settings`): `aiEnabled`, `maxPhotosPerAssignment`, … */
  settings(): Readonly<SiteSettings>;
  /**
   * Rejects an aborted call the way a cancelled request fails: throws the client-side `network` error when
   * `signal` is aborted. Call it at the start of a method that takes a signal and again before it writes.
   */
  throwIfAborted(signal: AbortSignal | undefined): void;
}

export type CreateMockContextInput = {
  store: MockStore;
  clock: MockClock;
  getLocale: () => Locale;
  /**
   * The bearer token of the request being served: the token a call was issued with while its member runs,
   * otherwise the token the client currently holds.
   */
  getToken: () => string | null;
  /**
   * The token the client holds NOW, whatever call is running — for the realtime stream, which belongs to the
   * device's current session. Default: `getToken`.
   */
  getLiveToken?: () => string | null;
  isOnline: () => boolean;
  /** Turns a bundled sample into a local file URI (device layer); see `MockApiClientOptions.materializeDocument`. */
  materializeDocument: (request: MockDocumentRequest) => Promise<string>;
  /** Device hooks for picked files; see `MockApiClientOptions`. */
  fileHooks?: MockFileHooks;
  /** Draws a framed area of a whiteboard; see `MockApiClientOptions.renderBoardRegion`. */
  renderBoardRegion?: RenderBoardRegion;
  /** Finds formulas KaTeX cannot read; see `MockApiClientOptions.findBrokenFormulas`. */
  findBrokenFormulas?: (value: string) => string[];
};

export function createMockContext(input: CreateMockContextInput): MockContext {
  const { store } = input;
  const core = createCore(store, input.clock, input.getLocale);
  const auth = createAuth(core, input.getToken);
  const q = createQueries(core);
  const guard = createGuards(core, q);
  const limits = createLimiter(core, auth);
  const audit = createAudit(core);
  // The bell of a sent solution rings through the emitter, which is created below and called only later.
  const notify = createNotifications(core, q, { emit: (event) => emit(event) });
  const progress = createProgress(core, q, audit);
  const jobs = createJobs(core);
  const files = createFiles(core, auth, input.fileHooks);
  const ai = createAi(core);
  const legal = createLegal(core);
  const consent = createConsent(core, { q, ai, jobs, emit: (event) => emit(event), sweepLegal: legal.sweep });

  // A stale call (a logout of the previous session) must not close or open the stream of the current one.
  const liveAuth = input.getLiveToken ? createAuth(core, input.getLiveToken) : auth;
  const realtime = createRealtime(core, {
    auth: liveAuth,
    limits,
    isOnline: input.isOnline,
    focusStudentIds: (viewer) => q.focusStudentIds(viewer),
    takeForcedHandshakeError() {
      const forced = store.controls.forceNextError;
      if (!forced || forced.method !== "shell.subscribeRealtime") return null;
      if (forced.error !== "rateLimited" && forced.error !== "serviceUnavailable") return null;
      store.patchControls({ forceNextError: forced.times > 1 ? { ...forced, times: forced.times - 1 } : null });
      return forced.error;
    },
  });
  const emit = (event: RealtimeEventInput) => realtime.publish(event);

  /**
   * Runs a delete cascade and tells the device layer which file rows it removed (`onFileRemoved`), the
   * same way `files.removeIfUnreferenced` does for a single file. A cascade deletes file rows by itself
   * (photos of a deleted homework, files of a deleted topic); without the report the bytes a user picked
   * on this device would stay in the app's storage with no row pointing at them.
   */
  const reportingRemovedFiles = <T>(run: () => T): T => {
    const onFileRemoved = input.fileHooks?.onFileRemoved;
    if (!onFileRemoved) return run();
    const before = store.files.all().map((file) => file.id);
    const result = run();
    for (const id of before) if (!store.files.has(id)) onFileRemoved(id);
    return result;
  };

  const homework = createHomework(core, { q, notify, audit, emit });
  const lessonTitle = (row: LessonTitleSource) => lessonDisplayTitle(row, core.dict().lessonTitle, core.locale(), DEVICE_ZONE);
  const lessonNearTime = (row: LessonTitleSource) => lessonNameNearTime(row, core.dict().lessonTitle, core.locale(), DEVICE_ZONE);
  const titles: MockTitles = {
    lesson: lessonTitle,
    lessonNearTime,
    naming: (row) => ({ title: lessonTitle(row), autoTitle: row.autoTitle, nameNearTime: lessonNearTime(row) }),
  };
  // The closing of a lesson drops its lost checks, which belong to `submissions`, and a student who comes in changes its call: both
  // are created later and called only then.
  const lessons = createLessons(core, {
    q,
    progress,
    audit,
    emit,
    dropLostChecks: (lessonId) => submissions.dropLostChecks({ lessonId }),
    refreshCall: (lessonId) => lessonCalls.refresh(lessonId),
  });
  // The lesson whiteboards (board area, 93-sync-whiteboard §3.6): the stream follows the device's connectivity
  // like the shell stream; a fixture image becomes a local file through the same hook as a generated document.
  const board = createBoards(core, {
    q,
    limits,
    files,
    aiMode: (studentId) => ai.mode(studentId, "lesson"),
    hasAiConsent: (studentId) => ai.hasConsent(studentId),
    isOnline: input.isOnline,
    title: (lesson) => titles.lesson(lesson),
    materializeImage: (sample, mimeType, fileName) => input.materializeDocument({ kind: "boardImage", sample, mimeType, fileName }),
    notify,
    notePresence: lessons.notePresence,
    renderRegion: input.renderBoardRegion,
  });
  // The lesson video calls (lesson-call area, 95-sync-lesson-call §3.5): the Demo data screen drives the call of the
  // user signed in on this device now, whatever request is running.
  const lessonCalls = createLessonCallRooms(core, {
    q,
    audit,
    jobs,
    isOnline: input.isOnline,
    title: (lesson) => titles.lesson(lesson),
    currentUser: () => liveAuth.currentUser(),
    notePresence: lessons.notePresence,
  });
  const switches: MockSwitches = {
    current: () => store.controls,
    takeNextCheckOutcome() {
      const outcome = store.controls.nextCheckOutcome;
      if (outcome) store.patchControls({ nextCheckOutcome: null });
      return outcome;
    },
    takeNextPlanOutcome() {
      const outcome = store.controls.nextPlanOutcome;
      if (outcome) store.patchControls({ nextPlanOutcome: null });
      return outcome;
    },
  };
  const submissions = createSubmissions(core, {
    q,
    limits,
    files,
    audit,
    progress,
    jobs,
    lessons,
    ai,
    settings: () => store.settings,
    takeNextCheckOutcome: () => switches.takeNextCheckOutcome(),
    emit,
  });

  return {
    ...core,
    auth,
    guard,
    q,
    limits,
    validate: validation,
    progress,
    notify,
    audit,
    titles,
    ai,
    consent,
    legal,
    board,
    lessonCalls,
    jobs,
    files,
    documents: {
      download: (kind, fileName) => input.materializeDocument({ kind, ...MOCK_DOCUMENT_SAMPLES[kind], fileName }),
      url: (kind, query) => mockSampleUrl(MOCK_DOCUMENT_SAMPLES[kind].sample, { kind, ...query }),
    },
    homework,
    lessons,
    submissions,
    realtime,
    emit,
    announceScheduleChange: (lessonId) => emit(lessonId ? { kind: "schedule-changed", lessonId } : { kind: "schedule-changed" }),
    cascade: {
      deleteStudent: (studentId) => reportingRemovedFiles(() => cascade.deleteStudent(store, studentId)),
      deleteTeacher: (teacherId, heirId) => reportingRemovedFiles(() => cascade.deleteTeacher(store, teacherId, heirId, core.nowIso())),
      deleteTopic: (topicId) => reportingRemovedFiles(() => cascade.deleteTopic(store, topicId, core.nowIso())),
      deleteNumber: (homeworkNumberId) => reportingRemovedFiles(() => cascade.deleteNumber(store, homeworkNumberId)),
      deleteHomework: (assignmentId) => reportingRemovedFiles(() => cascade.deleteHomeworkAssignment(store, assignmentId)),
      deleteHomeworkCheck: (checkId) => reportingRemovedFiles(() => cascade.deleteHomeworkCheck(store, checkId)),
      deleteLesson: (lessonId) =>
        reportingRemovedFiles(() => {
          cascade.deleteLesson(store, lessonId);
          board.forget(lessonId, "cancelled");
          lessonCalls.close(lessonId);
        }),
      deleteParticipant: (participantId) => reportingRemovedFiles(() => cascade.deleteLessonParticipant(store, participantId)),
      deleteLessonItem: (itemId) => reportingRemovedFiles(() => cascade.deleteLessonItem(store, itemId)),
      deleteLessonSubmission: (submissionId) => reportingRemovedFiles(() => cascade.deleteLessonSubmission(store, submissionId)),
      deleteUserSessions: (userId) => cascade.deleteUserSessions(store, userId),
    },
    switches,
    timings: MOCK_TIMINGS,
    brokenFormulas: input.findBrokenFormulas ?? (() => []),
    settings: () => store.settings,
    throwIfAborted(signal) {
      if (signal?.aborted) throw core.errors.network();
    },
  };
}
