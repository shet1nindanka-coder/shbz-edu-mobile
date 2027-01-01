import type { LessonBoardItem, LessonBoardModel, LessonBoardParticipant } from '@/api/types';
import { lastPlanRequest } from '@/components/lessons';
import type { LostMark } from '@/services/lost-marks';

import { planStateOf, standingPlanError, type PlanState } from '../shared/plan-state';
import { boardSignal, classOverviewOf, splitParts, unseenSolution, type BoardSignal, type ClassRow, type ClassRows } from './board-logic';
import { useBoardSignals, type ClassRowView } from './use-board-signal';
import { useSeenSolutions } from './use-seen-solutions';

/** One student of the class as `ParticipantRow` draws him. */
export type ClassRowEntry = {
  row: ClassRow;
  planState: PlanState;
  signal: BoardSignal;
  view: ClassRowView;
  unseen: { main: readonly boolean[]; extra: readonly boolean[] };
};

export type ClassRowsState = {
  overview: ClassRows;
  rowsById: ReadonlyMap<string, ClassRowEntry>;
  isUnseen: (item: LessonBoardItem) => boolean;
  signals: ReturnType<typeof useBoardSignals>;
};

/** The class of a lesson, row by row: the same on its page and in the panel beside the list of lessons. `lostMarks` — by the item. */
export function useClassRows(
  lesson: LessonBoardModel,
  participants: readonly LessonBoardParticipant[],
  now: number,
  lostMarks: ReadonlyMap<string, LostMark>,
): ClassRowsState {
  const signals = useBoardSignals();
  const seen = useSeenSolutions(lesson.id);
  const overview = classOverviewOf(participants, lesson, now);
  const isUnseen = (item: LessonBoardItem) => unseenSolution(item, lesson.status, seen);
  const byId = new Map(participants.map((participant) => [participant.id, participant] as const));
  const rowsById = new Map(
    overview.rows.flatMap((row) => {
      const participant = byId.get(row.id);
      if (!participant) return [];
      const planState = { ...planStateOf(participant, now, lastPlanRequest(participant)), failed: standingPlanError(participant.planError, participant.items.length) !== null };
      const signal = boardSignal(participant, planState, lesson, now, seen);
      const lost = participant.items.flatMap((item) => lostMarks.get(item.id) ?? []);
      const { main, extra } = splitParts(participant.items);
      const entry: ClassRowEntry = {
        row,
        planState,
        signal,
        view: signals.rowView(row, signal, lesson, lost),
        unseen: { main: main.map(isUnseen), extra: extra.map(isUnseen) },
      };
      return [[row.id, entry] as const];
    }),
  );
  return { overview, rowsById, isUnseen, signals };
}
