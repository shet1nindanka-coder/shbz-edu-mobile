import type { HomeworkPlanParticipant } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Button } from '@/ui';

import { isIssued } from './drafts-logic';
import type { DraftBoardController } from './use-draft-board';

export type DraftParticipantActionsProps = {
  participant: HomeworkPlanParticipant;
  controller: DraftBoardController;
  /** The AI is selecting this set. */
  planPending: boolean;
  /** The deadline has passed: nothing is issued before a new one is picked. */
  deadlinePassed: boolean;
  /** The only student of the draft: the header's button is the one that issues (98 O4). */
  single: boolean;
  /**
   * «Выдать» is the main action of the surface it stands on (a sheet). Next to the board's own «Выдать всем» — a tablet
   * panel — it is an ordinary button: one gradient per screen.
   */
  primaryIssue: boolean;
};

/**
 * What is done with one student's set, the footer of his sheet or panel: «Выдать» — only where the draft has several
 * students — and, once he has the homework, the way to that very homework.
 */
export function DraftParticipantActions({ participant, controller, planPending, deadlinePassed, single, primaryIssue }: DraftParticipantActionsProps) {
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  const t = dict.planner.homeworkPlans.board;

  if (participant.issuedAssignmentId !== null && isIssued(participant)) {
    const link = { screen: 'teacher.student.review', studentId: participant.studentId, assignmentId: participant.issuedAssignmentId } as const;
    if (!navigation.canOpen(link)) return null;
    return (
      <Button
        label={t.studentHomework}
        variant="outline"
        rightIcon="forward"
        fullWidth
        onPress={() => navigation.open(link)}
        testID={`draft-participant-homework-${participant.id}`}
      />
    );
  }
  if (single) return null;
  const busy = controller.busy[participant.id];
  return (
    <Button
      label={t.issueOne}
      leftIcon="send"
      variant={primaryIssue ? 'primary' : 'outline'}
      fullWidth
      loading={busy === 'issue'}
      disabled={controller.anyBusy || planPending || participant.items.length === 0 || deadlinePassed || controller.waits.draft.waiting}
      onPress={() => controller.issueOne(participant.id)}
      testID={`draft-participant-issue-${participant.id}`}
    />
  );
}
