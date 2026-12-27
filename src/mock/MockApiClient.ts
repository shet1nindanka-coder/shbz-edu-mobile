/**
 * `MockApiClient` — the in-process implementation of `ApiClient` (docs/spec/90-addendum-5.md Part B,
 * 90-addendum-6). It behaves like the server: one shared store with the dataset of 09 §2, the site's
 * validation, role and ownership rules, the same error codes and localized texts, simulated latency and
 * deferred AI work on the mock clock.
 *
 * Composition root usage:
 *
 * ```ts
 * const api = createMockApiClient({ storage: asyncStorageAdapter, getLocale: () => preferences.locale, isOnline: () => network.online });
 * api.setSessionToken(await secureStore.readToken());         // restore
 * const { token } = await api.shell.login({ login, password }); // sign in …
 * api.setSessionToken(token);                                  // … then install the token, like an HTTP client would
 * ```
 *
 * The client never switches the token by itself: `login` and `changePassword` RETURN a token and the caller
 * installs it with `setSessionToken` (and clears it with `setSessionToken(null)` after `logout`).
 */
import type { ApiClient, ApiMember } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { Locale, NotFoundErrorCode, RealtimeConnectionState } from "@/api/types";
import { DAY_MS, MINUTE_MS } from "@/domain/moscow-time";

import { mockSampleUrl, type MockDocumentRequest } from "./assets";
import { createSystemClock, type MockClock } from "./clock";
import { createMockContext, type MockContext } from "./context";
import { DEFAULT_MOCK_LATENCY, type ForcedError, type MockControlActions, type MockControls } from "./controls";
import { FIXTURES_REVISION, buildFixtures as buildDataset, type BuildFixturesOptions, type ConsentFixtures } from "./fixtures";
import { createBoard } from "./members/board";
import { createCalls } from "./members/calls";
import { createConsentMember } from "./members/consent";
import { createContent } from "./members/content";
import { createDeveloper } from "./members/developer";
import { createDeveloperAccounts } from "./members/developer-accounts";
import { createLessonCalls } from "./members/lesson-calls";
import { createPlanner } from "./members/planner";
import { createShell } from "./members/shell";
import { createStats } from "./members/stats";
import { createStudentHomeworkLesson } from "./members/student-homework-lesson";
import { createStudentStudy } from "./members/student-study";
import { createTeacherStudents } from "./members/teacher-students";
import type { RenderBoardRegion } from "./rules/board";
import type { MockUploadedFile } from "./rules/files";
import { BOARD_SWEEP_REF } from "./rules/jobs";
import { latencyFor } from "./rules/latency";
import { storableArgument } from "./storable-arguments";
import { MockPersistence, createMemoryStorage, type MockStorageAdapter } from "./store/persistence";
import type { MockSnapshot } from "./store/schema";
import { MockStore } from "./store/store";
import { readPickedFileBytes } from "./upload-bytes";

