/**
 * Composition root, non-React half: the one place that knows which `ApiClient` implementation the app
 * runs on. Everything else receives `AppServices` through providers and hooks.
 *
 * Today: `MockApiClient` persisted in AsyncStorage, the mock `FileService`, and the device preferences.
 * Later: swap `createMockApiClient` for `createHttpApiClient` here — screens do not change.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AppServices } from '@/api/client';
import { findBrokenFormulas } from '@/components/math/latex-formulas';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/locale';
import { createMockApiClient, type MockApiClient } from '@/mock';
import { renderBoardRegion } from '@/services/board-region';
import { createCallDeviceStore, type CreateCallEngine } from '@/services/call';
import { createDemoCallEngine } from '@/services/call/demo';
import {
  clearFileCache,
  createMockFileService,
  forgetAllLocalFiles,
  forgetLocalFile,
  importLocalFile,
  materialiseMockSample,
  readLocalFileBytes,
} from '@/services/files';
import { isOnline } from '@/services/network';
import { createPreferencesStore, type AppPreferencesStore, type KeyValueStorage } from '@/services/preferences';
import { apiOfSession, createSessionCache, createSessionTokenSlot, filesOfSession, guardApiClient, type SessionCache, type SessionErrorHandlers } from '@/services/session';

/** Language sent with every request (`Accept-Language`); the preferences provider keeps it current. */
let requestLocale: Locale = DEFAULT_LOCALE;

export function setRequestLocale(locale: Locale): void {
  requestLocale = locale;
}

export function getRequestLocale(): Locale {
  return requestLocale;
}

/**
 * Who reacts to `sessionExpired`, to role refusals and to «accept the rules first». The API client is created before React renders,
 * so the session provider registers itself here once it is mounted.
 */
let sessionErrorHandlers: SessionErrorHandlers | null = null;

export function setSessionErrorHandlers(handlers: SessionErrorHandlers | null): void {
  sessionErrorHandlers = handlers;
}

export type AppRuntime = AppServices & {
  preferences: AppPreferencesStore;
  /** Device key-value storage (non-secret): query cache, pending writes, cached user. */
  storage: KeyValueStorage;
  sessionCache: SessionCache;
  /** Installs the bearer token used by every following call; null = signed out. */
  setSessionToken(token: string | null): void;
  /**
   * Bumped whenever the installed token changes. Work started for one session that settles later compares
   * it with the value it captured and leaves the current session alone when they differ (`api` does so for
   * `sessionExpired` / role refusals, `files` for its 401s).
   */
  sessionGeneration(): number;
  /** How many sessions have ended on this run of the app; a rotated token ends none. */
  endedSessions(): number;
  /** The client and the files for the session that is on now: once it is over they send and tell nothing. What the pages have (`useApi`); `api` is nobody's. */
  ofSession(): Pick<AppServices, 'api' | 'files'>;
  /** The engine of a lesson's video call; the only line that knows which one (demo today, LiveKit with the server). */
  createCallEngine: CreateCallEngine;
  /** The mock backend with its controls — present only in mock builds (the "Demo data" screen). */
  mock: MockApiClient | null;
};

let runtime: AppRuntime | null = null;

/** The app's services, created on first use and shared for the lifetime of the JS runtime. */
export function getAppRuntime(): AppRuntime {
  if (runtime) return runtime;

  const storage: KeyValueStorage = AsyncStorage;
  const mock = createMockApiClient({
    storage,
    getLocale: getRequestLocale,
    isOnline,
    // A generated document (report, attendance sheet) becomes a real file in the app cache.
    materializeDocument: (request) =>
      materialiseMockSample(request.sample, { id: `generated-${request.kind}-${request.fileName}`, originalName: request.fileName, mimeType: request.mimeType }),
    // A picked photo / topic file is kept on the device under the id of its new row, so viewers show it.
    onFileUploaded: (file) => {
      void importLocalFile(file.id, { uri: file.uri, mimeType: file.mimeType, originalName: file.originalName, size: file.size }).catch(
        () => undefined,
      );
    },
    onFileRemoved: (fileId) => forgetLocalFile(fileId),
    // Fresh fixtures replaced the dataset (automatic re-seed, discarded snapshot, demo reset): no row points
    // at a picked file or a downloaded copy any more — clean them like the manual reset does.
    onDatasetReplaced: () => {
      forgetAllLocalFiles();
      clearFileCache();
    },
    // The content of a picked file (file:// / content:// on a phone, blob: on web), so the mock refuses a
    // mislabelled upload like the site's `validateUploadedBytes`.
    readUploadBytes: readLocalFileBytes,
    // The developer is warned about a formula KaTeX cannot read (import preview); the check needs KaTeX.
    findBrokenFormulas,
    // «Сдать решение» of the whiteboard: the picture of the framed area (Skia off screen on a phone, a canvas on web).
    renderBoardRegion,
  });

  const callDevice = createCallDeviceStore(storage);

  const tokenSlot = createSessionTokenSlot((token) => mock.setSessionToken(token));
  // The generation in which a file lookup was last refused: "no session", or the rules of the platform first. The file service reports it
  // right after its lookup, or one microtask later (`source` during render): a report whose lookup belongs
  // to an earlier generation concerns a session that is gone and must not touch the current one.
  let fileRefusedIn = -1;

  runtime = {
    // Every call is observed for the two session-level errors (90-addendum-1 A.3 rules 1 – 2), and only an
    // answer about the session installed now counts (a stale request of the previous user is ignored).
    api: guardApiClient(
      mock,
      {
        onSessionExpired: (error) => sessionErrorHandlers?.onSessionExpired(error),
        onRoleRefused: (error) => sessionErrorHandlers?.onRoleRefused?.(error),
        onLegalRequired: (error) => sessionErrorHandlers?.onLegalRequired?.(error),
      },
      { generation: tokenSlot.generation },
    ),
    // A file opened after the session ended is a 401 that signs out, like any API call.
    files: createMockFileService({
      lookup: (fileId) => {
        const access = mock.backend.files.access(fileId);
        if (typeof access === 'string') fileRefusedIn = tokenSlot.generation();
        return access;
      },
      locale: getRequestLocale,
      onSessionExpired: (error) => {
        if (fileRefusedIn === tokenSlot.generation()) sessionErrorHandlers?.onSessionExpired(error);
      },
      onLegalRequired: (error) => {
        if (fileRefusedIn === tokenSlot.generation()) sessionErrorHandlers?.onLegalRequired?.(error);
      },
      ready: () => mock.ready(),
    }),
    preferences: createPreferencesStore(storage),
    storage,
    sessionCache: createSessionCache(storage),
    setSessionToken: (token) => tokenSlot.set(token),
    sessionGeneration: tokenSlot.generation,
    endedSessions: tokenSlot.ended,
    ofSession: () => {
      const { api, files } = getAppRuntime();
      const ended = tokenSlot.ended();
      const isOver = () => tokenSlot.ended() !== ended;
      return { api: apiOfSession(api, isOver), files: filesOfSession(files, isOver) };
    },
    // The other participants are scripted by the mock; LiveKit takes this line together with the server.
    createCallEngine: (lesson) =>
      createDemoCallEngine(lesson, { api: getAppRuntime().api.lessonCalls, backend: mock.backend.lessonCalls, device: callDevice }),
    mock,
  };
  return runtime;
}
