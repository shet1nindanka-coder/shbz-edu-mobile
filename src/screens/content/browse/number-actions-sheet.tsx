import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { useI18n } from '@/i18n';

/** The two values of a number. */
export type NumberPart = 'condition' | 'answer';

export type NumberActionsSheetProps = {
  visible: boolean;
  /** «№ 010203». */
  title: string;
  /** Only what is saved can be deleted. */
  hasCondition: boolean;
  hasAnswer: boolean;
  onClose: () => void;
  /** The owner opens the confirmation of this value. */
  onDelete: (part: NumberPart) => void;
};

/** The «⋯» of a number (DEVELOPER; 95-sync-developer C10): «Удалить условие» and «Удалить ответ», each with its dialog. */
export function NumberActionsSheet({ visible, title, hasCondition, hasAnswer, onClose, onDelete }: NumberActionsSheetProps) {
  const { dict } = useI18n();
  const t = dict.topics.answerManager;
  const remove = (part: NumberPart, label: string): SheetAction => ({ key: part, label, icon: 'trash', tone: 'danger', onPress: () => onDelete(part) });
  return (
    <ActionSheet
      visible={visible}
      title={title}
      actions={[...(hasCondition ? [remove('condition', t.deleteCondition)] : []), ...(hasAnswer ? [remove('answer', t.deleteAnswer)] : [])]}
      onClose={onClose}
      testID="number-actions-sheet"
    />
  );
}