export type MockApiClientOptions = {
  /**
   * Whose answers about the AI the dataset has: `"fixtures"` (default) — every state of 100 §4.1, one pupil each; `"all"` — a parent has allowed
   * the AI for everybody (the site's `demoConsentRow`): the tests of everything that is older than the consents (100 R34).
   */
  consents?: ConsentFixtures;
  /** Where the store is kept between app starts. Default: memory only (lost on restart). */
  storage?: MockStorageAdapter;
  /** Key prefix inside `storage` (default `"shbz-mock"`). */
  storagePrefix?: string;
  /** Changes are coalesced for this long before a save (default 250 ms; tests pass 0). */
  saveDebounceMs?: number;
  /** Language of the current request — the app's interface language. Default `"ru"`. */
  getLocale?: () => Locale;
  /** When it returns false every call rejects with the client-side `network` error (offline mode). Default: always online. */
  isOnline?: () => boolean;
  /**
   * Simulated latency of a fresh dataset: a range, a fixed number of ms, or 0 for none (tests).
   * Default 200..600 ms. Afterwards the demo screen changes it through `controls.set("latency", …)`.
   */
  latency?: number | { minMs: number; maxMs: number };
  /** Source of "now" (default `Date.now`). Ignored when `clock` is given. */
  now?: () => number;
  /** A full clock, e.g. `createManualClock(...)` in tests. */
  clock?: MockClock;
  /** Re-seed at start when the stored dataset is older than this (default 24 h); `null` never re-seeds by age. */
  reseedAfterMs?: number | null;
  /**
   * Device hook for generated documents (PDF reports): copies the bundled sample into the app cache under
   * `fileName` and resolves to its local URI (`materialiseMockSample` of `src/services/files`). Default:
   * resolves to the `mock-sample://<sample>` URL — enough for tests.
   */
  materializeDocument?: (request: MockDocumentRequest) => Promise<string>;
  /**
   * Device hook: the mock created a file row for a file picked in the app (a solution photo, a topic file).
   * Wire it to `importLocalFile(file.id, …)` of `src/services/files` so the mock `FileService` shows the
   * real picture under that id.
   */
  onFileUploaded?: (file: MockUploadedFile) => void;
  /** Device hook: a file row was removed because nothing references it (wire it to `forgetLocalFile`). */
  onFileRemoved?: (fileId: string) => void;
  /**
   * Device hook: the whole dataset was replaced by fresh fixtures — an automatic re-seed (24 h age, another
   * fixtures revision, a dataset "from the future"), a stored dataset that had to be discarded (torn save,
   * unreadable table), nothing stored at all, or a demo reset. No row references a file picked on this
   * device any more: wire it to `forgetAllLocalFiles` + `clearFileCache`, exactly what the manual reset
   * cleans. NOT called when the storage could not be read (the stored dataset and its files are kept).
   */
  onDatasetReplaced?: () => void;
  /**
   * Device hook: the bytes of a picked file, so uploads are checked like the site's `validateUploadedBytes`
   * (declared size, magic bytes of the extension). Resolve to null when the URI cannot be read — the check
   * is then skipped. Default: `readPickedFileBytes` (web `blob:` / `data:` URLs only); on native wire it to
   * expo-file-system (`new File(uri).bytes()`). `null` turns the byte check off.
   */
  readUploadBytes?: ((uri: string) => Promise<Uint8Array | null>) | null;
  /**
   * Device hook: draws a framed area of a whiteboard for «Сдать решение» — Skia off screen on a phone, canvas on web
   * (95-sync-whiteboard A1.5) — and resolves to a local PNG, or to null when it could not be drawn. Default: none, the
   * mock then hands in a bundled sample (tests).
   */
  renderBoardRegion?: RenderBoardRegion;
  /**
   * Device hook: the formulas of a text that KaTeX cannot read, as their sources (96 R18) — `src/mock` imports no
   * component, and the check needs KaTeX. Wire it to `findBrokenFormulas` of `@/components/math`. Default: `() => []`.
   */
  findBrokenFormulas?: (value: string) => string[];
  /**
   * Notifies the client that ANOTHER writer changed `key` in the same storage (web: a second browser tab of
   * the demo over one `localStorage`). The client then reloads the stored dataset before its next call
   * instead of overwriting the other writer's tables with its stale copy. Returns an unsubscribe function.
   * Default: the browser's `storage` event when there is one; `null` turns it off. A phone has a single
   * JS runtime, so it has no other writer.
   */
  watchExternalWrites?: ((onWrite: (key: string) => void) => () => void) | null;
};

/** The browser's `storage` event (fired in every OTHER tab of the origin that shares the `localStorage`). */
function browserStorageWatcher(): MockApiClientOptions["watchExternalWrites"] {
  const target = (globalThis as { window?: { addEventListener?: unknown; removeEventListener?: unknown; localStorage?: unknown } }).window;
  if (!target || typeof target.addEventListener !== "function" || typeof target.removeEventListener !== "function" || !target.localStorage) return null;
  const win = target as unknown as {
    addEventListener(type: "storage", listener: (event: { key: string | null }) => void): void;
    removeEventListener(type: "storage", listener: (event: { key: string | null }) => void): void;
  };
  return (onWrite) => {
    const listener = (event: { key: string | null }) => {
      if (typeof event.key === "string") onWrite(event.key);
    };
    win.addEventListener("storage", listener);
    return () => win.removeEventListener("storage", listener);
  };
}

