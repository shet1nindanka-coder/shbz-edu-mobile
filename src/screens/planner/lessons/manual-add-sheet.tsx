import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { IsoDateTime } from '@/api/types';
import { LessonNumberPicker, countSelectedTopics, togglePickedId } from '@/components/lesson-number-picker';
import { LIMITS } from '@/api/types/limits';
import { planItemsRoom } from '@/domain/plan-items-limit';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, IconButton, LoadingState, Notice, Text } from '@/ui';

import { addPickerTopics } from './board-logic';

export type ManualAddSheetProps = {
  visible: boolean;
  /** Numbers already in the participant's set: they are not offered. */
  existingIds: readonly string[];
  /** How many numbers each part of the set holds now: a part takes at most 40 (owner 18.12.2026). */
  mainCount: number;
  extraCount: number;
  /** The student's active homework per number — the «уже в ДЗ до …» footnote. */
  inHomeworkUntil: Readonly<Record<string, IsoDateTime>>;
  onClose: () => void;
  /** The sheet has left the screen: the place to bring back the sheet it was opened from. */
  onClosed?: () => void;
  /** The picked numbers, in the order they were picked, to the end of the main or the extra part. */
  onAdd: (homeworkNumberIds: string[], toExtra: boolean) => void;
};

/** The shared number bank changes rarely: one read serves every board of the session. */
const BANK_STALE_MS = 10 * 60 * 1000;

/**
 * «+ Добавить номер» (93-sync-lessons §2.7.7; 94 R18): the one number picker of the platform over the bank
 * minus the student's numbers — a topic select and the grid of cards with statements, no status badges (the
 * bank knows none), the «уже в ДЗ до …» footnote — with several numbers picked at once, then «В основную» /
 * «В доп.». The whole set is saved (`saveLessonItems`). A part that cannot take the picked numbers is locked and the
 * line above the buttons says how many places it has left; when neither can take one more, nothing else is picked.
 */
export function ManualAddSheet({ visible, existingIds, mainCount, extraCount, inHomeworkUntil, onClose, onClosed, onAdd }: ManualAddSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonManualAdd;
  const tc = dict.planner.lessonCompose;
  const common = dict.planner.common;

  const bank = useQuery({
    queryKey: qk('planner', 'getNumberBank'),
    queryFn: () => api.planner.getNumberBank(),
    enabled: visible,
    staleTime: BANK_STALE_MS,
  });
  const bankTopics = bank.data?.topics;
  const topics = useMemo(() => (bankTopics ? addPickerTopics(bankTopics, existingIds, inHomeworkUntil) : null), [bankTopics, existingIds, inHomeworkUntil]);

  const [pickedIds, setPickedIds] = useState<string[]>([]);
  // A number that has meanwhile reached the set (another device, an AI pick) is no longer offered.
  const offered = useMemo(() => new Set(topics?.flatMap((topic) => topic.numbers.map((number) => number.id)) ?? []), [topics]);
  const picked = useMemo(() => pickedIds.filter((id) => offered.has(id)), [pickedIds, offered]);
  const pickedTopics = topics ? countSelectedTopics(topics, picked) : 0;

  const room = planItemsRoom(mainCount, extraCount);
  const mainBlocked = picked.length > room.main;
  const extraBlocked = picked.length > room.extra;
  const limits = [
    mainBlocked ? format(t.mainRoomLeft, { n: room.main }) : null,
    extraBlocked ? format(t.extraRoomLeft, { n: room.extra }) : null,
    picked.length >= room.pick ? format(tc.limitReached, { max: LIMITS.maxItemsPerPart }) : null,
  ].flatMap((line) => (line ? [line] : []));

  const add = (toExtra: boolean) => {
    if (picked.length === 0 || (toExtra ? extraBlocked : mainBlocked)) return;
    onAdd(picked, toExtra);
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
      title={t.label}
      footer={
        <View style={styles.footer}>
          {picked.length > 0 ? (
            <View style={styles.summary}>
              <Text variant="small" color="textMuted" tabular style={styles.summaryText} testID="lesson-add-selected">
                {pickedTopics > 1 ? format(tc.selectedAcrossTopics, { n: picked.length, topics: pickedTopics }) : format(tc.selected, { n: picked.length })}
              </Text>
              <IconButton icon="close" accessibilityLabel={tc.clearSelection} onPress={() => setPickedIds([])} testID="lesson-add-clear" />
            </View>
          ) : null}
          {limits.length > 0 ? (
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="lesson-add-limit">
              {limits.join(' · ')}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <Button label={t.toMain} disabled={picked.length === 0 || mainBlocked} onPress={() => add(false)} testID="lesson-add-to-main" style={styles.button} />
            <Button label={t.toExtra} variant="outline" disabled={picked.length === 0 || extraBlocked} onPress={() => add(true)} testID="lesson-add-to-extra" style={styles.button} />
          </View>
        </View>
      }
      testID="lesson-add-sheet"
    >
      {topics ? (
        <LessonNumberPicker
          topics={topics}
          selectedIds={picked}
          onToggle={(id) => setPickedIds((current) => togglePickedId(current, id))}
          remaining={room.pick - picked.length}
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
  summary: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  summaryText: { flex: 1 },
  buttons: { flexDirection: 'row', gap: t.space.md },
  button: { flex: 1 },
}));
