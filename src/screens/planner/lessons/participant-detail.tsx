import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { DerivedLessonStatus, LessonBoardItem, LessonBoardParticipant } from '@/api/types';
import { TileGrid } from '@/components/numbers';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { EmptyState, NumberTile, Text, accessibilityLabelOf } from '@/ui';

import { CollapsedText } from '../shared/collapsed-text';
import type { PlanState } from '../shared/plan-state';
import { PlanStatusBlock } from '../shared/plan-status-block';
import { SetActions } from '../shared/set-actions';
import { BoardItemCard } from './board-item-card';
import { awaitsMark, boardTileStatus, splitParts } from './board-logic';
import type { SignalView } from './use-board-signal';
import type { ParticipantBusy } from './use-lesson-board';

export type ParticipantDetailProps = {
  participant: LessonBoardParticipant;
  /** The number whose card is shown (picked in the grid, or chosen by the board). */
  current: LessonBoardItem | null;
  lessonStatus: DerivedLessonStatus;
  planState: PlanState;
  /** Minutes spent on a submitted number, by item id. */
  spentByItemId: Readonly<Record<string, number>>;
  /** «В классе с 17:02»: the presence line (`presenceLine`); null — another part of the sheet says it, or nothing to say. */
  presence: string | null;
  /** The row's signal in the same words and colour: silence, or solutions that wait for a mark; null — nothing to do. */
  signal: SignalView | null;
  aiAvailable: boolean;
  busy: ParticipantBusy | undefined;
  /** "Retry" is cooling down (`429 rateLimited` of the plan bucket). */
  planBlocked: boolean;
  /** Set saves are cooling down. */
  itemsBlocked: boolean;
  itemErrors: Record<string, string>;
  now: number;
  /** Banners of the board repeated here: a sheet covers the board, and its answers must stay visible. */
  top?: ReactNode;
  /** «№ 12 убран из набора» of this student, while it can still be undone. */
  undo?: ReactNode;
  /** The result buttons, where they are not a pinned footer (a lesson for one student, right on the page). */
  results?: ReactNode;
  /** The attendance chip (from the lesson's start). */
  attendance?: ReactNode;
  /**
   * «Подобрать ИИ» (empty set, the main button of the card) / «Изменить с ИИ» (a set with numbers); absent while
   * a plan is built, on a finished lesson or with the planner off.
   */
  aiPick?: { label: string; prominent: boolean; onPress: () => void };
  /** «+ Добавить номер»: not on a finished lesson's empty set (`canAddToParticipant`). */
  canAdd: boolean;
  onSelect: (item: LessonBoardItem) => void;
  onRetry: () => void;
  onAdd: () => void;
  onRemove: (item: LessonBoardItem) => void;
  onHistory: (item: LessonBoardItem) => void;
  onOpenPhoto: (item: LessonBoardItem, index: number) => void;
  /** «Решение» of a number: what the AI has read, next to the reference answer. */
  onReview: (item: LessonBoardItem) => void;
};

/**
 * One student of the lesson (docs/spec/05-teacher-lessons-plans.md §1.3 "Participant cards"; layout:
 * mockups `PT-board` — a sheet, `T-board` — the panel next to the class): a state line while the lesson
 * runs («в классе с 17:02») with the signal of the class row under it, the AI-plan state, the AI's summary folded to a line, the grid of
 * the student's number tiles coloured by the lesson result, a handed-in one without a mark outlined — the main part, then the extra one — and ONE
 * card, of the picked number. The AI pick and "Add a problem" close the body; the state of the AI pick stands beside its
 * button when the set has numbers — the head of a long one is off the screen by then. The result buttons are the footer of
 * the sheet / panel (`ItemResultBar`).
 */
