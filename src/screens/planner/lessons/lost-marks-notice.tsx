import { lostMarksText } from '@/components/lost-marks';
import { UndoCard } from '@/components/undo-toast';
import { useI18n } from '@/i18n';
import { clearLostMarks, type LostMark, type LostMarkScope } from '@/services/lost-marks';

export type LostMarksNoticeProps = {
  scope: LostMarkScope;
  marks: readonly LostMark[];
  /** They are on their way again, or marks are cooling down. */
  pending: boolean;
  onRetry: (marks: readonly LostMark[]) => void;
  testID: string;
};

/**
 * «Не сохранилось: Полина — 010206, 010207 · Повторить» at the foot of the class, on a tablet: the card a phone floats over its dock
 * (`LostMarksToast`) lay there on «не решила» and on «Завершить занятие», and it stays until the marks are saved. The same card, in the
 * flow: the foot grows upwards.
 */
export function LostMarksNotice({ scope, marks, pending, onRetry, testID }: LostMarksNoticeProps) {
  const { m } = useI18n();
  return (
    <UndoCard
      text={lostMarksText(marks, m.common.marks)}
      undoLabel={m.common.actions.retry}
      undoDisabled={pending}
      onUndo={() => onRetry(marks)}
      onDismiss={() => clearLostMarks(scope)}
      tone="error"
      testID={testID}
    />
  );
}
