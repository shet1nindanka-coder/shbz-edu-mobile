import { UndoToast } from '@/components/undo-toast';
import { useI18n } from '@/i18n';
import { clearLostMarks, useLostMarks, type LostMark, type LostMarkScope } from '@/services/lost-marks';

import { lostMarksText } from './logic';

export type LostMarksToastProps = {
  scope: LostMarkScope;
  /** Writes these marks once more: one press for all of them. A mark that is saved is taken off by `dropLostMark`. */
  onRetry: (marks: readonly LostMark[]) => void;
  /** They are on their way again, or marks are cooling down after a refusal. */
  pending?: boolean;
  testID?: string;
};

/**
 * «Отметки не сохранились: № 010206, 521 · Повторить · ✕» — a sibling of the `Screen`, over the dock and the window of a call. It stays
 * until the marks are saved or it is closed, whatever windows have been closed since; nothing on the page moves. One floating card
 * at a time: while `useLostMarks(scope)` has any, the page keeps its other ones back.
 */
export function LostMarksToast({ scope, onRetry, pending = false, testID = 'lost-marks' }: LostMarksToastProps) {
  const { m } = useI18n();
  const marks = useLostMarks(scope);
  if (marks.length === 0) return null;
  return (
    <UndoToast
      text={lostMarksText(marks, m.common.marks)}
      undoLabel={m.common.actions.retry}
      onUndo={() => onRetry(marks)}
      undoDisabled={pending}
      onDismiss={() => clearLostMarks(scope)}
      tone="error"
      stays
      testID={testID}
    />
  );
}
