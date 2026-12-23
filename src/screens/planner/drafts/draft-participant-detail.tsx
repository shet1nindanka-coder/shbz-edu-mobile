import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkPlanItem, HomeworkPlanParticipant } from '@/api/types';
import { TileGrid, statusLabel } from '@/components/numbers';
import { planErrorValue } from '@/domain/plan-error';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { EmptyState, Notice, NumberTile, Text, TextButton } from '@/ui';

import { CollapsedText } from '../shared/collapsed-text';
import type { PlanState } from '../shared/plan-state';
import { PlanStatusBlock } from '../shared/plan-status-block';
import { SetActions } from '../shared/set-actions';
import { isIssued } from './drafts-logic';
import type { DraftParticipantBusy } from './use-draft-board';

export type DraftParticipantDetailProps = {
  participant: HomeworkPlanParticipant;
  /** The number whose card is shown (`shownDraftItem`). */
  current: HomeworkPlanItem | null;
  planState: PlanState;
  aiAvailable: boolean;
  busy: DraftParticipantBusy | undefined;
  /** The whole draft is busy (issuing, undoing, saving the deadline): every set waits for it. */
  draftBusy: boolean;
  /** «Повторить» and the AI are cooling down (`429 rateLimited` of the plan bucket). */
  planBlocked: boolean;
  /** Set saves are cooling down. */
  itemsBlocked: boolean;
  deadlinePassed: boolean;
  /** «№ 12 убран из набора» of this student, while it can still be put back. */
  undoText: string | null;
  /** Banners of the board repeated here: a sheet covers the board, and its answers must stay visible. */
  top?: ReactNode;
  /** The card of the picked number; absent on a tablet with one student, where it has the panel of its own. */
  card?: ReactNode;
  onSelect: (item: HomeworkPlanItem) => void;
  onRetry: () => void;
  onAdd: () => void;
  onAi: () => void;
  onUndo: () => void;
};

/**
 * One student of a homework draft (98 R17, 97-sync-staff §2.7), made of the parts of the lesson board: the state of the AI
 * pick, its summary folded to a line, the set as number tiles in the order the student will see them, coloured by his
 * own marks, the ONE card of the picked number, and under it «Изменить с ИИ» and «Добавить номер». A set the homework
 * was issued from is only read.
 */
export function DraftParticipantDetail({
  participant,
  current,
  planState,
  aiAvailable,
  busy,
  draftBusy,
  planBlocked,
  itemsBlocked,
  deadlinePassed,
  undoText,
  top,
  card,
  onSelect,
  onRetry,
  onAdd,
  onAi,
  onUndo,
}: DraftParticipantDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const boardTexts = dict.planner.lessonBoard;
  const issued = isIssued(participant);
  const working = busy !== undefined || draftBusy;
  const empty = participant.items.length === 0;
  // An issued participant is frozen: its old plan error is not shown any more. That the deadline has passed the board has
  // just said above, with the way to a new one.
  const planError = issued || (deadlinePassed && participant.planError === planErrorValue('homeworkParams')) ? null : participant.planError;

  return (
    <View style={styles.body} testID={`draft-participant-${participant.id}`}>
      {top}

      <PlanStatusBlock
        state={planState}
        planError={planError}
        selectingLabel={dict.planner.homeworkPlans.board.aiSelecting}
        aiAvailable={aiAvailable}
        retrying={busy === 'regenerate'}
        retryDisabled={working || planBlocked}
        onRetry={onRetry}
        testID={`draft-plan-${participant.id}`}
      />

      {participant.planSummary ? (
        <View style={styles.summary}>
          <CollapsedText text={participant.planSummary} testID={`draft-plan-summary-${participant.id}`} />
          {participant.editedAfterPlan ? (
            // The summary describes the set the AI built; the teacher has changed it since.
            <Text variant="small" color="textMuted" testID={`draft-plan-edited-${participant.id}`}>
              {boardTexts.editedManually}
            </Text>
          ) : null}
        </View>
      ) : null}

      {undoText ? (
        <Notice tone="success" text={undoText} action={<TextButton label={dict.planner.common.undo} onPress={onUndo} testID="draft-undo-remove" />} testID="draft-removed" />
      ) : null}

      {!empty ? (
        <TileGrid>
          {participant.items.map((item) => (
            <NumberTile
              key={item.homeworkNumberId}
              label={item.number}
              status={item.studentStatus}
              current={item.id === current?.id}
              onPress={() => onSelect(item)}
              accessibilityLabel={format(m.common.numbers.tileA11y, { number: item.number, status: statusLabel(item.studentStatus, m.common.statuses) })}
              testID={`draft-tile-${item.homeworkNumberId}`}
            />
          ))}
        </TileGrid>
      ) : !planState.pending && !planState.stale && planError === null ? (
        // Why there is nothing is said by the notice above when the pick has failed.
        <EmptyState variant="plain" title={dict.planner.common.noTasksYet} testID={`draft-participant-empty-${participant.id}`} />
      ) : null}

      {card}

      {!issued ? (
        <SetActions
          ai={
            // While the AI selects both buttons stay in their places and wait.
            aiAvailable
              ? {
                  label: empty ? boardTexts.aiPick.open : boardTexts.aiPick.reopen,
                  prominent: empty,
                  // After the deadline a pick has no days to fill: the board asks for a new one first.
                  disabled: working || planBlocked || planState.pending || deadlinePassed,
                  loading: busy === 'regenerate',
                  onPress: onAi,
                  testID: `draft-participant-ai-${participant.id}`,
                }
              : undefined
          }
          add={{
            disabled: working || itemsBlocked || planState.pending,
            loading: busy === 'items',
            onPress: onAdd,
            testID: `draft-participant-add-${participant.id}`,
          }}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  summary: { gap: t.space.xxs },
}));