export interface MockApiClient extends ApiClient {
  /** Resolves when the store has been loaded (or seeded). Every method waits for it, so awaiting is optional. */
  ready(): Promise<void>;
  /** Installs the bearer token every following call is made with; `null` = signed out. */
  setSessionToken(token: string | null): void;
  getSessionToken(): string | null;
  /**
   * Mock controls — the actions of the "Demo data" screen. Not part of `ApiClient`. Use them after `ready()`
   * has resolved: a change made while the stored dataset is still loading is replaced by it.
   */
  readonly controls: MockControlActions;
  /** Current state of the realtime stream (demo screen). */
  realtimeState(): RealtimeConnectionState;
  /** Waits until every pending save reached the storage adapter (tests; app going to background). */
  flush(): Promise<void>;
  /** Closes the realtime stream, the whiteboards and the calls, and cancels their timers. */
  dispose(): void;
  /**
   * The shared backend context — for the mock `FileService` (`lookup: api.backend.files.lookup`) and for
   * tests. Screens never touch it. It reads the persisted dataset once `ready()` has resolved.
   */
  readonly backend: MockContext;
}

const FIXTURE_SOON_LESSON_ID = "les_dasha_soon";

/** 404 code of `forceNextError: "notFound"`, per member (the entity that member's methods most often address). */
const MEMBER_NOT_FOUND: Record<ApiMember, NotFoundErrorCode> = {
  shell: "numberNotFound",
  studentStudy: "numberNotFound",
  studentWork: "homeworkNotFound",
  teacherStudents: "studentNotFound",
  accounts: "teacherNotFound",
  planner: "lessonNotFound",
  calls: "studentNotFound",
  stats: "studentNotFound",
  content: "topicNotFound",
  developer: "topicNotFound",
  board: "lessonNotFound",
  lessonCalls: "lessonNotFound",
  consent: "studentNotFound",
};

/** Methods whose 404 differs from their member's default. */
const METHOD_NOT_FOUND: Record<string, NotFoundErrorCode> = {
  "studentWork.deleteHomeworkPhoto": "photoNotFound",
  "studentWork.getLiveLesson": "lessonNotFound",
  "studentWork.joinLesson": "lessonNotFound",
  "studentWork.submitLessonItem": "itemNotFound",
  "studentWork.getLiveLessonState": "lessonNotFound",
  "teacherStudents.issueHomework": "studentOrNumberNotFound",
  "teacherStudents.cancelHomework": "homeworkNotFound",
  "teacherStudents.setNumberStatus": "studentOrNumberNotFound",
  "teacherStudents.setNumberDeadlines": "studentOrNumberNotFound",
  "teacherStudents.getProgressHistory": "historyNotFound",
  "studentStudy.signUpForLesson": "lessonNotFound",
  "studentStudy.cancelLessonSignup": "lessonNotFound",
  "studentStudy.requestToJoinLesson": "lessonNotFound",
  "studentStudy.withdrawJoinRequest": "lessonNotFound",
  "studentWork.downloadHomeworkPdf": "homeworkNotFound",
  "teacherStudents.requestHomeworkAiEdit": "homeworkNotFound",
  "teacherStudents.getHomeworkAiEdit": "homeworkNotFound",
  "teacherStudents.downloadHomeworkPdf": "homeworkNotFound",
  "accounts.listAccounts": "studentNotFound",
  "planner.getLessonNewForm": "studentNotFound",
  "planner.getLessonTargets": "studentNotFound",
  "planner.createLesson": "studentNotFound",
  "planner.saveLessonItems": "participantNotFound",
  "planner.regenerateParticipant": "participantNotFound",
  "planner.setItemResult": "itemNotFound",
  "planner.getHomeworkPlanNewForm": "studentNotFound",
  "planner.createHomeworkPlan": "studentNotFound",
  "planner.getHomeworkPlanBoard": "draftNotFound",
  "planner.getHomeworkPlanStatus": "draftNotFound",
  "planner.issueHomeworkPlan": "draftNotFound",
  "planner.deleteHomeworkPlan": "draftNotFound",
  "planner.setAttendance": "participantNotFound",
  "planner.decideJoinRequest": "joinRequestNotFound",
  "content.getNumber": "numberNotFound",
  "content.saveCondition": "numberNotFound",
  "content.deleteCondition": "numberNotFound",
  "content.saveAnswer": "numberNotFound",
  "content.deleteAnswer": "numberNotFound",
  "board.readImage": "boardImageNotFound",
  "board.submitRegion": "itemNotFound",
};

/** The methods that are NOT promises and therefore are not wrapped. */
const SYNC_METHODS = new Set(["shell.subscribeRealtime", "planner.getHandoutUrl", "board.subscribe"]);

/** One `server.error` journal row per method at most every 5 minutes (site `lib/audit-server-errors.ts`). */
const SERVER_ERROR_COOLDOWN_MS = 5 * MINUTE_MS;

