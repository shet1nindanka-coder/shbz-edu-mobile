import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { HomeworkPlanParticipant, LessonBankTopic } from '@/api/types';
import { LIMITS } from '@/api/types/limits';
import { LessonNumberPicker, stillPicked, togglePickedId } from '@/components/lesson-number-picker';
import { pickedNumbersOf } from '@/components/picked-numbers';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice } from '@/ui';

import { FormNotice, type FormNoticeValue } from '../shared/form-notice';
import { PickedSummary } from '../shared/picked-summary';
import { QuestionRefusal } from '../shared/question-refusal';
import { draftPickerTopics, draftRoom, setNumberIds } from './drafts-logic';

export type DraftAddSheetProps = {
  visible: boolean;
  /** Whose set gets the numbers: his marks and active homework are said on the cards. */
  participant: HomeworkPlanParticipant | null;
  /** The topics of the draft: they come first. */
  topicIds: readonly string[];
  /**
   * The topic of the bank the sheet opens on: of this set, of an empty one — of what it was asked for; null — the draft's own, and of a
   * draft without numbers the one the student works on now.
   */
  topicOf: (bank: readonly LessonBankTopic[]) => string | null;
  /** The limit of the set saves is cooling down (`429`). */
  waitSeconds: number;
  onClose: () => void;
  /** The sheet has left the screen: the place to bring back the sheet it was opened from. */
  onClosed?: () => void;
  /** Null — they are in the set, else the words of the refusal: the sheet stays with everything picked (`ManualAddSheet`). */
  onAdd: (homeworkNumberIds: string[]) => Promise<string | null>;
};

const NO_NUMBERS: readonly string[] = [];

/** The shared number bank changes rarely: one read serves every board of the session. */
const BANK_STALE_MS = 10 * 60 * 1000;

/**
 * «+ Добавить номер» of a homework draft (97-sync-staff §2.7): the one number picker of the platform over the bank minus the
 * numbers of the set, several at once, with the student's marks. A counted number is dimmed and says why: the homework
 * would be refused with it. One that stands on a lesson without a mark yet, or in a homework that is overdue, says so and can be picked:
 * a number was given home on the very day it had been handed in on a lesson. It waits for the answer, as the sheet of a lesson does. With
 * nothing picked the button names the missing step, and a press says how it is done.
 */
