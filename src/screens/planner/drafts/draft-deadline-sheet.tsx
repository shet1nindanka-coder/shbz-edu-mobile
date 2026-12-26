import { useState } from 'react';
import { View } from 'react-native';

import { useDateTimeLabels, useDeadlineSuggestion } from '@/components/date-time';
import { parseLocalDateTimeInput, toLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, DateTimeField } from '@/ui';

import { moveReady } from '../lessons/board-logic';
import { QuestionRefusal } from '../shared/question-refusal';

export type DraftDeadlineSheetProps = {
  visible: boolean;
  /** The deadline now: the field opens on it, and the same instant again cannot be sent. */
  deadlineAt: string | null;
  pending: boolean;
  /** Why the last press did not work: the picked time stays in the field, and the button is the retry. */
  error: string | null;
  /** The draft's limit is cooling down: seconds until it may be pressed again. */
  waitSeconds: number;
  onClose: () => void;
  /** The new deadline as an ISO instant (read from the device wall clock of the picker). */
  onSubmit: (deadlineAt: string) => void;
};

/**
 * «Новый срок сдачи» of a draft (97-sync-staff §2.7), built like «Перенести» of a lesson: the date-time field on the
 * current deadline and «Сохранить срок»; the sheet's close is the cancel. Homework already issued keeps its own deadline. Refused, it
 * stays with the picked time and says why over its button.
 */
export function DraftDeadlineSheet({ visible, deadlineAt, pending, error, waitSeconds, onClose, onSubmit }: DraftDeadlineSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const labels = useDateTimeLabels();
  const suggestion = useDeadlineSuggestion();
  const current = toLocalDateTimeInput(deadlineAt, zone);
  const [value, setValue] = useState(current);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) setValue(current);
  }
  const ready = moveReady(value, deadlineAt, undefined, zone);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      dismissible={!pending}
      closeLabel={m.common.actions.close}
      title={t.deadlinePanel}
      footer={
        <View style={styles.footer}>
          <QuestionRefusal error={error} seconds={waitSeconds} testID="draft-deadline" />
          <Button
            label={t.deadlineSave}
            leftIcon="calendarCheck"
            fullWidth
            loading={pending}
            disabled={!ready || waitSeconds > 0}
            onPress={() => {
              const instant = parseLocalDateTimeInput(value, zone);
              if (ready && instant) onSubmit(instant.toISOString());
            }}
            testID="draft-deadline-submit"
          />
        </View>
      }
      testID="draft-deadline-sheet"
    >
      <DateTimeField
        value={value}
        onChange={setValue}
        today={() => zonedDayKey(Date.now(), zone)}
        disablePastDays
        placeholder={dict.planner.homeworkPlans.createForm.deadlinePlaceholder}
        accessibilityLabel={dict.planner.homeworkPlans.createForm.deadlineLabel}
        suggestion={suggestion}
        labels={labels}
        locale={locale}
        disabled={pending}
        testID="draft-deadline-value"
      />
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({ footer: { gap: t.space.sm } }));
