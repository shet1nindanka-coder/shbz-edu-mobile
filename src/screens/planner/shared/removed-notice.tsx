import { useI18n } from '@/i18n';
import { Notice, TextButton } from '@/ui';

export type RemovedNoticeProps = {
  /** «№ 12 убран из набора». */
  text: string;
  onUndo: () => void;
  testID: string;
  undoTestID: string;
};

/** How long the card over the dock stands (`UndoToast`), once the numbers of that student are closed: enough to look up from the notebook. */
export const REMOVED_MS = 8_000;

/**
 * A number has just left a student's set and can still be put back. An inline notice, not a floating toast (design doc §9),
 * right under the bin that was pressed: above the tiles of a long set, or under a long statement of the next number, it would
 * come and go off the screen. While the student is open it has no clock: five seconds were gone before the phone was out of the pocket again
 * — it leaves with the next step.
 */
export function RemovedNotice({ text, onUndo, testID, undoTestID }: RemovedNoticeProps) {
  const { dict } = useI18n();
  return <Notice tone="success" text={text} action={<TextButton label={dict.planner.common.undo} onPress={onUndo} testID={undoTestID} />} testID={testID} />;
}
