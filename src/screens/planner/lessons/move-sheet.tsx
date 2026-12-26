import { useState } from 'react';
import { View } from 'react-native';

import { useDateTimeLabels } from '@/components/date-time';
import { parseLocalDateTimeInput, toLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, DateTimeField, Text } from '@/ui';

import { QuestionRefusal } from '../shared/question-refusal';
import { moveReady } from './board-logic';
import { BusyNotice } from './busy-notice';

export type MoveSheetProps = {
  visible: boolean;
  /** The lesson being moved and its length: it does not stand in its own way. */
  lessonId: string;
  durationMinutes: number;
  /** The current start: picking the same instant again changes nothing, so it cannot be sent. */
  currentStartsAt: string | null;
  /** «Кирилл Зайцев получит уведомление» (`toldLine`); null — nobody is in the lesson. */
  told: string | null;
  /** The only student: he may have a lesson with another teacher at the new time. */
  student: { id: string; name: string } | null;
  pending: boolean;
  /** Why the last press did not work: the picked time stays in the field, and the button is the retry. */
  error: string | null;
  /** The lesson's limit is cooling down: seconds until it may be pressed again. */
  waitSeconds: number;
  onClose: () => void;
  /** The new start as an ISO instant (read from the device wall clock of the picker). */
  onSubmit: (startsAtIso: string) => void;
};

/**
 * «Перенести» of a timed lesson that has not begun (93-sync-lessons §2.7.3): the date-time field, opened on
 * the current start (the time must be picked; a past one, or the current start, cannot be sent) and
 * «Сохранить время». The sheet's close is the cancel. The server tells the students about the move, and that stands here from the
 * opening on: a consequence is no hint (98 O10). While the new time is being saved the sheet stays; it leaves a header with the new day.
 * Refused, it stays too, and says over its button where the lesson stands.
 */
export function MoveSheet({ visible, lessonId, durationMinutes, currentStartsAt, told, student, pending, error, waitSeconds, onClose, onSubmit }: MoveSheetProps) {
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
      dismissible={!pending}
      closeLabel={m.common.actions.close}
      title={t.move}
      footer={
        <View style={styles.footer}>
          <QuestionRefusal error={error} seconds={waitSeconds} testID="lesson-move" />
          <Button
            label={pending ? t.scheduling : t.moveSubmit}
            leftIcon="calendarCheck"
            fullWidth
            loading={pending}
            disabled={!ready || waitSeconds > 0}
            onPress={() => {
              const instant = parseLocalDateTimeInput(value, zone);
              if (ready && instant) onSubmit(instant.toISOString());
            }}
            testID="lesson-move-submit"
          />
        </View>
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
        <BusyNotice
          startsAt={value}
          durationMinutes={durationMinutes}
          exceptId={lessonId}
          movedFrom={currentStartsAt}
          student={student}
          onPick={setValue}
          testID="lesson-move-busy"
        />
        {told ? (
          <Text variant="small" color="textMuted" testID="lesson-move-told">
            {told}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md },
  footer: { gap: t.space.sm },
}));
