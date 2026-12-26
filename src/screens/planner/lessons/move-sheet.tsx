import { useState } from 'react';
import { View } from 'react-native';

import { useDateTimeLabels } from '@/components/date-time';
import { parseLocalDateTimeInput, toLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, DateTimeField, Text } from '@/ui';

import { moveReady } from './board-logic';
import { BusyNotice } from './busy-notice';

export type MoveSheetProps = {
  visible: boolean;
  /** The lesson being moved and its length: it does not stand in its own way. */
  lessonId: string;
  durationMinutes: number;
  /** The current start: picking the same instant again changes nothing, so it cannot be sent. */
  currentStartsAt: string | null;
  pending: boolean;
  /** The lesson's limit is cooling down. */
  disabled: boolean;
  onClose: () => void;
  /** The new start as an ISO instant (read from the device wall clock of the picker). */
  onSubmit: (startsAtIso: string) => void;
};

/**
 * «Перенести» of a timed lesson that has not begun (93-sync-lessons §2.7.3): the date-time field, opened on
 * the current start (the time must be picked; a past one, or the current start, cannot be sent) and
 * «Сохранить время». The sheet's close is the cancel. The students are told about the move by the server;
 * that is said only in a hint.
 */
export function MoveSheet({ visible, lessonId, durationMinutes, currentStartsAt, pending, disabled, onClose, onSubmit }: MoveSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const labels = useDateTimeLabels();
  // The field opens on the current start, as the site's «Перенести» does: a move by half an hour adjusts it
  // instead of picking the day and the time again. Unchanged, it cannot be sent (`moveReady`).
  const current = toLocalDateTimeInput(currentStartsAt, zone);
  const [value, setValue] = useState(current);
  const [shown, setShown] = useState(visible);
  if (visible !== shown) {
    setShown(visible);
    if (visible) setValue(current);
  }
  const ready = moveReady(value, currentStartsAt, undefined, zone);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={t.move}
      footer={
        <Button
          label={pending ? t.scheduling : t.moveSubmit}
          leftIcon="calendarCheck"
          fullWidth
          loading={pending}
          disabled={!ready || disabled}
          onPress={() => {
            const instant = parseLocalDateTimeInput(value, zone);
            if (ready && instant) onSubmit(instant.toISOString());
          }}
          testID="lesson-move-submit"
        />
      }
      testID="lesson-move-sheet"
    >
      <View style={styles.content}>
        <DateTimeField
          value={value}
          onChange={setValue}
          today={() => zonedDayKey(Date.now(), zone)}
          placeholder={t.dateTimeAria}
          accessibilityLabel={t.dateTimeAria}
          labels={labels}
          locale={locale}
          requireTime
          disabled={pending}
          testID="lesson-move-value"
        />
        <BusyNotice startsAt={value} durationMinutes={durationMinutes} exceptId={lessonId} onPick={setValue} testID="lesson-move-busy" />
        <Hint>
          <Text variant="small" color="textMuted">
            {t.moveHint}
          </Text>
        </Hint>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md },
}));
