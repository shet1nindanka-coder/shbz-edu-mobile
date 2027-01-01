import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { LessonBoardModel, LessonListItem } from '@/api/types';
import { lessonChips } from '@/components/lesson-row';
import { loadFailureOf } from '@/components/load-failure';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useLostMarks } from '@/services/lost-marks';
import { makeStyles } from '@/theme';
import { LoadingState, MetricPill, Text } from '@/ui';

import { SetPreview } from '../shared/set-preview';
import { useSettled } from '../shared/use-settled';
import { awaitsMark, boardTileStatus, isSolvedBefore, splitParts } from './board-logic';
import { nobodyLine } from './nobody-line';
import { ParticipantRow } from './participant-row';
import { useClassRows } from './use-class-rows';

export type LessonPreviewProps = {
  lesson: LessonListItem;
  /** So many of its picks were lost (`useLostPicks`): they have failed, as in the row. */
  lost: number;
  /** The list's server-corrected clock. */
  now: number;
  /** Opens the lesson: on this student when his row was pressed. */
  onOpen: (studentId?: string) => void;
};

/**
 * The selected lesson itself in the panel next to the list (tablet): who is in it and how far he is, in the very rows of its page; of
 * one student — his numbers. The panel said the name and the time of the row once more, and under them it was empty down to its button.
 *
 * Read with the query of the page itself, which then opens at once; asked for when the choice has settled. Until it has come, and when it
 * does not come, the panel says what the list knows: the selection and its failures. That there is no connection the list says already.
 * Give it `key={lesson.id}`.
 */
export function LessonPreview({ lesson, lost, now, onOpen }: LessonPreviewProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const settled = useSettled(lesson.id);
  const nobody = lesson.isOpen && lesson.participantsCount === 0;
  const board = useQuery({
    queryKey: qk('planner', 'getLessonBoard', lesson.id),
    queryFn: () => api.planner.getLessonBoard(lesson.id),
    enabled: settled !== null && !nobody,
  });

  // The list has been read again and tells something new of this lesson — somebody has signed up, a set is ready: the class is read too.
  const told = [lesson.status, lesson.participantsCount, lesson.readyCount, lesson.failedCount, lesson.pendingCount].join(' ');
  const heard = useRef(told);
  const { refetch } = board;
  useEffect(() => {
    if (heard.current === told) return;
    heard.current = told;
    if (!nobody) void refetch();
  }, [told, nobody, refetch]);

  if (nobody) {
    return (
      <Text variant="small" color="textMuted" style={styles.inset}>
        {lesson.status === 'FINISHED' ? nobodyLine(lesson, { dict, m }) : capitalized(dict.planner.lessonsList.nobodyEnrolled)}
      </Text>
    );
  }
  if (board.data) return <LessonClass lesson={board.data} now={now} onOpen={onOpen} />;

  const chips = lessonChips(lesson, lost);
  const names = m.planner.lessonsList;
  return (
    <View style={styles.waiting}>
      {chips.selecting || chips.errors !== null ? (
        <View style={styles.figures}>
          {chips.selecting ? <MetricPill label={names.selecting} value={format(m.common.numbers.doneOf, { done: chips.selecting.ready, total: chips.selecting.total })} /> : null}
          {chips.errors !== null ? <MetricPill label={names.errors} value={chips.errors} tone="danger" /> : null}
        </View>
      ) : null}
      {loadFailureOf(board) ? null : <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="lesson-preview-loading" />}
    </View>
  );
}

function LessonClass({ lesson, now, onOpen }: { lesson: LessonBoardModel; now: number; onOpen: LessonPreviewProps['onOpen'] }) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const lostMarks = new Map(useLostMarks(`lesson:${lesson.id}`).map((mark) => [mark.key, mark] as const));
  const { rowsById, isUnseen, signals } = useClassRows(lesson, lesson.participants, now, lostMarks);
  const only = lesson.participants.length === 1 ? lesson.participants[0] : undefined;

  if (lesson.participants.length === 0) {
    return (
      <Text variant="small" color="textMuted" style={styles.inset}>
        {nobodyLine(lesson, { dict, m })}
      </Text>
    );
  }
  if (!only) {
    return (
      <View testID="lesson-preview-class">
        {lesson.participants.flatMap((participant, index) => {
          const entry = rowsById.get(participant.id);
          if (!entry) return [];
          return [
            <ParticipantRow
              key={participant.id}
              row={entry.row}
              view={entry.view}
              unseen={entry.unseen}
              lessonStatus={lesson.status}
              planPending={entry.planState.pending}
              divider={index < lesson.participants.length - 1}
              onPress={() => onOpen(participant.studentId)}
            />,
          ];
        })}
      </View>
    );
  }

  const entry = rowsById.get(only.id);
  if (only.items.length === 0) {
    if (entry?.planState.pending) return <LoadingState variant="spinner" accessibilityLabel={dict.planner.lessonBoard.aiSelecting} testID="lesson-preview-selecting" />;
    const failed = entry?.signal?.kind === 'planFailed' ? signals.signalView(entry.signal, entry.row) : null;
    // Over, and it had no numbers: whether he was there is all there is to say, as in the row of a class.
    const attendance = entry?.view.attendance;
    return (
      <Text
        variant={attendance?.toMark ? 'smallStrong' : 'small'}
        color={failed?.color ?? (attendance?.toMark ? 'textStrong' : 'textMuted')}
        style={styles.inset}
        testID="lesson-preview-no-numbers"
      >
        {failed?.text ?? attendance?.text ?? dict.planner.lessonBoard.overview.noNumbers}
      </Text>
    );
  }
  const { main, extra } = splitParts(only.items);
  return (
    <View style={styles.inset}>
      <SetPreview
        tiles={[...main, ...extra].map((item) => ({
          key: item.id,
          label: item.number,
          status: boardTileStatus(item),
          waiting: awaitsMark(item),
          unseen: isUnseen(item),
          skipped: item.result === 'SKIPPED',
          solvedBefore: isSolvedBefore(item, lesson.status),
        }))}
        accessibilityLabel={[format(m.planner.lessonsList.openLesson, { title: lesson.nameNearTime }), ...(entry?.view.label ?? [])].join(', ')}
        onPress={() => onOpen()}
        testID="lesson-preview-numbers"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  waiting: { gap: t.space.md, paddingHorizontal: t.space.card },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  inset: { paddingHorizontal: t.space.card },
}));
