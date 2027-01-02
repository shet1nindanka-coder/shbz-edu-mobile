import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { IsoDateTime, LessonBankTopic } from '@/api/types';
import { LessonNumberPicker, stillPicked, togglePickedId } from '@/components/lesson-number-picker';
import { pickedNumbersOf } from '@/components/picked-numbers';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { LIMITS } from '@/api/types/limits';
import { planItemsRoom } from '@/domain/plan-items-limit';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice } from '@/ui';

import { FormNotice, type FormNoticeValue } from '../shared/form-notice';
import { PickedSummary } from '../shared/picked-summary';
import { QuestionRefusal } from '../shared/question-refusal';
import { addPickerTopics } from './board-logic';

export type ManualAddSheetProps = {
  visible: boolean;
  /** Whose set gets the numbers: his marks, lessons and homework are said on the cards. The owner keeps him while the sheet slides away. */
  studentId: string | null;
  /** The title says him, as the AI pick's does. */
  studentName: string | null;
  /** Numbers already in the participant's set: they are not offered. */
  existingIds: readonly string[];
  /** How many numbers each part of the set holds now: a part takes at most 40 (owner 18.12.2026). */
  mainCount: number;
  extraCount: number;
  /** The student's active homework per number — the «уже в ДЗ до …» footnote. */
  inHomeworkUntil: Readonly<Record<string, IsoDateTime>>;
  /** The topic of the bank the sheet opens on: the one of this set (`topicOfSet`); null — nobody has a number yet, and it is the student's own. */
  topicOf: (bank: readonly LessonBankTopic[]) => string | null;
  /** The limit of the set saves is cooling down (`429`): the owner keeps it, a reopened sheet is still locked. */
  waitSeconds: number;
  onClose: () => void;
  /** The sheet has left the screen: the place to bring back the sheet it was opened from. */
  onClosed?: () => void;
  /**
   * The picked numbers, in the order they were picked, to the end of the main or the extra part. Resolves to null — they are in the set —
   * or to the words of the refusal: the sheet stays with everything picked, and the same button is the retry.
   */
  onAdd: (homeworkNumberIds: string[], toExtra: boolean) => Promise<string | null>;
};

/** The shared number bank changes rarely: one read serves every board of the session. */
const BANK_STALE_MS = 10 * 60 * 1000;

/**
 * «+ Добавить номер» (93-sync-lessons §2.7.7; 94 R18): the one number picker of the platform over the bank
 * minus the student's numbers — a topic select and the grid of cards with statements, his mark and where else he has the number already
 * («уже в ДЗ до …», «На занятии вчера, ещё без отметки») — with several numbers picked at once, then «В основную» /
 * «В доп.». The whole set is saved (`saveLessonItems`). A part that cannot take the picked numbers is locked and the
 * line above the buttons says how many places it has left; when neither can take one more, nothing else is picked. It waits for the
 * answer: closed at the press, ten picked numbers were gone with the first lost connection. With nothing picked one button stands in the
 * place of the two: it names the missing step, and a press says how it is done.
 */
