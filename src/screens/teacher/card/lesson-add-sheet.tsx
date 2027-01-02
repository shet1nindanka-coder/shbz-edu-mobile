import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { LessonNumberPicker, stillPicked, togglePickedId } from '@/components/lesson-number-picker';
import { loadFailureOf } from '@/components/load-failure';
import { PickedNumbers, pickedNumbersOf } from '@/components/picked-numbers';
import { RetryWaitLine, type RetryWait } from '@/components/retry-wait';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { MAX_PLAN_ITEMS } from '@/domain/lesson-plan';
import { planItemsRoom } from '@/domain/plan-items-limit';
import { topicOfSet } from '@/domain/topic-of-set';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice, Text } from '@/ui';

import { bankPickerTopics } from './lessons-logic';

export type LessonAddSheetProps = {
  visible: boolean;
  /** Whose set gets the numbers: his marks, lessons and homework are said on the cards, and the sheet is called by him. */
  studentId: string;
  studentName: string;
  /** Numbers already in the set: they are not offered. */
  existingIds: readonly string[];
  /** How many numbers the main and the extra part hold already: each takes at most 40. */
  mainCount: number;
  extraCount: number;
  /** Saves of the set are cooling down after a refusal that named a wait. */
  wait: RetryWait;
  onClose: () => void;
  /** The picked numbers, in the order they were picked, to the main or to the extra part — one write. Null — saved, else why it was not. */
  onAdd: (homeworkNumberIds: string[], toExtra: boolean) => Promise<string | null>;
};

/** The shared number bank changes rarely: one read serves every sheet of the session. */
const BANK_STALE_MS = 10 * 60 * 1000;

/**
 * «+ Добавить номер» of the lessons segment (the site's `LessonManualAdd`, 93 §2.13.4): the one number grid
 * of the platform (`LessonNumberPicker`, 94 R18) — the topic select and the cards with their statements, the
 * student's mark and where else he has the number already, the numbers of the set left out — with several numbers picked at once. The footer names those that
 * are picked and adds them «В основную» or «В доп.» in one write; with nothing picked one button stands in the place of the two and names the missing
 * step, as in the same sheet of a lesson («Выбрать номера», round 10). A part holds at most 40 numbers (owner 18.12.2026):
 * one can pick as many as fit the emptier part, and the part they do not fit is locked with the places it has left.
 * The sheet waits for the answer: refused, it stays with the choice and says why over its buttons, and the button is the retry. It used
 * to close at the press, and ten picked numbers went with a lost connection.
 */
