import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkPlanParticipant, LessonBankTopic } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import { LessonNumberPicker, countSelectedTopics, togglePickedId } from '@/components/lesson-number-picker';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice } from '@/ui';

import { PickedSummary } from '../shared/picked-summary';
import { draftPickerTopics, draftRoom, setNumberIds } from './drafts-logic';

export type DraftAddSheetProps = {
  visible: boolean;
  /** Whose set gets the numbers: his marks and active homework are said on the cards. */
  participant: HomeworkPlanParticipant | null;
  /** The topics of the draft: they come first. */
  topicIds: readonly string[];
  /** The topic of the bank the sheet opens on: of this set, of an empty one — of what it was asked for; null — the first. */
  topicOf: (bank: readonly LessonBankTopic[]) => string | null;
  onClose: () => void;
  /** The sheet has left the screen: the place to bring back the sheet it was opened from. */
  onClosed?: () => void;
  onAdd: (homeworkNumberIds: string[]) => void;
};

/** The shared number bank changes rarely: one read serves every board of the session. */
const BANK_STALE_MS = 10 * 60 * 1000;

/**
 * «+ Добавить номер» of a homework draft (97-sync-staff §2.7): the one number picker of the platform over the bank minus the
 * numbers of the set, several at once, with the student's marks. A counted number is dimmed and says why: the homework
 * would be refused with it.
 */
export function DraftAddSheet({ visible, participant, topicIds, topicOf, onClose, onClosed, onAdd }: DraftAddSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const solvedBlocked = dict.planner.homeworkPlans.board.solvedBlocked;

  const bank = useQuery({
    queryKey: qk('planner', 'getNumberBank'),
    queryFn: () => api.planner.getNumberBank(),
    enabled: visible,
    staleTime: BANK_STALE_MS,
  });
  const bankTopics = bank.data?.topics;
  const topics = useMemo(
    () =>
      bankTopics && participant
        ? draftPickerTopics(
            bankTopics,
            { topicIds, existingIds: setNumberIds(participant.items), statuses: participant.statuses, inHomeworkUntil: participant.inHomeworkUntil },
            solvedBlocked,
          )
        : null,
    [bankTopics, participant, topicIds, solvedBlocked],
  );

  const [pickedIds, setPickedIds] = useState<string[]>([]);
  // A number that has meanwhile reached the set (another device, an AI pick) is no longer offered.
  const offered = useMemo(() => new Set(topics?.flatMap((topic) => topic.numbers.map((number) => number.id)) ?? []), [topics]);
  const picked = useMemo(() => pickedIds.filter((id) => offered.has(id)), [pickedIds, offered]);
  const room = draftRoom(participant?.items.length ?? 0);

  const add = () => {
    if (picked.length === 0) return;
    onAdd(picked);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => {
        setPickedIds([]);
        onClosed?.();
      }}
      closeLabel={m.common.actions.close}
      // Whose set it is, as in the AI pick; the owner keeps the participant while the sheet slides away.
      title={[dict.planner.lessonManualAdd.label, participant?.studentName].filter(Boolean).join(' · ')}
      footer={
        <View style={styles.footer}>
          <PickedSummary
            count={picked.length}
            topics={topics ? countSelectedTopics(topics, picked) : 0}
            limits={picked.length >= room ? [format(dict.planner.lessonCompose.limitReached, { max: LIMITS.maxItemsPerPart })] : []}
            onClear={() => setPickedIds([])}
            testID="draft-add"
          />
          <Button label={dict.planner.common.add} leftIcon="plus" fullWidth disabled={picked.length === 0} onPress={add} testID="draft-add-submit" />
        </View>
      }
      testID="draft-add-sheet"
    >
      {topics ? (
        <LessonNumberPicker
          topics={topics}
          initialTopicId={bankTopics ? topicOf(bankTopics) : null}
          selectedIds={picked}
          onToggle={(id) => setPickedIds((current) => togglePickedId(current, id))}
          remaining={room - picked.length}
          layout="inline"
          testID="draft-add"
        />
      ) : bank.isError || bank.fetchStatus === 'paused' ? (
        // A paused read = no connection and no cached bank.
        <Notice
          tone="error"
          text={bank.isError ? errorText(bank.error, m.planner.lessonBoard.bankFailed) : dict.connection.offlineAny}
          action={<Button label={dict.planner.common.retry} size="sm" variant="outline" loading={bank.isFetching} onPress={() => void bank.refetch()} testID="draft-add-retry" />}
          testID="draft-add-error"
        />
      ) : (
        <LoadingState variant="spinner" accessibilityLabel={m.planner.lessonBoard.bankLoading} testID="draft-add-loading" />
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.xs },
}));
