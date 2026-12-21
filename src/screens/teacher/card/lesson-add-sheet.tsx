import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import { LessonNumberPicker, togglePickedId } from '@/components/lesson-number-picker';
import { loadFailureOf } from '@/components/load-failure';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, LoadingState, Notice, Text } from '@/ui';

import { bankPickerTopics } from './lessons-logic';

export type LessonAddSheetProps = {
  visible: boolean;
  /** Numbers already in the set: they are not offered. */
  existingIds: readonly string[];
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
 * picked and adds them «В основную» or «В доп.» in one write.
 */
export function LessonAddSheet({ visible, existingIds, onClose, onAdd }: LessonAddSheetProps) {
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

  const add = (toExtra: boolean) => {
    if (picked.length === 0) return;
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
          <View style={styles.buttons}>
            <Button
              label={t.toMain}
              leftIcon="plus"
              size="lg"
              disabled={picked.length === 0}
              onPress={() => add(false)}
              testID="student-lesson-add-main"
              style={styles.footerButton}
            />
            <Button
              label={t.toExtra}
              leftIcon="plus"
              size="lg"
              variant="outline"
              disabled={picked.length === 0}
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
          selectedIds={picked}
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
