import type { ScreenParams } from '@/navigation';
import { SyncPlaceholderScreen } from '@/screens/shell';

export type LessonCallScreenProps = ScreenParams['lessonCall.main'] & {
  /** The way the user came, or the lesson when a link opened this page (the route decides). */
  onBack: () => void;
};

// SYNC-TODO(lesson-call): the page of the call — the check, the stage, the «not open yet / closed / not yours» states,
// `onBack` (docs/spec/95-sync-lesson-call.md §3.8.4).
export function LessonCallScreen(_props: LessonCallScreenProps) {
  return <SyncPlaceholderScreen screen="lessonCall.main" detail />;
}