export function ParticipantDetail({
  participant,
  current,
  lessonStatus,
  planState,
  spentByItemId,
  presence,
  signal,
  aiAvailable,
  busy,
  planBlocked,
  itemsBlocked,
  itemErrors,
  now,
  top,
  undo,
  results,
  attendance,
  aiPick,
  canAdd,
  onSelect,
  onRetry,
  onAdd,
  onRemove,
  onHistory,
  onOpenPhoto,
  onReview,
}: ParticipantDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard;
  const common = dict.planner.common;
  const empty = participant.items.length === 0;
  const { main, extra } = splitParts(participant.items);
  const resultNames = dict.students.lessonResult;

  const tile = (item: LessonBoardItem, isExtra: boolean) => (
    <NumberTile
      key={item.id}
      label={item.number}
      status={boardTileStatus(item)}
      current={item.id === current?.id}
      waiting={awaitsMark(item)}
      onPress={() => onSelect(item)}
      // The full number, what the lesson says about it and whether it is an extra one: «051004, решил, дополнительный»,
      // «010206, ждёт отметки».
      accessibilityLabel={accessibilityLabelOf([
        item.number,
        item.result ? resultNames[item.result] : awaitsMark(item) ? t.overview.segmentAwaiting : m.common.statuses.none.label,
        isExtra ? t.extraChip : null,
      ])}
      testID={`lesson-tile-${item.id}`}
    />
  );

  const status = (
    <PlanStatusBlock
      state={planState}
      planError={participant.planError}
      selectingLabel={t.aiSelecting}
      aiAvailable={aiAvailable}
      retrying={busy === 'regenerate'}
      retryDisabled={busy !== undefined || planBlocked}
      onRetry={onRetry}
      testID={`lesson-plan-${participant.id}`}
    />
  );

  return (
    <View style={styles.body} testID={`lesson-participant-${participant.id}`}>
      {top}

      {attendance ? <View style={styles.attendance}>{attendance}</View> : null}

      {presence || signal ? (
        <View style={styles.state}>
          {presence ? (
            <Text variant="small" color="textMuted" tabular testID={`lesson-participant-presence-${participant.id}`}>
              {presence}
            </Text>
          ) : null}
          {signal ? (
            <Text variant={signal.color === 'yellowText' ? 'smallStrong' : 'smallBold'} color={signal.color} tabular testID={`lesson-participant-state-${participant.id}`}>
              {signal.text}
            </Text>
          ) : null}
        </View>
      ) : null}

      {empty ? status : null}

      {participant.planSummary ? <CollapsedText text={participant.planSummary} testID={`lesson-plan-summary-${participant.id}`} /> : null}
      {participant.planSummary && participant.editedAfterPlan ? (
        // The summary describes the set the AI built; the teacher has changed it since.
        <Text variant="small" color="textMuted" testID={`lesson-plan-edited-${participant.id}`}>
          {t.editedManually}
        </Text>
      ) : null}

      {!empty ? (
        // No captions of the parts: the extra numbers follow the main ones, and their card says «дополнительный».
        <TileGrid>{[...main.map((item) => tile(item, false)), ...extra.map((item) => tile(item, true))]}</TileGrid>
      ) : !planState.pending ? (
        <EmptyState variant="plain" title={lessonStatus === 'FINISHED' ? common.noTasksFinished : common.noTasksYet} testID={`lesson-participant-empty-${participant.id}`} />
      ) : null}

      {current === null ? (
        undo
      ) : (
        <BoardItemCard
          // Another number must not carry this one's announcements.
          key={current.id}
          item={current}
          busy={busy !== undefined || itemsBlocked}
          error={itemErrors[current.id]}
          spentMinutes={spentByItemId[current.id]}
          now={now}
          live={lessonStatus === 'ACTIVE'}
          removed={undo}
          onRemove={() => onRemove(current)}
          onHistory={() => onHistory(current)}
          onOpenPhoto={(index) => onOpenPhoto(current, index)}
          onReview={() => onReview(current)}
        />
      )}

      {results}

      {empty ? null : status}

      <SetActions
        ai={
          aiPick
            ? {
                label: aiPick.label,
                prominent: aiPick.prominent,
                disabled: busy !== undefined || planBlocked,
                loading: busy === 'regenerate',
                onPress: aiPick.onPress,
                testID: `lesson-participant-ai-${participant.id}`,
              }
            : undefined
        }
        add={
          canAdd
            ? { disabled: busy !== undefined || itemsBlocked, loading: busy === 'items', onPress: onAdd, testID: `lesson-participant-add-${participant.id}` }
            : undefined
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  state: { gap: t.space.xxxs },
  attendance: { flexDirection: 'row' },
}));
