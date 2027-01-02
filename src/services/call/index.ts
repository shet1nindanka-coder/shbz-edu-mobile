// The lesson video call, everything but its screens (docs/spec/95-sync-lesson-call.md §3.4):
//   types          CallEngine, CallSnapshot … — the seam the screens draw; `CreateCallEngine` — its factory
//   call-session   the one call of the app: open, close, come back, sign-out (React half: `useLessonCall()`)
//   call-storage   what a call leaves on the device: the call to come back to, what was on, the device tag
//   base-engine    everything of an engine that is not media; `demo/**` — the engine of today (own camera real, the
//                  others scripted). Both are imported by path, by the composition root and the tests only.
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
export {
  CALL_RESUME_WINDOW_MS,
  RESUMABLE_CALL_KEY,
  createCallDeviceStore,
  resumableCall,
  type CallDeviceStore,
  type CallLesson,
  type CallPrefs,
  type StoredCall,
} from './call-storage';
//   beside-board   where the floating window and the bars of a whiteboard stand, for each other
export { callWindow, setBoardBar, setBoardNotes, setCallWindow, useBoardBar, useBoardNotes, type BoardBar, type BoardNotes, type WindowRect } from './beside-board';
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
