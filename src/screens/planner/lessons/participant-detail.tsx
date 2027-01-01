import { useRef, type ReactNode } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { DerivedLessonStatus, LessonBoardItem, LessonBoardParticipant } from '@/api/types';
import type { LessonResultNames } from '@/components/lessons';
import { TileGrid, statusLabel } from '@/components/numbers';
import { capitalized } from '@/domain/text';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { EmptyState, NumberTile, Text, accessibilityLabelOf } from '@/ui';

import { PlanEditAnswer } from '../shared/plan-edit-answer';
import { planRetryOffered, standingPlanError, type PlanState } from '../shared/plan-state';
import { PlanStatusBlock } from '../shared/plan-status-block';
import { RevealTile, type TileReveal } from '../shared/reveal-tile';
import { SetActions } from '../shared/set-actions';
import { SetSummary } from '../shared/set-summary';
import { useTileColumns } from '../shared/use-tile-columns';
import { awaitsMark, boardTileStatus, isSolvedBefore, splitParts } from './board-logic';
import { SignalLine } from './signal-line';
import type { SignalView } from './use-board-signal';
import type { ParticipantBusy } from './use-lesson-board';

export type ParticipantDetailProps = {
  participant: LessonBoardParticipant;
  /** The number whose card is shown (picked in the grid, or chosen by the board). */
  current: LessonBoardItem | null;
  lessonStatus: DerivedLessonStatus;
  planState: PlanState;
  /** The four marks in the student's gender. */
  names: LessonResultNames;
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
  /** «ИИ не изменил набор» was closed for this very answer. */
  answerClosed: boolean;
  onCloseAnswer: () => void;
  /** Banners of the board repeated here: a sheet covers the board, and its answers must stay visible. */
  top?: ReactNode;
  /** The card of the picked number; of an emptied set only «№ 12 убран из набора». */
  card?: ReactNode;
  /** A tablet with one student: the picked number — or that there is none yet — stands in the panel beside. */
  split?: boolean;
  /** The result buttons, where they are not a pinned footer (a lesson for one student, right on the page). */
  results?: ReactNode;
  /** The attendance chip (from the lesson's start). */
  attendance?: ReactNode;
  /** The number that is being added: its tile is brought into sight. */
  reveal?: TileReveal | null;
  /**
   * «Подобрать ИИ» (empty set, the main button of the card; not under a «Повторить») / «Изменить с ИИ» (a set with
   * numbers); absent while a plan is built, on a finished lesson or with the planner off.
   */
  aiPick?: { label: string; prominent: boolean; onPress: () => void };
  /** «+ Добавить номер»: not on a finished lesson's empty set (`canAddToParticipant`). */
  canAdd: boolean;
  /** Nobody has looked at the last solution of this number (`unseenSolution`). */
  isUnseen: (item: LessonBoardItem) => boolean;
  onSelect: (item: LessonBoardItem) => void;
  onRetry: () => void;
  onAdd: () => void;
};

/**
 * One student of the lesson (docs/spec/05-teacher-lessons-plans.md §1.3 "Participant cards"; layout: mockups `PT-board` — a
 * sheet, `T-board` — the panel next to the class). Test people, 26.12.2026: what comes and goes stands in one row — the attendance
 * chip and beside it «в классе с 17:02» with the signal of the class row under it — and the tiles are right under it, coloured by
 * the lesson result, a handed-in one without a mark outlined, one nobody handed in with a dash, before the lesson one he has solved already
 * with a grey check; the extra part stands apart under its word. Then ONE card, of the picked number, the two buttons that change the set, and at the very end the AI's summary folded
 * to a line. What the AI answers to an edit is the first thing over the numbers (`PlanEditAnswer`): the sheet comes back scrolled to
 * its top. The result buttons are the footer of the sheet / panel (`ItemResultBar`).
 */
