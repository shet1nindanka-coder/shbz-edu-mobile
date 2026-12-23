/** Server-side rules of the mock backend, shared by every `ApiClient` member through `MockContext`. */
export { createAuth } from "./auth";
export type { MockAuth, SessionInfo } from "./auth";
export { createAudit } from "./audit";
export type { AiRefusalKind, AiRefusalReason, AuditInput, AuditMerge, MockAudit } from "./audit";
export { AI_REFUSAL_COOLDOWN_MS } from "./audit";
export { WHITEBOARD_MAX_CONNECTIONS_PER_USER, createBoards } from "./board";
export type { MockBoardRegionRequest, MockBoards, RenderBoardRegion } from "./board";
export { createCore } from "./core";
export type { MockCore } from "./core";
export { createErrors } from "./errors";
export type { FailInit, MessageSelector, MockErrors } from "./errors";
export { createFiles } from "./files";
export type { MockFileHooks, MockFileInfo, MockFiles, MockUploadedFile } from "./files";
export { createGuards } from "./guards";
export type { MockGuards } from "./guards";
export { interpretSetEdit } from "./homework-edit";
export type { SetEditPlan, SetEditRequest } from "./homework-edit";
export { createHomework } from "./homework-issue";
export type { IssueHomeworkFailureCode, IssueHomeworkInput, IssueHomeworkResult, MockHomework } from "./homework-issue";
export { HOMEWORK_SUBMITTED_TYPE, homeworkNoticeHref, homeworkNoticeId } from "./homework-notice";
export { AVAILABILITY_CHECK_REF, BOARD_SWEEP_REF, CALL_SWEEP_REF, MOCK_TIMINGS, createJobs } from "./jobs";
export type { MockJobHandler, MockJobs } from "./jobs";
export { latencyFor } from "./latency";
export { createLessonCallRooms } from "./lesson-call";
export type { MockCallAccess, MockLessonCalls } from "./lesson-call";
export { createLessons } from "./lesson-finalize";
export type { FinalizeResult, FinalizeScope, MockLessons, PresenceResult } from "./lesson-finalize";
export { createSubmissions, liveItemState } from "./lesson-submission";
export type { MockLessonSubmissions } from "./lesson-submission";
export {
  LESSON_NOTICE_HREF,
  PARENT_CALL_NOTIFICATION_TYPE,
  boardPdfHref,
  createNotifications,
  homeworkHref,
  joinDecidedHref,
  lessonTitleParams,
  parentCallHref,
} from "./notifications";
export type { CreateNotificationInput, LessonNoticeSource, MockNotifications } from "./notifications";
export { createProgress } from "./progress";
export type { MockProgress, ProgressReferences, ProgressWriteInput, ProgressWriteResult } from "./progress";
export { compareByName, createQueries } from "./queries";
export type { MockQueries } from "./queries";
export { AI_BUDGET_IDENTIFIER, createLimiter, retryAfterSeconds } from "./rate-limit";
export type { AiBudgetScope, MockLimiter, RateLimitResult } from "./rate-limit";
export { createRealtime, shouldReceiveRealtimeEvent } from "./realtime";
export type { MockRealtime, RealtimeEventInput } from "./realtime";
export { validation } from "./validation";
export type { MockValidation } from "./validation";
