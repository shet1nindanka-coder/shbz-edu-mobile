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
  /** «Редактирование темы»: its editor at this number; left out when that editor is the screen below. */
  onEditTopic?: () => void;
  /** The owner opens the confirmation of this value. */
  onDelete: (part: NumberPart) => void;
};

/**
 * The «⋯» of a number (DEVELOPER; 95-sync-developer C10): the way to the editor of its topic, then «Удалить условие» and
 * «Удалить ответ», each with its dialog.
 */
export function NumberActionsSheet({ visible, title, hasCondition, hasAnswer, onClose, onEditTopic, onDelete }: NumberActionsSheetProps) {
  const { dict } = useI18n();
  const t = dict.topics.answerManager;
  const remove = (part: NumberPart, label: string): SheetAction => ({ key: part, label, icon: 'trash', tone: 'danger', onPress: () => onDelete(part) });
  return (
    <ActionSheet
      visible={visible}
      title={title}
      actions={[
        ...(onEditTopic ? [{ key: 'edit-topic', label: dict.topics.edit.sectionTitle, icon: 'edit' as const, onPress: onEditTopic }] : []),
        ...(hasCondition ? [remove('condition', t.deleteCondition)] : []),
        ...(hasAnswer ? [remove('answer', t.deleteAnswer)] : []),
      ]}
      onClose={onClose}
      testID="number-actions-sheet"
    />
  );
}