export function ParticipantDetail({
  participant,
  current,
  lessonStatus,
  planState,
  names,
  presence,
  signal,
  aiAvailable,
  busy,
  planBlocked,
  itemsBlocked,
  answerClosed,
  onCloseAnswer,
  top,
  card,
  split = false,
  results,
  attendance,
  reveal,
  aiPick,
  canAdd,
  isUnseen,
  onSelect,
  onRetry,
  onAdd,
}: ParticipantDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard;
  const common = dict.planner.common;
  const empty = participant.items.length === 0;
  const { main, extra } = splitParts(participant.items);
  const cardRef = useRef<ViewInstance>(null);
  const { columns, dense, onLayout } = useTileColumns();

  /** In the words of the card of such a number (`BoardItemCard`). */
  const beforeText = (item: LessonBoardItem) => {
    if (item.inHomeworkUntil === null) return statusLabel(item.studentStatus, m.common.statuses);
    return item.studentStatus === 'GREEN' ? m.planner.lessonBoard.solvedInHomework : m.planner.lessonBoard.countedInHomework;
  };

  const tile = (item: LessonBoardItem) => (
    <RevealTile key={item.homeworkNumberId} homeworkNumberId={item.homeworkNumberId} reveal={reveal} cardRef={cardRef}>
      <NumberTile
        label={item.number}
        status={boardTileStatus(item)}
        current={item.id === current?.id}
        waiting={awaitsMark(item)}
        unseen={isUnseen(item)}
        skipped={item.result === 'SKIPPED'}
        solvedBefore={isSolvedBefore(item, lessonStatus)}
        onPress={() => onSelect(item)}
        // The full number, what the lesson says about it and whether it is an extra one: «051004, решил, дополнительный»,
        // «010206, ждёт отметки», «218, в ДЗ уже решено».
        accessibilityLabel={accessibilityLabelOf([
          item.number,
          item.result ? names[item.result] : awaitsMark(item) ? t.overview.segmentAwaiting : isSolvedBefore(item, lessonStatus) ? null : m.common.statuses.none.label,
          item.isExtra ? t.extraChip : null,
          isUnseen(item) ? m.planner.lessonBoard.unseenAria : null,
          isSolvedBefore(item, lessonStatus) ? beforeText(item) : null,
        ])}
        testID={`lesson-tile-${item.id}`}
      />
    </RevealTile>
  );

  // «Повторить» of the notice is the way on: under it neither «Подобрать ИИ» nor «Номеров пока нет».
  const planError = standingPlanError(participant.planError, participant.items.length);
  const retryOffered = empty && planRetryOffered(planState, planError, aiAvailable);
  const retrying = busy === 'regenerate';
  const retryDisabled = busy !== undefined || planBlocked;

  return (
    <View style={styles.body} onLayout={onLayout} testID={`lesson-participant-${participant.id}`}>
      {top}

      {attendance || presence || signal ? (
        <View style={styles.head} testID={`lesson-participant-head-${participant.id}`}>
          {attendance}
          {presence || signal ? (
            <View style={styles.state}>
              {presence ? (
                <Text variant="small" color="textMuted" tabular testID={`lesson-participant-presence-${participant.id}`}>
                  {presence}
                </Text>
              ) : null}
              {signal ? <SignalLine signal={signal} spoken testID={`lesson-participant-state-${participant.id}`} /> : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {empty ? (
        <PlanStatusBlock
          state={planState}
          planError={planError}
          selectingLabel={t.aiSelecting}
          aiAvailable={aiAvailable}
          retrying={retrying}
          retryDisabled={retryDisabled}
          onRetry={onRetry}
          testID={`lesson-plan-${participant.id}`}
        />
      ) : lessonStatus === 'FINISHED' ? null : (
        // Over, the set is not prepared any more: «Номера можно убрать и добавить вручную» was said of a lesson that had been held.
        <PlanEditAnswer
          participantId={participant.id}
          items={participant.items}
          state={planState}
          planError={planError}
          selectingLabel={t.aiSelecting}
          closed={answerClosed}
          onClose={onCloseAnswer}
          aiAvailable={aiAvailable}
          retrying={retrying}
          retryDisabled={retryDisabled}
          onRetry={onRetry}
          testID={`lesson-plan-${participant.id}`}
        />
      )}

      {!empty ? (
        // The extra numbers stand apart as in the scale of the row, under their one word: bare figures say nothing of themselves (design doc
        // §1b), and a gap alone was taken for a mistake of the app.
        <View style={styles.sets}>
          {main.length > 0 ? <TileGrid columns={columns} dense={dense}>{main.map(tile)}</TileGrid> : null}
          {extra.length > 0 ? (
            <View style={styles.extra}>
              <Text variant="small" color="textMuted" testID={`lesson-extra-numbers-${participant.id}`}>
                {m.planner.lessonBoard.extraNumbers}
              </Text>
              <TileGrid columns={columns} dense={dense}>{extra.map(tile)}</TileGrid>
            </View>
          ) : null}
        </View>
      ) : !split && !planState.pending && !retryOffered ? (
        <EmptyState variant="plain" title={lessonStatus === 'FINISHED' ? common.noTasksFinished : capitalized(m.common.lesson.noNumbers)} testID={`lesson-participant-empty-${participant.id}`} />
      ) : null}

      {card ? <View ref={cardRef}>{card}</View> : null}

      {results}

      <SetActions
        ai={
          aiPick && !retryOffered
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

      <SetSummary summary={participant.planSummary} edited={participant.editedAfterPlan} testID={`lesson-plan-summary-${participant.id}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  // Two lines of the small text: one that comes or goes moves nothing under it.
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.control.sm },
  state: { flex: 1, minWidth: 0 },
  sets: { gap: t.space.lg },
  extra: { gap: t.space.xxs },
}));