export function LessonAddSheet({ visible, studentId, studentName, existingIds, mainCount, extraCount, wait, onClose, onAdd }: LessonAddSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonManualAdd;

  const bank = useQuery({
    queryKey: qk('planner', 'getNumberBank'),
    queryFn: () => api.planner.getNumberBank(),
    enabled: visible,
    staleTime: BANK_STALE_MS,
  });
  const bankFailure = loadFailureOf(bank);
  const existingKey = existingIds.join(',');
  const facts = useStudentNumberFacts(studentId, visible);
  const { statusOf, inHomeworkUntil, noteOf } = facts;
  // The topic is chosen once, and a line must not come under a card that is being read; while the sheet slides away nothing is asked.
  const settled = facts.settled || !visible;
  const topics = useMemo(
    () => (bank.data && settled ? bankPickerTopics(bank.data.topics, existingKey ? existingKey.split(',') : [], { statusOf, inHomeworkUntil, noteOf }) : null),
    [bank.data, existingKey, settled, statusOf, inHomeworkUntil, noteOf],
  );

  /** The part that is being written to; null — nothing is. */
  const [adding, setAdding] = useState<'main' | 'extra' | null>(null);
  const [selected, setSelected] = useState<readonly string[]>([]);
  // A number that has meanwhile reached the set (another device, an AI pick) is no longer picked; one that has left the bank is not added.
  const left = visible && adding === null ? stillPicked(selected, existingIds) : selected;
  if (left !== selected) setSelected(left);
  const offered = useMemo(() => new Set(topics?.flatMap((topic) => topic.numbers.map((number) => number.id)) ?? []), [topics]);
  const picked = selected.filter((id) => offered.has(id));

  const room = planItemsRoom(mainCount, extraCount);
  const mainBlocked = picked.length > room.main;
  const extraBlocked = picked.length > room.extra;
  // Why a button is locked, in words; the general limit while both still take what is picked.
  const mainRoom = format(t.mainRoomLeft, { n: room.main });
  const extraRoom = format(t.extraRoomLeft, { n: room.extra });
  const limitNote =
    mainBlocked || extraBlocked
      ? [mainBlocked ? mainRoom : null, extraBlocked ? extraRoom : null].filter(Boolean).join(' · ')
      : picked.length >= room.pick
        ? format(dict.planner.lessonCompose.limitReached, { max: MAX_PLAN_ITEMS })
        : null;

  /** What the last press has sent. */
  const [sent, setSent] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** «Выбрать номера» was pressed: how it is done is said until the first number. */
  const [asks, setAsks] = useState(false);
  const choose = (id: string) => {
    setError(null);
    setAsks(false);
    setSelected((current) => togglePickedId(current, id));
  };
  const busy = adding !== null;
  const add = async (toExtra: boolean) => {
    if (busy || picked.length === 0 || (toExtra ? extraBlocked : mainBlocked)) return;
    setAdding(toExtra ? 'extra' : 'main');
    setSent(picked);
    setError(null);
    const refusal = await onAdd(picked, toExtra);
    setAdding(null);
    if (refusal === null) onClose();
    else setError(refusal);
  };
  // Only the answer was lost: the set, read again, has every one of them.
  const arrived = visible && error !== null && !busy && sent.every((id) => existingIds.includes(id)) && picked.length === 0;
  const finish = useEffectEvent(onClose);
  useEffect(() => {
    if (arrived) finish();
  }, [arrived]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => {
        setSelected([]);
        setError(null);
        setAsks(false);
      }}
      dismissible={!busy}
      closeLabel={m.common.actions.close}
      title={[t.label, studentName].filter(Boolean).join(' · ')}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error" text={error} testID="student-lesson-add-refused" /> : null}
          {asks && picked.length === 0 ? <Notice tone="neutral" text={m.common.actions.tickNumbers} testID="student-lesson-add-ask" /> : null}
          <RetryWaitLine wait={wait} testID="student-lesson-add-wait" />
          <PickedNumbers numbers={pickedNumbersOf(topics ?? [], picked)} onRemove={choose} disabled={busy} testID="student-lesson-add-picked" />
          {limitNote ? (
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="student-lesson-add-limit">
              {limitNote}
            </Text>
          ) : null}
          {picked.length === 0 && !busy ? (
            <Button
              label={m.common.actions.pickNumbers}
              size="lg"
              fullWidth
              // A bank that is not there yet, a full set and a cool-down say so themselves.
              disabled={topics === null || room.pick <= 0 || wait.waiting}
              onPress={() => setAsks(true)}
              testID="student-lesson-add-pick"
            />
          ) : (
            // No plus: the sheet is «Добавить номер», and on a small phone the glyph cut «В основную».
            <View style={styles.buttons}>
              <Button
                label={t.toMain}
                size="lg"
                loading={adding === 'main'}
                disabled={mainBlocked || adding === 'extra' || wait.waiting}
                accessibilityHint={mainBlocked ? mainRoom : undefined}
                onPress={() => void add(false)}
                testID="student-lesson-add-main"
                style={styles.footerButton}
              />
              <Button
                label={t.toExtra}
                size="lg"
                variant="outline"
                loading={adding === 'extra'}
                disabled={extraBlocked || adding === 'main' || wait.waiting}
                accessibilityHint={extraBlocked ? extraRoom : undefined}
                onPress={() => void add(true)}
                testID="student-lesson-add-extra"
                style={styles.footerButton}
              />
            </View>
          )}
        </View>
      }
      testID="student-lesson-add-sheet"
    >
      {topics ? (
        <LessonNumberPicker
          layout="inline"
          topics={topics}
          // The topic of the set, of an empty one that of the student (as on «Выдать»), not the first one of the bank.
          initialTopicId={(bank.data ? topicOfSet(bank.data.topics, existingIds) : null) ?? facts.openingTopicId}
          selectedIds={picked}
          remaining={room.pick - picked.length}
          disabled={busy}
          onToggle={choose}
          testID="student-lesson-add"
        />
      ) : bankFailure ? (
        <Notice
          tone="error"
          text={errorText(bankFailure.error, m.teacher.lessons.bankFailed)}
          action={
            <Button label={m.common.actions.retry} size="sm" variant="outline" loading={bank.isFetching} onPress={() => void bank.refetch()} testID="student-lesson-add-retry" />
          }
          testID="student-lesson-add-error"
        />
      ) : (
        <LoadingState variant="spinner" accessibilityLabel={m.teacher.lessons.bankLoading} testID="student-lesson-add-loading" />
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.sm },
  buttons: { flexDirection: 'row', gap: t.space.md },
  footerButton: { flex: 1 },
}));
