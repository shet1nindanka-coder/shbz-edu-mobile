import type { HomeworkPlanParticipant } from '@/api/types';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Avatar, ListRow, Spinner, accessibilityLabelOf } from '@/ui';

import { isIssued } from './drafts-logic';
import type { CaptionText } from './use-draft-caption';

export type DraftParticipantRowProps = {
  participant: HomeworkPlanParticipant;
  /** The state of the student's set: the row draws it when the plan failed or the set is empty. */
  caption: CaptionText;
  /** The AI plan of this student is being built. */
  planPending: boolean;
  /** The student whose set the panel next to the list shows (tablet). */
  selected?: boolean;
  divider?: boolean;
  onPress: () => void;
};

/**
 * One student of a homework draft: avatar, name and ONE element on the right — a spinner while the AI selects, «Выдано»
 * once he has the homework, else the number of problems in his set. A caption appears only when the pick failed («ИИ не
 * подобрал номера», red), the set is empty («номеров пока нет») or two students have the same name (the login). The whole row opens the
 * student's set.
 */
export function DraftParticipantRow({ participant, caption, planPending, selected = false, divider, onPress }: DraftParticipantRowProps) {
  const theme = useTheme();
  const { dict } = useI18n();
  const count = participant.items.length;
  const meta = isIssued(participant) ? dict.planner.homeworkPlans.board.issued : count > 0 && !caption.attention ? String(count) : undefined;
  return (
    <ListRow
      left={<Avatar name={participant.studentName} tone="neutral" />}
      title={participant.studentName}
      subtitle={caption.row ?? participant.studentLogin ?? undefined}
      subtitleTone={caption.attention ? 'attention' : 'muted'}
      meta={planPending ? undefined : meta}
      right={planPending ? <Spinner size={theme.sizes.icon.sm} color="accentSolid" /> : undefined}
      selected={selected}
      divider={divider}
      onPress={onPress}
      accessibilityLabel={accessibilityLabelOf([participant.studentName, participant.studentLogin, caption.text])}
      testID={`draft-participant-toggle-${participant.id}`}
    />
  );
}
