// Composition root and the app-wide hooks.
//
//   <AppProviders>            mounted once by src/app/_layout.tsx
//   useSession()              status, user, signIn / signOut
//   useCurrentUser()          the signed-in user (role trees only)
//   usePreferences()          theme mode, hints, language, app switches + setters
//   useHintsEnabled(), <Hint> render explanatory lines only when hints are on
//   <LessonCallProvider>      the lesson video call, around the navigator (src/app/_layout.tsx)
//   useLessonCall()           the call of the app: open / close / setStage, `live`, `resumable`
//   saveStudentNote(), usePendingStudentNote(), getPendingWrites(), usePendingWrite(), usePendingWriteSending()
export { IS_MOCK_BUILD } from './app-config';
export { AppProviders, type AppProvidersProps } from './app-providers';
export { LessonCallProvider, useLessonCall, type CallLesson, type LessonCallValue } from './call-provider';
export {
  STUDENT_NOTE_WRITE,
  discardStudentNote,
  flushPendingWrites,
  getPendingStudentNote,
  getPendingWrites,
  saveStudentNote,
  usePendingStudentNote,
  usePendingWrite,
  usePendingWriteSending,
  usePendingWritesCount,
  usePendingWritesSummary,
  type PendingWriteContext,
  type StudentNotePayload,
  type StudentNoteResult,
} from './pending-writes';
export { useBellRows, useCheckRecords, useKeptCheckRecords, useNoteAskedNumber } from './check-records';
export { useKeepLessonMoves, useLessonMove, useLessonMoves } from './lesson-moves';
export { markLaunchReady } from './launch-ready';
export { Hint, PreferencesProvider, useHintsEnabled, usePreferences, type PreferencesValue } from './preferences-provider';
export { getQueryClient } from './query';
export { getAppRuntime, type AppRuntime } from './services';
export { SessionProvider, useCurrentUser, useRole, useSession, type SessionStatus, type SessionValue, type SignOutOptions } from './session-provider';
export {
  getDemoBackend,
  getDemoPersonas,
  setLoginPrefill,
  subscribeLoginPrefill,
  takeLoginPrefill,
  type DemoPersona,
  type ForcedError,
  type ForcedPlanOutcome,
  type MockControls,
  type MockDatasetInfo,
  type MockLimiterBucketInfo,
} from './demo';
