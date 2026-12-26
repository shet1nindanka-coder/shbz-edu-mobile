import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkPlanItem, HomeworkPlanParticipant } from '@/api/types';
import { TileGrid, statusLabel } from '@/components/numbers';
import { planErrorCodeOf } from '@/domain/plan-error';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { EmptyState, NumberTile, Text } from '@/ui';

import { CollapsedText } from '../shared/collapsed-text';
import { isNoCandidates, planRetryHelps, type PlanState } from '../shared/plan-state';
import { PlanStatusBlock } from '../shared/plan-status-block';
import { SetActions } from '../shared/set-actions';
import { isIssued, shownPlanError } from './drafts-logic';
import { OtherDraftLinks } from './other-draft-links';
import type { DraftParticipantBusy } from './use-draft-board';
import { useWishKnown } from './use-wish-known';

export type DraftParticipantDetailProps = {
  planId: string;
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
  /** The deadline of the draft; null — a draft without one. */
  deadlineAt: string | null;
  deadlinePassed: boolean;
  /** Banners of the board repeated here: a sheet covers the board, and its answers must stay visible. */
  top?: ReactNode;
  /** The card of the picked number, with «№ 12 убран из набора» under its bin; of an emptied set only that. */
  card?: ReactNode;
  /** A tablet with one student: the picked number — or that there is none yet — stands in the panel beside. */
  split?: boolean;
  onSelect: (item: HomeworkPlanItem) => void;
  onRetry: () => void;
  onAdd: () => void;
  onAi: () => void;
};

/**
 * One student of a homework draft (98 R17, 97-sync-staff §2.7), made of the parts of the lesson board: the state of the AI
 * pick, its summary folded to a line, the set as number tiles in the order the student will see them, coloured by his
 * own marks, the ONE card of the picked number, and under it «Изменить с ИИ» and «Добавить номер». The state of the AI pick
 * stands beside its button when the set has numbers: the head of a long one is off the screen by then. An empty set whose pick
 * has failed is asked for again in other words («Изменить просьбу» while the app has the words of the first one: over an empty
 * field the name asks «which request?»); the button is the main one where «Повторить» cannot help.
 * A set the homework was issued from is only read.
 */
export function DraftParticipantDetail({
  planId,
  participant,
  current,
  planState,
  aiAvailable,
  busy,
  draftBusy,
  planBlocked,
  itemsBlocked,
  deadlineAt,
  deadlinePassed,
  top,
  card,
  split = false,
  onSelect,
  onRetry,
  onAdd,
  onAi,
}: DraftParticipantDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const boardTexts = dict.planner.lessonBoard;
  const issued = isIssued(participant);
  const working = busy !== undefined || draftBusy;
  const empty = participant.items.length === 0;
  const planError = shownPlanError(participant, deadlineAt);
  const failed = planState.stale || planError !== null;
  const wishKnown = useWishKnown(participant.id, planId);
  const retryOffered = planState.stale || (planError !== null && aiAvailable && planRetryHelps(planError));
  const status = (
    <PlanStatusBlock
      state={planState}
      planError={planError}
      selectingLabel={dict.planner.homeworkPlans.board.aiSelecting}
      aiAvailable={aiAvailable}
      retrying={busy === 'regenerate'}
      retryDisabled={working || planBlocked}
      onRetry={onRetry}
      more={planError !== null && isNoCandidates(planErrorCodeOf(planError)) ? <OtherDraftLinks studentId={participant.studentId} planId={planId} /> : undefined}
      testID={`draft-plan-${participant.id}`}
    />
  );

  return (
    <View style={styles.body} testID={`draft-participant-${participant.id}`}>
      {top}

      {empty ? status : null}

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
      ) : !split && !planState.pending && !planState.stale && planError === null ? (
        // Why there is nothing is said by the notice above when the pick has failed.
        <EmptyState variant="plain" title={dict.planner.common.noTasksYet} testID={`draft-participant-empty-${participant.id}`} />
      ) : null}

      {card}
      {empty ? null : status}

      {!issued ? (
        <SetActions
          ai={
            // While the AI selects there is nothing to ask it for (`canAiPick` of the lesson board).
            aiAvailable && !planState.pending
              ? {
                  label: !empty ? boardTexts.aiPick.reopen : failed && wishKnown ? m.planner.draftBoard.changeWish : boardTexts.aiPick.open,
                  prominent: empty && !retryOffered,
                  // After the deadline a pick has no days to fill: the board asks for a new one first.
                  disabled: working || planBlocked || deadlinePassed,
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