export function ManualAddSheet({ visible, studentId, studentName, existingIds, mainCount, extraCount, inHomeworkUntil, topicOf, waitSeconds, onClose, onClosed, onAdd }: ManualAddSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonManualAdd;
  const tc = dict.planner.lessonCompose;
  const common = dict.planner.common;

  /** The part the numbers are on their way to. */
  const [saving, setSaving] = useState<'main' | 'extra' | null>(null);
  // The set as it was at the press: the numbers that have just reached it stay picked while the sheet slides away.
  const [set, setSet] = useState({ existingIds, mainCount, extraCount });
  if (visible && saving === null && (set.existingIds !== existingIds || set.mainCount !== mainCount || set.extraCount !== extraCount)) {
    setSet({ existingIds, mainCount, extraCount });
  }

  const bank = useQuery({
    queryKey: qk('planner', 'getNumberBank'),
    queryFn: () => api.planner.getNumberBank(),
    enabled: visible,
    staleTime: BANK_STALE_MS,
  });
  const bankTopics = bank.data?.topics;
  const facts = useStudentNumberFacts(studentId, visible);
  const { statusOf, noteOf, isGiven } = facts;
  // The topic is chosen once, and a line must not come under a card that is being read; while the sheet slides away nothing is asked.
  const settled = facts.settled || !visible;
  const topics = useMemo(
    () => (bankTopics && settled ? addPickerTopics(bankTopics, set.existingIds, inHomeworkUntil, { statusOf, noteOf, isGiven }) : null),
    [bankTopics, settled, set.existingIds, inHomeworkUntil, statusOf, noteOf, isGiven],
  );

  const [pickedIds, setPickedIds] = useState<readonly string[]>([]);
  // A number that has meanwhile reached the set (another device, an AI pick) is no longer offered, and no longer picked.
  const left = visible && saving === null ? stillPicked(pickedIds, set.existingIds) : pickedIds;
  if (left !== pickedIds) setPickedIds(left);
  const offered = useMemo(() => new Set(topics?.flatMap((topic) => topic.numbers.map((number) => number.id)) ?? []), [topics]);
  const picked = useMemo(() => pickedIds.filter((id) => offered.has(id)), [pickedIds, offered]);

  const room = planItemsRoom(set.mainCount, set.extraCount);
  const mainBlocked = picked.length > room.main;
  const extraBlocked = picked.length > room.extra;
  const limits = [
    mainBlocked ? format(t.mainRoomLeft, { n: room.main }) : null,
    extraBlocked ? format(t.extraRoomLeft, { n: room.extra }) : null,
    picked.length >= room.pick ? format(tc.limitReached, { max: LIMITS.maxItemsPerPart }) : null,
  ].flatMap((line) => (line ? [line] : []));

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

  const add = async (toExtra: boolean) => {
    if (saving !== null || picked.length === 0 || (toExtra ? extraBlocked : mainBlocked)) return;
    setRefusal(null);
    setSaving(toExtra ? 'extra' : 'main');
    setSent(picked);
    const refused = await onAdd(picked, toExtra);
    setSaving(null);
    if (refused === null) onClose();
    else setRefusal(refused);
  };
  // Only the answer was lost: all of them are in the set that has been read again, and there is nothing left to press.
  const arrived = visible && refusal !== null && sent.every((id) => set.existingIds.includes(id)) && picked.length === 0;
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (arrived) close.current();
  }, [arrived]);

  const blocked = saving !== null || picked.length === 0 || waitSeconds > 0;

  return (
    <BottomSheet
      visible={visible}
      // Also on blur: numbers on their way keep the sheet, their answer has no other place.
      onClose={() => {
        if (saving === null) onClose();
      }}
      dismissible={saving === null}
      onClosed={() => {
        setPickedIds([]);
        setRefusal(null);
        setAsk(null);
        onClosed?.();
      }}
      closeLabel={m.common.actions.close}
      title={[t.label, studentName].filter(Boolean).join(' · ')}
      footer={
        <View style={styles.footer}>
          <QuestionRefusal error={refusal} seconds={waitSeconds} testID="lesson-add-refusal" />
          <FormNotice value={ask} onDismiss={() => setAsk(null)} testID="lesson-add" />
          <PickedSummary
            numbers={pickedNumbersOf(topics ?? [], picked)}
            onRemove={(id) => choose((current) => current.filter((entry) => entry !== id))}
            limits={limits}
            disabled={saving !== null}
            onClear={() => choose(() => [])}
            testID="lesson-add"
          />
          {picked.length === 0 && saving === null ? (
            <Button
              label={m.common.actions.pickNumbers}
              fullWidth
              // A bank that is not there yet, a full set and a cool-down say so themselves.
              disabled={topics === null || room.pick <= 0 || waitSeconds > 0}
              onPress={() => setAsk({ tone: 'ask', text: m.common.actions.tickNumbers })}
              testID="lesson-add-pick"
            />
          ) : (
            <View style={styles.buttons}>
              <Button label={t.toMain} loading={saving === 'main'} disabled={blocked || mainBlocked} onPress={() => add(false)} testID="lesson-add-to-main" style={styles.button} />
              <Button label={t.toExtra} variant="outline" loading={saving === 'extra'} disabled={blocked || extraBlocked} onPress={() => add(true)} testID="lesson-add-to-extra" style={styles.button} />
            </View>
          )}
        </View>
      }
      testID="lesson-add-sheet"
    >
      {topics ? (
        <LessonNumberPicker
          topics={topics}
          initialTopicId={(bankTopics ? topicOf(bankTopics) : null) ?? facts.openingTopicId}
          selectedIds={picked}
          taken={pickedNumbersOf(bankTopics ?? [], set.existingIds).map(({ number }) => number)}
          onToggle={(id) => choose((current) => togglePickedId(current, id))}
          remaining={room.pick - picked.length}
          disabled={saving !== null}
          layout="inline"
          testID="lesson-add"
        />
      ) : bank.isError || bank.fetchStatus === 'paused' ? (
        // A paused read = no connection and no cached bank.
        <Notice
          tone="error"
          text={bank.isError ? errorText(bank.error, m.planner.lessonBoard.bankFailed) : dict.connection.offlineAny}
          action={<Button label={common.retry} size="sm" variant="outline" loading={bank.isFetching} onPress={() => void bank.refetch()} testID="lesson-add-retry" />}
          testID="lesson-add-error"
        />
      ) : (
        <LoadingState variant="spinner" accessibilityLabel={m.planner.lessonBoard.bankLoading} testID="lesson-add-loading" />
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.xs },
  buttons: { flexDirection: 'row', gap: t.space.md },
  button: { flex: 1 },
}));
