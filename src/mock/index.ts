/**
 * The mock backend: `createMockApiClient(options)` returns an `ApiClient` that runs entirely in the app.
 * Pure TypeScript — no React, no React Native — so it is testable with `tsx --test`.
 *
 * Only the composition root (and the mock `FileService`) import this module; screens receive the client
 * through `ApiProvider` and never know which implementation they talk to.
 */
export { createMockApiClient } from "./MockApiClient";
export type { MockApiClient, MockApiClientOptions } from "./MockApiClient";

export { MOCK_DOCUMENT_SAMPLES, MOCK_FILE_SAMPLES, MOCK_PHOTO_SAMPLES, MOCK_SAMPLE_SCHEME, isMockFileSample, mockSampleUrl, parseMockSampleUrl } from "./assets";
export type { MockDocumentKind, MockDocumentRequest, MockFileSample } from "./assets";

export { createManualClock, createSystemClock } from "./clock";
export type { ManualMockClock, MockClock, MockTimer } from "./clock";

export {
  AVAILABILITY_OUTCOMES,
  CALL_JOIN_OUTCOMES,
  DEFAULT_MOCK_LATENCY,
  FORCED_ERRORS,
  MOCK_CALL_EVENTS,
  MOCK_CLIENT_IP,
  PINNED_LOGIN,
  PINNED_PASSWORD_USER_ID,
  PINNED_REALTIME_USER_ID,
  TELEGRAM_OUTCOMES,
  VIDEO_SERVER_STATES,
  defaultMockControls,
} from "./controls";
export type {
  AvailabilityOutcome,
  CallJoinOutcome,
  ForcedError,
  ForcedPlanOutcome,
  LimiterPin,
  MockCallEvent,
  MockControlActions,
  MockControls,
  MockDatasetInfo,
  MockLimiterBucketInfo,
  MockLimiterScope,
  TelegramOutcome,
  VideoServerState,
} from "./controls";

export { createMockContext } from "./context";
export type { MockCascade, MockContext, MockDocuments, MockSwitches, MockTitles } from "./context";

export { DEMO_PASSWORDS, DEMO_PERSONAS, FIXTURES_REVISION, MOCK_COVERAGE, TOPIC, USER, buildFixtures, numberId } from "./fixtures";
export type { BuildFixturesOptions, DemoPersona, MockCoverageRow, MockStateKind } from "./fixtures";

export { DEFAULT_STORAGE_PREFIX, MOCK_STORE_VERSION, MockConstraintError, MockPersistence, MockStore, createMemoryStorage } from "./store";
export type {
  LimiterBucket,
  MockAvailabilityCheck,
  MockBoard,
  MockBoardItem,
  MockBoardPdf,
  MockJob,
  MockJobKind,
  MockMonitor,
  MockPlanScript,
  MockPlanScriptOutcome,
  MockRowScript,
  MockRowScriptOutcome,
  MockSnapshot,
  MockStorageAdapter,
  MockStoredFile,
  MockTableName,
  MockTableRows,
  MockUser,
  ScriptedResult,
} from "./store";

export { MOCK_TIMINGS, retryAfterSeconds, shouldReceiveRealtimeEvent } from "./rules";
export type {
  AuditInput,
  AuditMerge,
  CreateNotificationInput,
  FailInit,
  IssueHomeworkInput,
  IssueHomeworkResult,
  MessageSelector,
  MockErrors,
  MockBoardRegionRequest,
  MockBoards,
  MockFileInfo,
  MockLessonCalls,
  MockLessonSubmissions,
  MockUploadedFile,
  ProgressWriteInput,
  ProgressWriteResult,
  RateLimitResult,
  RealtimeEventInput,
} from "./rules";

export {
  MOCK_MODEL_NAME,
  VERDICT_CYCLE,
  failedCheckError,
  failureRefundsBudget,
  scriptHomeworkCheck,
  scriptLessonSubmission,
  scriptVerdict,
  scriptedResult,
  selectFoundNumbers,
} from "./verdict-script";
export type { HomeworkCheckNumber } from "./verdict-script";
