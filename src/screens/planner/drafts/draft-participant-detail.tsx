import { useRef, type ReactNode } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { HomeworkPlanItem, HomeworkPlanParticipant } from '@/api/types';
import { TileGrid, statusLabel } from '@/components/numbers';
import { planErrorCodeOf } from '@/domain/plan-error';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { EmptyState, NumberTile } from '@/ui';

import { PlanEditAnswer } from '../shared/plan-edit-answer';
import { isNoCandidates, planRetryOffered, type PlanState } from '../shared/plan-state';
import { PlanStatusBlock } from '../shared/plan-status-block';
import { RevealTile, type TileReveal } from '../shared/reveal-tile';
import { SetActions } from '../shared/set-actions';
import { SetSummary } from '../shared/set-summary';
import { useTileColumns } from '../shared/use-tile-columns';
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
  /** «ИИ не изменил набор» was closed for this very answer. */
  answerClosed: boolean;
  onCloseAnswer: () => void;
  /** The number that is being added: its tile is brought into sight. */
  reveal?: TileReveal | null;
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
 * pick — over a set that has numbers its answer is a quiet notice (`PlanEditAnswer`) — the set as number tiles in the order the
 * student will see them, coloured by his own marks, the ONE card of the picked number, under it «Изменить с ИИ» and «Добавить
 * номер», and at the very end the AI's summary folded to a line. An empty set whose pick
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
  answerClosed,
  onCloseAnswer,
  reveal,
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
  const cardRef = useRef<ViewInstance>(null);
  const { columns, dense, onLayout } = useTileColumns();
  const working = busy !== undefined || draftBusy;
  const empty = participant.items.length === 0;
  const planError = shownPlanError(participant, deadlineAt);
  const failed = planState.stale || planError !== null;
  const wishKnown = useWishKnown(participant.id, planId);
  const retryOffered = planRetryOffered(planState, planError, aiAvailable);
  const pick = {
    state: planState,
    planError,
    selectingLabel: dict.planner.homeworkPlans.board.aiSelecting,
    aiAvailable,
    retrying: busy === 'regenerate',
    retryDisabled: working || planBlocked,
    onRetry,
    more: planError !== null && isNoCandidates(planErrorCodeOf(planError)) ? <OtherDraftLinks studentId={participant.studentId} planId={planId} /> : undefined,
    testID: `draft-plan-${participant.id}`,
  };

  return (
    <View style={styles.body} onLayout={onLayout} testID={`draft-participant-${participant.id}`}>
      {top}

      {empty ? <PlanStatusBlock {...pick} /> : <PlanEditAnswer {...pick} participantId={participant.id} items={participant.items} closed={answerClosed} onClose={onCloseAnswer} />}

      {!empty ? (
        <TileGrid columns={columns} dense={dense}>
          {participant.items.map((item) => (
            <RevealTile key={item.homeworkNumberId} homeworkNumberId={item.homeworkNumberId} reveal={reveal} cardRef={cardRef}>
              <NumberTile
                label={item.number}
                status={item.studentStatus}
                current={item.id === current?.id}
                onPress={() => onSelect(item)}
                accessibilityLabel={format(m.common.numbers.tileA11y, { number: item.number, status: statusLabel(item.studentStatus, m.common.statuses) })}
                testID={`draft-tile-${item.homeworkNumberId}`}
              />
            </RevealTile>
          ))}
        </TileGrid>
      ) : !split && !planState.pending && !planState.stale && planError === null ? (
        // Why there is nothing is said by the notice above when the pick has failed.
        <EmptyState variant="plain" title={capitalized(m.common.lesson.noNumbers)} testID={`draft-participant-empty-${participant.id}`} />
      ) : null}

      {card ? <View ref={cardRef}>{card}</View> : null}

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

      <SetSummary summary={participant.planSummary} edited={participant.editedAfterPlan} testID={`draft-plan-summary-${participant.id}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
}));