/**
 * The error text of a `server.error` row [DECISION, 93-sync-developer §3.3.5: the site's sanitizer is not ported]:
 * the error's name and the last line of its message, at most 200 characters — never the call's arguments.
 */
function serverErrorText(error: unknown): string {
  if (!(error instanceof Error)) return "Error";
  const lines = error.message.split("\n").map((line) => line.trim()).filter(Boolean);
  const last = lines[lines.length - 1];
  const text = last ? `${error.name}: ${last}` : error.name;
  return text.length > 200 ? `${text.slice(0, 199)}…` : text;
}

function resolveLatency(option: MockApiClientOptions["latency"]): { minMs: number; maxMs: number } {
  if (option === undefined) return { ...DEFAULT_MOCK_LATENCY };
  if (typeof option === "number") return { minMs: Math.max(0, option), maxMs: Math.max(0, option) };
  return { minMs: Math.max(0, option.minMs), maxMs: Math.max(option.minMs, option.maxMs) };
}

export function createMockApiClient(options: MockApiClientOptions = {}): MockApiClient {
  const clock = options.clock ?? createSystemClock(options.now);
  const getLocale = options.getLocale ?? (() => "ru" as const);
  const isOnline = options.isOnline ?? (() => true);
  const defaultLatency = resolveLatency(options.latency);
  const buildFixtures = (t0: number, seed: BuildFixturesOptions) => buildDataset(t0, { ...seed, consents: options.consents });
  const reseedAfterMs = options.reseedAfterMs === undefined ? DAY_MS : options.reseedAfterMs;
  // Demo-control changes not saved yet: replayed onto the other writer's data when a save finds that data
  // newer (web tabs), so the change survives while the stale rest of this copy does not.
  type UnsavedControl = { no: number; apply: () => void };
  let unsavedControls: UnsavedControl[] = [];
  let controlNo = 0;
  const persistence = new MockPersistence(options.storage ?? createMemoryStorage(), {
    prefix: options.storagePrefix,
    debounceMs: options.saveDebounceMs ?? 250,
    hooks: {
      onExternalSave: () => onExternalSave(),
      saveStarted: () => controlNo,
      onSaved: (mark) => {
        unsavedControls = unsavedControls.filter((control) => control.no > mark);
      },
    },
  });

  let token: string | null = null;
  /**
   * The token of the call whose member is running right now (its synchronous part, see `wrap`), or null
   * outside a call. A call is authorised by the token it was ISSUED with, as an HTTP request carries the
   * bearer header it was sent with: a sign-out and another sign-in during its latency must not make it act
   * for the next user.
   */
  let callScope: { token: string | null } | null = null;
  let callCounter = 0;

  // The store starts with a fresh dataset so that `backend` is usable synchronously; `ready` then replaces
  // it with the persisted one when there is a usable snapshot.
  const store = new MockStore(buildFixtures(clock.now(), { latency: defaultLatency }));
  const materializeDocument = options.materializeDocument ?? (async (request: MockDocumentRequest) => mockSampleUrl(request.sample));
  const ctx = createMockContext({
    store,
    clock,
    getLocale,
    getToken: () => (callScope ? callScope.token : token),
    // The realtime stream follows the token installed now (it is the device's connection, not a request).
    getLiveToken: () => token,
    isOnline,
    materializeDocument,
    fileHooks: {
      onFileUploaded: options.onFileUploaded,
      onFileRemoved: options.onFileRemoved,
      readBytes: options.readUploadBytes === null ? undefined : (options.readUploadBytes ?? readPickedFileBytes),
    },
    renderBoardRegion: options.renderBoardRegion,
    findBrokenFormulas: options.findBrokenFormulas,
  });

  /** New T0 and every fixture; sessions of users that still exist survive, so a tester stays signed in. */
  const reseed = (generation: number, autoReseed: boolean): void => {
    const now = clock.now();
    const sessions = store.sessions.filter((session) => new Date(session.expiresAt).getTime() > now);
    const snapshot: MockSnapshot = buildFixtures(now, { generation, latency: defaultLatency, autoReseed });
    const userIds = new Set(snapshot.tables.users.map((user) => user.id));
    snapshot.tables.sessions = sessions.filter((session) => userIds.has(session.userId));
    // The surviving sessions (and the device-side copies of uploaded files, keyed by id) still hold ids
    // from the old counter: restarting it at the fixture value would hand out `ses_m1`… again.
    snapshot.meta.idCounter = Math.max(snapshot.meta.idCounter, store.meta.idCounter);
    store.restore(snapshot);
    ctx.notify.resetThrottles();
    ctx.audit.resetThrottle();
    // The streams of the previous dataset's boards and its calls end (their lessons are gone or re-seeded).
    ctx.board.dispose();
    ctx.lessonCalls.dispose();
    datasetReplaced();
  };

  /** Every file row is gone: the device-side copies of picked files go too (see `onDatasetReplaced`). */
  const datasetReplaced = (): void => {
    try {
      options.onDatasetReplaced?.();
    } catch {
      // A cleanup failure never blocks the dataset.
    }
  };

  /** Fresh fixtures in place of a stored dataset that cannot be used; its id counter survives when known. */
  const seedFresh = (storedCounter: unknown): void => {
    const fresh = buildFixtures(clock.now(), { latency: defaultLatency });
    if (typeof storedCounter === "number" && Number.isSafeInteger(storedCounter)) fresh.meta.idCounter = Math.max(fresh.meta.idCounter, storedCounter);
    store.restore(fresh);
    datasetReplaced();
  };

  const load = async (): Promise<void> => {
    const result = await persistence.load();
    switch (result.kind) {
      case "snapshot": {
        const { snapshot } = result;
        try {
          store.restore(snapshot);
          // Loading is not a change: nothing to write back.
          store.takeDirty();
          const age = clock.now() - store.meta.t0;
          const stale = reseedAfterMs !== null && store.meta.autoReseed && age > reseedAfterMs;
          // A dataset "from the future" (the device clock went back) or seeded from other fixtures is as
          // unusable as an old one.
          if (stale || age < 0 || store.meta.fixtures !== FIXTURES_REVISION) reseed(store.meta.generation + 1, store.meta.autoReseed);
        } catch {
          // A snapshot that violates the schema (e.g. written by a buggy build) is discarded. Its id counter
          // is kept when readable, so ids handed out before (device-side file copies) never repeat.
          seedFresh((snapshot.meta as { idCounter?: unknown } | undefined)?.idCounter);
        }
        break;
      }
      case "discarded":
        // A torn save, another store version, a table that does not parse: re-seeded like a broken
        // snapshot, keeping the stored id counter when the manifest still had one.
        seedFresh(result.idCounter);
        break;
      case "empty":
        // Nothing stored: the store already holds fresh fixtures. Copies a previous install / cleared
        // dataset left on the device would otherwise reappear under the restarted ids.
        datasetReplaced();
        break;
      case "failed": {
        // The storage could not be read: the stored dataset may be intact at the next start, so this run
        // works on fixtures in memory and never writes over it (saves stay suspended until a demo reset).
        // Its ids must not collide with ids of the stored dataset (device-side file copies are keyed by
        // id), whose counter is unknown: start this run's counter far above any realistic one.
        store.patchMeta({ idCounter: Math.max(store.meta.idCounter, Math.floor(clock.now() / 1000)) });
        store.takeDirty();
        break;
      }
    }
    startBoardSweep();
    persistence.schedule(store);
  };

  /**
   * The whiteboard lifecycle at start (93-sync-whiteboard §3.6.4): boards whose window ended while the app was
   * closed are pruned once the dataset is loaded, and the recurring `boardSweep` job (every 10 mock minutes)
   * is armed when the stored dataset has none.
   */
  function startBoardSweep(): void {
    try {
      ctx.board.prune();
      if (ctx.jobs.pending(BOARD_SWEEP_REF, "boardSweep").length === 0) ctx.jobs.schedule("boardSweep", BOARD_SWEEP_REF, ctx.timings.boardSweepMs);
    } catch {
      // The sweep is housekeeping: it never blocks the dataset.
    }
  }
  ctx.jobs.handle("boardSweep", () => {
    ctx.board.prune();
    ctx.jobs.schedule("boardSweep", BOARD_SWEEP_REF, ctx.timings.boardSweepMs);
  });

  const ready = load();

  // ───────────────────────────── another writer of the same storage (web tabs) ─────────────────────────────

  // Only a real device storage can have another writer; the in-memory default never does.
  const watch = options.watchExternalWrites === undefined ? (options.storage ? browserStorageWatcher() : null) : options.watchExternalWrites;
  let externalWrite = false;
  let syncing: Promise<void> | null = null;
  const unwatch = watch
    ? watch((key) => {
        // The manifest is written last by a save: its change means the other writer finished one.
        if (key === persistence.manifestStorageKey) externalWrite = true;
      })
    : null;

  /**
   * Replaces the in-memory dataset with what the other writer stored, so the next save starts from its
   * rows (and its save number) instead of writing whole stale tables over them. A change of this client
   * that was not saved yet is dropped: the two writers edited at the same moment and the stored one wins.
   */
  const syncExternalWrites = (): Promise<void> | null => {
    if (syncing) return syncing;
    if (!externalWrite) return null;
    syncing = (async () => {
      try {
        await persistence.settled();
        externalWrite = false;
        const result = await persistence.load({ suspendOnFailure: false });
        // Anything but a snapshot: the other writer is in the middle of its next save (its manifest event
        // marks us again), or the read failed (saves stay suspended; the own copy stays in memory).
        if (result.kind !== "snapshot") return;
        const { snapshot } = result;
        const previous = store.snapshot();
        try {
          store.restore(snapshot);
          store.takeDirty();
          persistence.discardPending();
        } catch {
          // Rows this build cannot accept: keep the own copy (it is saved with the next change).
          store.restore(previous);
          return;
        }
        // Demo controls changed here but not saved yet are applied again on top of the stored data.
        for (const control of unsavedControls) control.apply();
        persistence.schedule(store);
      } finally {
        syncing = null;
      }
    })();
    return syncing;
  };

  /**
   * A save found the stored manifest written by another writer after this copy was loaded or saved (its
   * storage event is late, missed, or the change came from outside an API call: a demo control, the
   * debounced save of an earlier call). Reload instead of writing the stale copy over it.
   */
  function onExternalSave(): void {
    externalWrite = true;
    void syncExternalWrites()?.catch(() => undefined);
  }

  // ───────────────────────────── forced errors (demo screen) ─────────────────────────────

  const takeForcedError = (method: string): ForcedError | null => {
    const forced = store.controls.forceNextError;
    if (!forced || forced.times < 1) return null;
    if (forced.method !== "*" && forced.method !== method) return null;
    store.patchControls({ forceNextError: forced.times > 1 ? { ...forced, times: forced.times - 1 } : null });
    return forced.error;
  };

  const forcedErrorFor = (member: ApiMember, method: string, error: ForcedError): ApiError => {
    switch (error) {
      case "sessionExpired":
        return ctx.errors.sessionExpired();
      case "unauthorized":
        return ctx.errors.unauthorized();
      case "legalRequired":
        return ctx.errors.legalRequired();
      case "notFound":
        return ctx.errors.notFound(METHOD_NOT_FOUND[method] ?? MEMBER_NOT_FOUND[member]);
      case "rateLimited":
        return ctx.errors.rateLimited(30);
      case "serviceUnavailable":
        // A failure of the limiter store during sign-in is the site's `database` error.
        if (method === "shell.login") return ctx.errors.make({ status: 503, code: "database", message: (dict) => dict.login.errors.database });
        return ctx.errors.serviceUnavailable();
      case "pdfBusy":
        return ctx.errors.pdfBusy();
      case "network":
        return ctx.errors.network();
    }
  };

  // ───────────────────────────── the wrapper around every async method ─────────────────────────────

  /**
   * A method failed with something that is not an `ApiError` — a bug, the server's uncaught exception: the
   * journal gets a `server.error` row (section «Ошибки сервера»), at most one per method every 5 minutes with
   * the swallowed repeats counted in `meta.suppressed` (93-sync-developer §3.3.5). Never throws.
   */
  const recordServerError = (method: string, issuedWith: string | null, error: unknown): void => {
    try {
      ctx.audit.throttled(`server.error:${method}`, SERVER_ERROR_COOLDOWN_MS, (suppressed) => {
        const actor = runAs(issuedWith, () => ctx.auth.currentUser());
        ctx.audit.write({
          category: "DATA",
          action: "server.error",
          outcome: "failed",
          actor,
          targetType: "Event",
          targetId: method,
          text: { key: "server.error", params: { title: method, event: method } },
          error: serverErrorText(error),
          meta: { event: method, suppressed },
        });
      });
    } catch {
      // The error journal must not produce new errors.
    }
  };

  /**
   * Runs `run` as a request carrying `issuedWith`. The scope covers the synchronous part of the member —
   * every member resolves its user (`ctx.auth.require…`) before its first await, so later awaits never
   * read another call's token. Calls overlap; the previous scope is restored, never cleared.
   */
  const runAs = <T>(issuedWith: string | null, run: () => T): T => {
    const previous = callScope;
    callScope = { token: issuedWith };
    try {
      return run();
    } finally {
      callScope = previous;
    }
  };

  const wrap = <A extends unknown[], R>(member: ApiMember, name: string, method: (...args: A) => Promise<R>) => {
    const fullName = `${member}.${name}`;
    return async (...args: A): Promise<R> => {
      // Captured when the call is issued, before the store load and the latency: what an HTTP client puts
      // into the request. A session deleted meanwhile (logout, password change) answers 401 sessionExpired.
      const issuedWith = token;
      await ready;
      callCounter += 1;
      // A method never resolves synchronously, even with zero latency.
      await clock.sleep(latencyFor(callCounter, store.controls.latency));
      const sync = syncExternalWrites();
      if (sync) await sync.catch(() => undefined);
      try {
        if (!isOnline()) throw ctx.errors.network();
        // Forced errors are consumed before any store access, so the store does not change.
        const forced = takeForcedError(fullName);
        if (forced) throw forcedErrorFor(member, fullName, forced);
        // Lazy transitions: checks and plan generations that became due are applied inside this call.
        ctx.jobs.runDue();
        // The nightly sweep of the server, on the first call of a Moscow day (100 §4.3).
        ctx.consent.sweepDaily();
        const cleaned = args.map((argument) => storableArgument(argument)) as A;
        return await runAs(issuedWith, () => method(...cleaned));
      } catch (error) {
        if (!(error instanceof ApiError)) recordServerError(fullName, issuedWith, error);
        throw error;
      } finally {
        persistence.schedule(store);
      }
    };
  };

  const wrapMember = <M extends ApiMember>(member: M, implementation: ApiClient[M]): ApiClient[M] => {
    const wrapped: Record<string, unknown> = {};
    for (const [name, method] of Object.entries(implementation as unknown as Record<string, unknown>)) {
      if (typeof method !== "function") continue;
      const bound = method.bind(implementation) as (...args: unknown[]) => Promise<unknown>;
      wrapped[name] = SYNC_METHODS.has(`${member}.${name}`) ? bound : wrap(member, name, bound);
    }
    return wrapped as unknown as ApiClient[M];
  };

  const members: ApiClient = {
    shell: wrapMember("shell", createShell(ctx)),
    studentStudy: wrapMember("studentStudy", createStudentStudy(ctx)),
    studentWork: wrapMember("studentWork", createStudentHomeworkLesson(ctx)),
    teacherStudents: wrapMember("teacherStudents", createTeacherStudents(ctx)),
    accounts: wrapMember("accounts", createDeveloperAccounts(ctx)),
    planner: wrapMember("planner", createPlanner(ctx)),
    calls: wrapMember("calls", createCalls(ctx)),
    stats: wrapMember("stats", createStats(ctx)),
    content: wrapMember("content", createContent(ctx)),
    developer: wrapMember("developer", createDeveloper(ctx)),
    board: wrapMember("board", createBoard(ctx)),
    lessonCalls: wrapMember("lessonCalls", createLessonCalls(ctx)),
    consent: wrapMember("consent", createConsentMember(ctx)),
  };

  // ───────────────────────────── mock controls ─────────────────────────────

  /**
   * Applies a demo-control change now (the Demo data screen reads it back at once) and keeps it until it is
   * saved: when another tab saved in the meantime, this copy is reloaded first and the change re-applied,
   * so the stale copy (older id counter, save number, rows) is never written over that tab's data.
   */
  const applyControl = (apply: () => void): void => {
    apply();
    controlNo += 1;
    unsavedControls.push({ no: controlNo, apply });
    // The save itself notices a newer stored manifest (`onExternalSave`) and reloads instead of writing.
    persistence.schedule(store);
  };

  /** Saves everything, including what a reload from another writer's save re-applied. */
  const flushAll = async (): Promise<void> => {
    await ready;
    // Bounded: every round either saves or reloads what another writer stored.
    for (let round = 0; round < 4; round += 1) {
      persistence.schedule(store);
      await persistence.flush();
      const pending = syncing;
      if (!pending) return;
      await pending.catch(() => undefined);
    }
    persistence.schedule(store);
    await persistence.flush();
  };

  const rearm = (): void => {
    const lesson = store.lessons.get(FIXTURE_SOON_LESSON_ID);
    if (!lesson) return;
    const now = ctx.nowIso();
    store.transaction(() => {
      store.lessons.update(lesson.id, {
        // 10 minutes ahead: waiting → entry (opens 5 min before) → live, all while watching.
        startsAt: new Date(ctx.now() + 10 * MINUTE_MS).toISOString(),
        finishedAt: null,
        startedAt: null,
        status: "PLANNED",
        updatedAt: now,
      });
      for (const participant of store.participants.by("lessonId", lesson.id)) {
        store.participants.update(participant.id, { joinedAt: null, attendance: "UNKNOWN", callRemovedAt: null, updatedAt: now });
        for (const item of store.lessonItems.by("participantId", participant.id)) {
          for (const submission of store.submissions.by("itemId", item.id)) ctx.cascade.deleteLessonSubmission(submission.id);
          store.lessonItems.update(item.id, { result: null });
        }
      }
    });
    // The lesson has another time: its board and its call hear about it like after «Перенести».
    ctx.board.forget(lesson.id, "moved");
    ctx.lessonCalls.sync(lesson.id);
    for (const participant of store.participants.by("lessonId", lesson.id)) {
      ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });
    }
  };

  const controls: MockControlActions = {
    get: () => JSON.parse(JSON.stringify(store.controls)) as MockControls,
    set(key, value) {
      applyControl(() => store.patchControls({ [key]: value } as Partial<MockControls>));
    },
    async resetDemoData() {
      await ready;
      // An explicit reset replaces whatever is stored, even a dataset this run could not read.
      persistence.resumeSaves();
      applyControl(() => {
        reseed(store.meta.generation + 1, store.meta.autoReseed);
        ctx.realtime.sessionChanged();
      });
      await flushAll();
    },
    clearLimiters() {
      applyControl(() => ctx.limits.clear());
    },
    exhaust(scope, identifier, rule) {
      applyControl(() => ctx.limits.exhaust(scope, identifier, rule));
    },
    rearmSoonLesson() {
      if (!store.lessons.has(FIXTURE_SOON_LESSON_ID)) return;
      applyControl(rearm);
    },
    callEvent(event) {
      const done = ctx.lessonCalls.emulate(event);
      // «Удалён» leaves a row behind (`callRemovedAt`); no control changed, so the store is only saved.
      if (done) persistence.schedule(store);
      return done;
    },
    answerAsParent(studentId, answer, answerOptions) {
      const result = ctx.consent.answerAsParent(studentId, answer, answerOptions);
      persistence.schedule(store);
      return result;
    },
    parentCanWithdraw: (studentId) => ctx.consent.canParentWithdraw(studentId),
    consentRow: (studentId) => ctx.consent.tableRow(studentId),
    consentWeekLater(studentId) {
      ctx.consent.sweep(ctx.now() + 7 * DAY_MS, studentId);
      persistence.schedule(store);
    },
    forgetAcceptedTerms() {
      const user = runAs(token, () => ctx.auth.currentUser());
      if (!user) return;
      ctx.legal.forget(user.id);
      persistence.schedule(store);
    },
    listLimiters: () => ctx.limits.list(),
    datasetInfo: () => ({
      t0: new Date(store.meta.t0).toISOString(),
      ageMs: Math.max(0, clock.now() - store.meta.t0),
      generation: store.meta.generation,
      autoReseed: store.meta.autoReseed,
      storageReadFailed: persistence.suspended,
    }),
    setAutoReseed(enabled) {
      applyControl(() => store.patchMeta({ autoReseed: enabled }));
    },
  };

  return {
    ...members,
    ready: () => ready,
    setSessionToken(next) {
      const value = typeof next === "string" && next ? next : null;
      if (value === token) return;
      token = value;
      // The stream belongs to the signed-in user: close it on sign-out, reopen it for the new session.
      void ready.then(() => ctx.realtime.sessionChanged());
    },
    getSessionToken: () => token,
    controls,
    realtimeState: () => ctx.realtime.state(),
    flush: flushAll,
    dispose() {
      unwatch?.();
      ctx.realtime.dispose();
      ctx.board.dispose();
      ctx.lessonCalls.dispose();
      ctx.consent.dispose();
    },
    backend: ctx,
  };
}
