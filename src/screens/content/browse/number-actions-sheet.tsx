import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { useI18n } from '@/i18n';

import type { NumberPart } from '../shared/number-text';

export type NumberActionsSheetProps = {
  visible: boolean;
  /** «№ 010203». */
  title: string;
  /** Only what is saved can be deleted: the other row stays, grey, with its cause. */
  hasCondition: boolean;
  hasAnswer: boolean;
  onClose: () => void;
  /** «Редактирование темы»: its editor at this number; left out when that editor is the screen below. */
  onEditTopic?: () => void;
  /** The owner opens the confirmation of this value. */
  onDelete: (part: NumberPart) => void;
};

/**
 * The «⋯» of a number (DEVELOPER; 95-sync-developer C10, 99 §6.4): the way to the editor of its topic, then «Удалить условие»
 * and «Удалить ответ», each with its dialog. The rows do not depend on what is saved: with nothing to delete «Условия пока
 * нет» stands in place of the label.
 */
export function NumberActionsSheet({ visible, title, hasCondition, hasAnswer, onClose, onEditTopic, onDelete }: NumberActionsSheetProps) {
  const { dict } = useI18n();
  const t = dict.topics.answerManager;
  const remove = (part: NumberPart, label: string, saved: boolean, none: string): SheetAction => ({
    key: part,
    label,
    icon: 'trash',
    tone: 'danger',
    disabled: !saved,
    disabledLabel: none,
    onPress: () => onDelete(part),
  });
  return (
    <ActionSheet
      visible={visible}
      title={title}
      actions={[
        ...(onEditTopic ? [{ key: 'edit-topic', label: dict.topics.edit.sectionTitle, icon: 'edit' as const, onPress: onEditTopic }] : []),
        remove('condition', t.deleteCondition, hasCondition, t.deleteConditionNone),
        remove('answer', t.deleteAnswer, hasAnswer, t.deleteAnswerNone),
      ]}
      onClose={onClose}
      testID="number-actions-sheet"
    />
  );
}
