import { useI18n } from '@/i18n';
import { Notice, TextButton } from '@/ui';

export type RemovedNoticeProps = {
  /** «№ 12 убран из набора». */
  text: string;
  onUndo: () => void;
  testID: string;
  undoTestID: string;
};

/**
 * A number has just left a student's set and can still be put back. An inline notice, not a floating toast (design doc §9),
 * right under the bin that was pressed: above the tiles of a long set, or under a long statement of the next number, it would
 * come and go off the screen.
 */
export function RemovedNotice({ text, onUndo, testID, undoTestID }: RemovedNoticeProps) {
  const { dict } = useI18n();
  return <Notice tone="success" text={text} action={<TextButton label={dict.planner.common.undo} onPress={onUndo} testID={undoTestID} />} testID={testID} />;
}
