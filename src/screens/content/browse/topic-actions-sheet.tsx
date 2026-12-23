import { ActionSheet } from '@/components/action-sheet';
import { useI18n } from '@/i18n';

export type TopicActionsSheetProps = {
  visible: boolean;
  /** Title of the sheet: the topic the actions belong to. */
  title: string;
  onClose: () => void;
  /** The other page of the topic: its editor («Редактирование») or, from the editor, its view («Просмотр»). */
  other: 'edit' | 'view';
  onOther: () => void;
  /** «Удалить тему»: the owner opens the confirmation. */
  onDelete: () => void;
  /** The topic is being saved: neither is available for a moment. */
  disabled?: boolean;
};

/**
 * The «⋯» of a topic (DEVELOPER only; docs/design/glass-over-paper.md §7, 95-sync-developer C10): the same menu on
 * every page of the topic — the other of its two pages (the site's «Просмотр | Редактирование») and «Удалить тему»,
 * last under a line. An action runs once the sheet has left the screen, so its dialog can open.
 */
export function TopicActionsSheet({ visible, title, onClose, other, onOther, onDelete, disabled = false }: TopicActionsSheetProps) {
  const { dict } = useI18n();
  return (
    <ActionSheet
      visible={visible}
      title={title}
      actions={[
        { key: other, label: dict.topics.tabs[other], icon: other === 'edit' ? 'edit' : 'eye', disabled, onPress: onOther },
        { key: 'delete', label: dict.topics.deleteTopic.label, icon: 'trash', tone: 'danger', disabled, onPress: onDelete },
      ]}
      onClose={onClose}
      testID="topic-actions-sheet"
    />
  );
}