export function DraftAddSheet({ visible, participant: asked, topicIds, topicOf, waitSeconds, onClose, onClosed, onAdd }: DraftAddSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const solvedBlocked = dict.planner.homeworkPlans.board.solvedBlocked;

  const [saving, setSaving] = useState(false);
  // The set as it was at the press: the numbers that have just reached it stay picked while the sheet slides away.
  const [participant, setParticipant] = useState(asked);
  if (visible && !saving && participant !== asked) setParticipant(asked);

  const bank = useQuery({
    queryKey: qk('planner', 'getNumberBank'),
    queryFn: () => api.planner.getNumberBank(),
    enabled: visible,
    staleTime: BANK_STALE_MS,
  });
  const bankTopics = bank.data?.topics;
  const facts = useStudentNumberFacts(participant?.studentId ?? null, visible);
  const { noteOf, isGiven } = facts;
  // The topic is chosen once, and a line must not come under a card that is being read; while the sheet slides away nothing is asked.
  const settled = facts.settled || !visible;
  const topics = useMemo(
    () =>
      bankTopics && participant && settled
        ? draftPickerTopics(
            bankTopics,
            { topicIds, existingIds: setNumberIds(participant.items), statuses: participant.statuses, inHomeworkUntil: participant.inHomeworkUntil, noteOf, isGiven },
            solvedBlocked,
          )
        : null,
    [bankTopics, participant, settled, topicIds, noteOf, isGiven, solvedBlocked],
  );

  const [pickedIds, setPickedIds] = useState<readonly string[]>([]);
  // A number that has meanwhile reached the set (another device, an AI pick) is no longer offered, and no longer picked.
  const existingIds = participant ? setNumberIds(participant.items) : NO_NUMBERS;
  const left = visible && !saving ? stillPicked(pickedIds, existingIds) : pickedIds;
  if (left !== pickedIds) setPickedIds(left);
  const offered = useMemo(() => new Set(topics?.flatMap((topic) => topic.numbers.map((number) => number.id)) ?? []), [topics]);
  const picked = useMemo(() => pickedIds.filter((id) => offered.has(id)), [pickedIds, offered]);
  const room = draftRoom(participant?.items.length ?? 0);

  const [refusal, setRefusal] = useState<string | null>(null);
  /** What the last press has sent. */
  const [sent, setSent] = useState<readonly string[]>([]);
  const [ask, setAsk] = useState<FormNoticeValue | null>(null);
  /** A change of the choice: what was refused is not what is picked any more. */
  const choose = (next: (current: readonly string[]) => readonly string[]) => {
    setRefusal(null);
    setAsk(null);
    setPickedIds(next);
  };

  const add = async () => {
    if (saving || picked.length === 0) return;
    setRefusal(null);
    setSaving(true);
    setSent(picked);
    const refused = await onAdd(picked);
    setSaving(false);
    if (refused === null) onClose();
    else setRefusal(refused);
  };
  // Only the answer was lost: all of them are in the set that has been read again, and there is nothing left to press.
  const arrived = visible && refusal !== null && sent.every((id) => existingIds.includes(id)) && picked.length === 0;
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (arrived) close.current();
  }, [arrived]);

  return (
    <BottomSheet
      visible={visible}
      // Also on blur: numbers on their way keep the sheet, their answer has no other place.
      onClose={() => {
        if (!saving) onClose();
      }}
      dismissible={!saving}
      onClosed={() => {
        setPickedIds([]);
        setRefusal(null);
        setAsk(null);
        onClosed?.();
      }}
      closeLabel={m.common.actions.close}
      // Whose set it is, as in the AI pick; the owner keeps the participant while the sheet slides away.
      title={[dict.planner.lessonManualAdd.label, participant?.studentName].filter(Boolean).join(' · ')}
      footer={
        <View style={styles.footer}>
          <QuestionRefusal error={refusal} seconds={waitSeconds} testID="draft-add-refusal" />
          <FormNotice value={ask} onDismiss={() => setAsk(null)} testID="draft-add" />
          <PickedSummary
            numbers={pickedNumbersOf(topics ?? [], picked)}
            onRemove={(id) => choose((current) => current.filter((entry) => entry !== id))}
            limits={picked.length >= room ? [format(dict.planner.lessonCompose.limitReached, { max: LIMITS.maxItemsPerPart })] : []}
            disabled={saving}
            onClear={() => choose(() => [])}
            testID="draft-add"
          />
          {picked.length === 0 && !saving ? (
            <Button
              label={m.common.actions.pickNumbers}
              fullWidth
              // A bank that is not there yet, a full set and a cool-down say so themselves.
              disabled={topics === null || room <= 0 || waitSeconds > 0}
              onPress={() => setAsk({ tone: 'ask', text: m.common.actions.tickNumbers })}
              testID="draft-add-pick"
            />
          ) : (
            <Button label={dict.planner.common.add} leftIcon="plus" fullWidth loading={saving} disabled={picked.length === 0 || waitSeconds > 0} onPress={add} testID="draft-add-submit" />
          )}
        </View>
      }
      testID="draft-add-sheet"
    >
      {topics ? (
        <LessonNumberPicker
          topics={topics}
          initialTopicId={(bankTopics ? topicOf(bankTopics) : null) ?? (topicIds.length === 0 ? facts.openingTopicId : null)}
          selectedIds={picked}
          taken={participant ? pickedNumbersOf(bankTopics ?? [], setNumberIds(participant.items)).map(({ number }) => number) : undefined}
          onToggle={(id) => choose((current) => togglePickedId(current, id))}
          remaining={room - picked.length}
          disabled={saving}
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
