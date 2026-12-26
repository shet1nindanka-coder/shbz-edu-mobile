import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { LessonNumberPicker, togglePickedId } from '@/components/lesson-number-picker';
import { loadFailureOf } from '@/components/load-failure';
import { MAX_PLAN_ITEMS } from '@/domain/lesson-plan';
import { planItemsRoom } from '@/domain/plan-items-limit';
import { topicOfSet } from '@/domain/topic-of-set';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice, Text } from '@/ui';

import { bankPickerTopics } from './lessons-logic';

export type LessonAddSheetProps = {
  visible: boolean;
  /** Numbers already in the set: they are not offered. */
  existingIds: readonly string[];
  /** How many numbers the main and the extra part hold already: each takes at most 40. */
  mainCount: number;
  extraCount: number;
  onClose: () => void;
  /** The picked numbers, in the order they were picked, to the main or to the extra part — one write. */
  onAdd: (homeworkNumberIds: string[], toExtra: boolean) => void;
};

/** The shared number bank changes rarely: one read serves every sheet of the session. */
const BANK_STALE_MS = 10 * 60 * 1000;

/**
 * «+ Добавить номер» of the lessons segment (the site's `LessonManualAdd`, 93 §2.13.4): the one number grid
 * of the platform (`LessonNumberPicker`, 94 R18) — the topic select and the cards with their statements, the
 * numbers already in the set left out — with several numbers picked at once. The footer says how many are
 * picked and adds them «В основную» or «В доп.» in one write. A part holds at most 40 numbers (owner 18.12.2026):
 * one can pick as many as fit the emptier part, and the part they do not fit is locked with the places it has left.
 */
export function LessonAddSheet({ visible, existingIds, mainCount, extraCount, onClose, onAdd }: LessonAddSheetProps) {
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
  const topics = useMemo(
    () => (bank.data ? bankPickerTopics(bank.data.topics, existingKey ? existingKey.split(',') : []) : null),
    [bank.data, existingKey],
  );

  const [selected, setSelected] = useState<readonly string[]>([]);
  // A number that left the bank (or joined the set meanwhile) is not added.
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

  const add = (toExtra: boolean) => {
    if (picked.length === 0 || (toExtra ? extraBlocked : mainBlocked)) return;
    onAdd(picked, toExtra);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => setSelected([])}
      closeLabel={m.common.actions.close}
      title={t.label}
      footer={
        <View style={styles.footer}>
          <Text variant="captionStrong" color={picked.length > 0 ? 'textStrong' : 'textMuted'} accessibilityLiveRegion="polite" testID="student-lesson-add-count">
            {format(dict.planner.lessonCompose.selected, { n: picked.length })}
          </Text>
          {limitNote ? (
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="student-lesson-add-limit">
              {limitNote}
            </Text>
          ) : null}
          {/* No plus: the sheet is «Добавить номер», and on a small phone the glyph cut «В основную». */}
          <View style={styles.buttons}>
            <Button
              label={t.toMain}
              size="lg"
              disabled={picked.length === 0 || mainBlocked}
              accessibilityHint={mainBlocked ? mainRoom : undefined}
              onPress={() => add(false)}
              testID="student-lesson-add-main"
              style={styles.footerButton}
            />
            <Button
              label={t.toExtra}
              size="lg"
              variant="outline"
              disabled={picked.length === 0 || extraBlocked}
              accessibilityHint={extraBlocked ? extraRoom : undefined}
              onPress={() => add(true)}
              testID="student-lesson-add-extra"
              style={styles.footerButton}
            />
          </View>
        </View>
      }
      testID="student-lesson-add-sheet"
    >
      {topics ? (
        <LessonNumberPicker
          layout="inline"
          topics={topics}
          // The topic of the set, not the first one of the bank.
          initialTopicId={bank.data ? topicOfSet(bank.data.topics, existingIds) : null}
          selectedIds={picked}
          remaining={room.pick - picked.length}
          onToggle={(id) => setSelected((current) => togglePickedId(current, id))}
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
