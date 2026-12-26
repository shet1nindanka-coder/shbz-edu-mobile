import { useState } from 'react';

import { useDateTimeLabels, useDeadlineSuggestion } from '@/components/date-time';
import { parseLocalDateTimeInput, toLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { BottomSheet, Button, DateTimeField } from '@/ui';

import { moveReady } from '../lessons/board-logic';

export type DraftDeadlineSheetProps = {
  visible: boolean;
  /** The deadline now: the field opens on it, and the same instant again cannot be sent. */
  deadlineAt: string | null;
  pending: boolean;
  /** The draft's limit is cooling down. */
  disabled: boolean;
  onClose: () => void;
  /** The new deadline as an ISO instant (read from the device wall clock of the picker). */
  onSubmit: (deadlineAt: string) => void;
};

/**
 * «Новый срок сдачи» of a draft (97-sync-staff §2.7), built like «Перенести» of a lesson: the date-time field on the
 * current deadline and «Сохранить срок»; the sheet's close is the cancel. Homework already issued keeps its own deadline.
 */
export function DraftDeadlineSheet({ visible, deadlineAt, pending, disabled, onClose, onSubmit }: DraftDeadlineSheetProps) {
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
      closeLabel={m.common.actions.close}
      title={t.deadlinePanel}
      footer={
        <Button
          label={t.deadlineSave}
          leftIcon="calendarCheck"
          fullWidth
          loading={pending}
          disabled={!ready || disabled}
          onPress={() => {
            const instant = parseLocalDateTimeInput(value, zone);
            if (ready && instant) onSubmit(instant.toISOString());
          }}
          testID="draft-deadline-submit"
        />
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
