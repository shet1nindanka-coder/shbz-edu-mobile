// Composition root and the app-wide hooks.
//
//   <AppProviders>            mounted once by src/app/_layout.tsx
//   useSession()              status, user, signIn / signOut
//   useCurrentUser()          the signed-in user (role trees only)
//   usePreferences()          theme mode, hints, language, app switches + setters
//   useHintsEnabled(), <Hint> render explanatory lines only when hints are on
//   <LessonCallProvider>      the lesson video call, around the navigator (src/app/_layout.tsx)
//   useLessonCall()           the call of the app: open / close / setStage, `live`, `resumable`
//   useLessonRecord(homeworkNumberId)   what the last lesson has said of a hand-in, after it is over
//   useUnsentPhotos(place), useUnsentHomeworks(), unsentPhotos   the shots of a student the server has not got yet
//   saveStudentProfile(), usePendingStudentProfile()   the teacher's note about a student, by the same queue
//   saveStudentNote(), keepStudentNote() / releaseStudentNote() (one that is still being written), usePendingStudentNote(), getPendingWrites(),
//   usePendingWrite(), usePendingWriteSending()
export { IS_MOCK_BUILD } from './app-config';
export { AppProviders, type AppProvidersProps } from './app-providers';
export { LessonCallProvider, useLessonCall, type CallLesson, type LessonCallValue } from './call-provider';
export {
  STUDENT_NOTE_WRITE,
  STUDENT_PROFILE_WRITE,
  discardStudentNote,
  discardStudentProfile,
  flushPendingWrites,
  getPendingStudentNote,
  getPendingStudentProfile,
  getPendingWrites,
  keepStudentNote,
  releaseStudentNote,
  saveStudentNote,
  saveStudentProfile,
  usePendingStudentNote,
  usePendingStudentProfile,
  usePendingWrite,
  usePendingWriteSending,
  usePendingWritesCount,
  usePendingWritesSummary,
  type PendingWriteContext,
  type StudentNotePayload,
  type StudentNoteResult,
  type StudentProfilePayload,
} from './pending-writes';
export { useBellRows, useCheckRecords, useKeptCheckRecords, useNoteAskedNumber, useReadCheckRecords } from './check-records';
export { clearUnsentPhotos, unsentPhotos, useUnsentHomeworks, useUnsentOfLesson, useUnsentPhotos, useUnsentPhotosCount } from './unsent-photos';
export { useLessonRecord, useLessonRecords, type LessonRecord } from './lesson-records';
export { useKeepLessonMoves, useLessonMove, useLessonMoves } from './lesson-moves';
export { markLaunchReady } from './launch-ready';
export { Hint, PreferencesProvider, useHintsEnabled, usePreferences, type PreferencesValue } from './preferences-provider';
export { getQueryClient } from './query';
export { getAppRuntime, type AppRuntime } from './services';
export { SessionProvider, useCurrentUser, useOpenRole, useRole, useSession, useViewerRole, type SessionStatus, type SessionValue, type SignOutOptions } from './session-provider';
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
