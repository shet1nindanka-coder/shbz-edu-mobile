import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import type { DerivedLessonStatus, LessonBoardItem, LessonBoardParticipant } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, EmptyState, Notice, NumberTile, Text, TextButton, accessibilityLabelOf } from '@/ui';

import { CollapsedText } from '../shared/collapsed-text';
import type { PlanState } from '../shared/plan-state';
import { PlanStatusBlock } from '../shared/plan-status-block';
import { BoardItemCard } from './board-item-card';
import { boardTileStatus, splitParts } from './board-logic';
import type { SignalView } from './use-board-signal';
import type { ParticipantBusy } from './use-lesson-board';

/** Up to an 11-inch iPad held upright the two buttons of a set share one line only at the smaller size. */
const COMPACT_MAX_WINDOW = 1000;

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
  /** «№ 12 убран из набора» of this student, while it can still be undone. */
  undoText: string | null;
  /** Banners of the board repeated here: a sheet covers the board, and its answers must stay visible. */
  top?: ReactNode;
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
  onUndo: () => void;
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
 * the student's number tiles coloured by the lesson result — the main part, then the extra one — and ONE
 * card, of the picked number. The AI pick and "Add a problem" close the body; the result buttons are the footer of the
 * sheet / panel (`ItemResultBar`).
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
  undoText,
  top,
  results,
  attendance,
  aiPick,
  canAdd,
  onUndo,
  onSelect,
  onRetry,
  onAdd,
  onRemove,
  onHistory,
  onOpenPhoto,
  onReview,
}: ParticipantDetailProps) {
  const styles = useStyles();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard;
  const common = dict.planner.common;
  // Two actions in one row of a phone sheet or of a narrow tablet's panel: at the full size the second one would drop
  // to a line of its own.
  const compact = window.width < COMPACT_MAX_WINDOW && aiPick !== undefined && canAdd;
  const { main, extra } = splitParts(participant.items);
  const resultNames = dict.students.lessonResult;

  const tile = (item: LessonBoardItem) => (
    <NumberTile
      key={item.id}
      label={item.number}
      status={boardTileStatus(item)}
      current={item.id === current?.id}
      onPress={() => onSelect(item)}
      // The full number and what the lesson says about it: «051004, решил».
      accessibilityLabel={accessibilityLabelOf([item.number, item.result ? resultNames[item.result] : m.common.statuses.none.label])}
      testID={`lesson-tile-${item.id}`}
      style={styles.tile}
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

      {participant.planSummary ? <CollapsedText text={participant.planSummary} testID={`lesson-plan-summary-${participant.id}`} /> : null}
      {participant.planSummary && participant.editedAfterPlan ? (
        // The summary describes the set the AI built; the teacher has changed it since.
        <Text variant="small" color="textMuted" testID={`lesson-plan-edited-${participant.id}`}>
          {t.editedManually}
        </Text>
      ) : null}

      {undoText ? (
        // The board's "undo" toast would sit under a sheet: the removed number is undone right here.
        <Notice
          tone="success"
          text={undoText}
          action={<TextButton label={common.undo} onPress={onUndo} testID="lesson-undo-toast-undo" />}
          testID="lesson-undo-toast"
        />
      ) : null}

      {participant.items.length > 0 ? (
        <View style={styles.parts}>
          {/* The parts are named only when there are two of them. */}
          {extra.length > 0 && main.length > 0 ? (
            <Text variant="label" color="textMuted">
              {t.mainPart}
            </Text>
          ) : null}
          {main.length > 0 ? <View style={styles.grid}>{main.map(tile)}</View> : null}
          {extra.length > 0 ? (
            <>
              <Text variant="label" color="textMuted">
                {t.extraPart}
              </Text>
              <View style={styles.grid}>{extra.map(tile)}</View>
            </>
          ) : null}
        </View>
      ) : !planState.pending ? (
        <EmptyState variant="plain" title={lessonStatus === 'FINISHED' ? common.noTasksFinished : common.noTasksYet} testID={`lesson-participant-empty-${participant.id}`} />
      ) : null}

      {current ? (
        <BoardItemCard
          // Another number must not carry this one's announcements.
          key={current.id}
          item={current}
          busy={busy !== undefined || itemsBlocked}
          error={itemErrors[current.id]}
          spentMinutes={spentByItemId[current.id]}
          now={now}
          live={lessonStatus === 'ACTIVE'}
          onRemove={() => onRemove(current)}
          onHistory={() => onHistory(current)}
          onOpenPhoto={(index) => onOpenPhoto(current, index)}
          onReview={() => onReview(current)}
        />
      ) : null}

      {results}

      {aiPick || canAdd ? (
        <View style={styles.actions}>
          {aiPick ? (
            <Button
              label={aiPick.label}
              variant={aiPick.prominent ? 'dark' : 'outline'}
              size={compact ? 'sm' : 'md'}
              leftIcon="sparkles"
              disabled={busy !== undefined || planBlocked}
              loading={busy === 'regenerate'}
              onPress={aiPick.onPress}
              style={compact ? styles.shared : undefined}
              testID={`lesson-participant-ai-${participant.id}`}
            />
          ) : null}
          {canAdd ? (
            <Button
              label={dict.planner.lessonManualAdd.label}
              variant="outline"
              size={compact ? 'sm' : 'md'}
              leftIcon="plus"
              disabled={busy !== undefined || itemsBlocked}
              loading={busy === 'items'}
              onPress={onAdd}
              style={compact ? styles.shared : undefined}
              testID={`lesson-participant-add-${participant.id}`}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  state: { gap: t.space.xxxs },
  parts: { gap: t.space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  // Three tiles in a row, as in the mockup: a six-digit number with its mark fits a third of a phone sheet.
  tile: { flexGrow: 1, flexBasis: '30%', maxWidth: '31.5%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  shared: { flexGrow: 1 },
  attendance: { flexDirection: 'row' },
}));
