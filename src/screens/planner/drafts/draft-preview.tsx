import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { HomeworkPlanBoardModel, HomeworkPlanListItem } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';
import { correctedNow } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { LoadingState, MetricPill, Text } from '@/ui';

import { useClosedPlanAnswers } from '../shared/edit-answer';
import { planStateOf } from '../shared/plan-state';
import { SetPreview } from '../shared/set-preview';
import { useSettled } from '../shared/use-settled';
import { DraftParticipantRow } from './draft-participant-row';
import { failedPicks } from './drafts-logic';
import { useDraftCaptionText } from './use-draft-caption';

export type DraftPreviewProps = {
  plan: HomeworkPlanListItem;
  /** The clock of the list. */
  now: number;
  onOpen: () => void;
};

/**
 * The selected draft itself in the panel next to the list (tablet): for whom it is and how many numbers each has, in the very rows of its
 * page; of one student — his numbers. «0/3 Подбор» and an empty panel under it did not say what is in the homework.
 *
 * As `LessonPreview`: read with the query of the page, asked for once the choice has settled; until it has come, and when it does not come,
 * only that the AI has failed is said. Give it `key={plan.id}`.
 */
export function DraftPreview({ plan, now, onOpen }: DraftPreviewProps) {
  const styles = useStyles();
  const api = useApi();
  const { m } = useI18n();
  const settled = useSettled(plan.id);
  const board = useQuery({
    queryKey: qk('planner', 'getHomeworkPlanBoard', plan.id),
    queryFn: () => api.planner.getHomeworkPlanBoard(plan.id),
    enabled: settled !== null,
  });

  // The list has been read again and tells something new of this draft: a set is ready, or was issued on another device.
  const told = [plan.participantsCount, plan.readyCount, plan.failedCount, plan.pendingCount, plan.issuedCount, plan.soloItemsCount].join(' ');
  const heard = useRef(told);
  const { refetch } = board;
  useEffect(() => {
    if (heard.current === told) return;
    heard.current = told;
    void refetch();
  }, [told, refetch]);

  if (board.data) return <DraftClass plan={board.data} title={plan.title} now={correctedNow(board.data.serverNow, board.dataUpdatedAt, now)} onOpen={onOpen} />;
  return (
    <View style={styles.waiting}>
      {failedPicks(plan) > 0 ? (
        <View style={styles.figures}>
          <MetricPill label={m.planner.lessonsList.errors} value={plan.failedCount} tone="danger" />
        </View>
      ) : null}
      {loadFailureOf(board) ? null : <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="draft-preview-loading" />}
    </View>
  );
}

function DraftClass({ plan, title, now, onOpen }: { plan: HomeworkPlanBoardModel; title: string; now: number; onOpen: () => void }) {
  const styles = useStyles();
  const { m } = useI18n();
  const captionOf = useDraftCaptionText();
  const closedAnswers = useClosedPlanAnswers(plan.id);
  const participants = plan.participants.map((participant) => {
    const planState = planStateOf(participant, now, participant.planRequestedAt);
    return { participant, pending: planState.pending, caption: captionOf(participant, planState, plan.deadlineAt, closedAnswers.isClosed(participant)) };
  });
  const [only] = participants;
  if (!only) return null;

  if (participants.length > 1) {
    return (
      <View testID="draft-preview-class">
        {participants.map(({ participant, pending, caption }, index) => (
          <DraftParticipantRow
            key={participant.id}
            participant={participant}
            caption={caption}
            planPending={pending}
            divider={index < participants.length - 1}
            onPress={onOpen}
          />
        ))}
      </View>
    );
  }

  const { participant, pending, caption } = only;
  if (participant.items.length === 0) {
    if (pending) return <LoadingState variant="spinner" accessibilityLabel={caption.text} testID="draft-preview-selecting" />;
    return (
      <Text variant="small" color={caption.attention ? 'redText' : 'textMuted'} style={styles.inset} testID="draft-preview-no-numbers">
        {caption.row}
      </Text>
    );
  }
  return (
    <View style={styles.inset}>
      <SetPreview
        tiles={participant.items.map((item) => ({ key: item.homeworkNumberId, label: item.number, status: item.studentStatus }))}
        accessibilityLabel={[format(m.planner.drafts.openDraft, { title }), participant.studentName, caption.text].join(', ')}
        onPress={onOpen}
        testID="draft-preview-numbers"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  waiting: { gap: t.space.md, paddingHorizontal: t.space.card },
  figures: { flexDirection: 'row' },
  inset: { paddingHorizontal: t.space.card },
}));
