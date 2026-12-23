// The lesson video call, everything but its screens (docs/spec/95-sync-lesson-call.md §3.4):
//   types          CallEngine, CallSnapshot … — the seam the screens draw; `CreateCallEngine` — its factory
//   call-session   the one call of the app: open, close, come back, sign-out (React half: `useLessonCall()`)
//   call-storage   what a call leaves on the device
// SYNC-TODO(lesson-call): `base-engine.ts`, `demo-engine.ts`, `demo/**` (own camera, posters).
export {
  CALL_ABANDON_MS,
  CALL_LEFT_REFRESH_MS,
  createCallSession,
  withoutViewer,
  type ActiveCall,
  type CallSession,
  type CallSessionDeps,
  type CallSessionState,
  type OpenCallOptions,
} from './call-session';
export { CALL_RESUME_WINDOW_MS, RESUMABLE_CALL_KEY, resumableCall, type CallLesson, type StoredCall } from './call-storage';
export type {
  CallEnd,
  CallEngine,
  CallNotice,
  CallProblem,
  CallSnapshot,
  CallStatus,
  CallTile,
  CallVideo,
  CallVideoProps,
  CreateCallEngine,
} from './types';
