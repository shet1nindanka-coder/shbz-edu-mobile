/**
 * The one place the lesson call is drawn (docs/spec/95-sync-lesson-call.md §3.8.2): an overlay of the root layout
 * after the dock, so the lock cover lies above it and every screen, the whiteboard included, below it. Full window
 * while the call page is in front (`stageLessonId`), a floating window otherwise, nothing without a call. The own
 * camera is one view for the whole call: only its rectangle changes, or the camera would restart on every minimise.
 */
// SYNC-TODO(lesson-call): the surface (setup, stage, window, end card), the «Вернуться в звонок» chip,
// `useKeepScreenAwake(live && the app is active)` and `setFloatingInset(height + 8)` while the window is open and not
// collapsed, 0 when it closes (95-sync-lesson-call §3.8.2, §3.9; 96 §4.6).
export function CallHost() {
  return null;
}
