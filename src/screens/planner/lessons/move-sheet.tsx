import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { useDateTimeLabels } from '@/components/date-time';
import { parseLocalDateTimeInput, toLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, DateTimeField, Text } from '@/ui';

import type { LessonMenuLesson } from '../shared/lesson-menu';
import { QuestionRefusal } from '../shared/question-refusal';
import { moveReady } from './board-logic';
import { BusyNotice } from './busy-notice';

export type MoveSheetProps = {
  visible: boolean;
  /** The lesson being moved: where it stands now, and how long it is — it does not stand in its own way. */
  lesson: Pick<LessonMenuLesson, 'id' | 'startsAt' | 'durationMinutes' | 'taken' | 'student'>;
  /** Which lesson it is and when, over a list; nothing over its own page, whose header says it. */
  subtitle?: string;
  /** «Кирилл Зайцев получит уведомление» (`toldLine`); null — nobody is in the lesson. */
  told: string | null;
  pending: boolean;
  /** Why the last press did not work: the picked time stays in the field, and the button is the retry. */
  error: string | null;
  /** The lesson's limit is cooling down: seconds until it may be pressed again. */
  waitSeconds: number;
  onClose: () => void;
  onClosed: () => void;
  /** The new start as an ISO instant (read from the device wall clock of the picker). */
  onSubmit: (startsAtIso: string) => void;
};

/**
 * «Перенести» of a timed lesson that has not begun (93-sync-lessons §2.7.3), the same over its page and over every list (102 · 3.1): the
 * date-time field, opened on the current start (the time must be picked; a past one, or the current start, cannot be sent) and
 * «Сохранить время». The sheet's close is the cancel. The server tells the students about the move, and that stands here from the
 * opening on: a consequence is no hint (98 O10). While the new time is being saved the sheet stays; it leaves a page with the new day.
 * Refused, it stays too, and says over its button where the lesson stands.
 */
export function MoveSheet({ visible, lesson, subtitle, told, pending, error, waitSeconds, onClose, onClosed, onSubmit }: MoveSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const labels = useDateTimeLabels();
  const student = useOnlyStudent(lesson, visible);
  // The field opens on the current start, as the site's «Перенести» does: a move by half an hour adjusts it
  // instead of picking the day and the time again. Unchanged, it cannot be sent (`moveReady`).
  const current = toLocalDateTimeInput(lesson.startsAt, zone);
  const [field, setField] = useState({ value: current, stood: current, visible });
  if (visible !== field.visible) {
    setField({ value: visible ? current : field.value, stood: current, visible });
  } else if (visible && current !== field.stood) {
    // A colleague has moved it meanwhile: a field nobody has touched goes along, or the old time in it would look picked.
    setField({ value: field.value === field.stood ? current : field.value, stood: current, visible });
  }
  const { value } = field;
  const setValue = (next: string) => setField((shown) => ({ ...shown, value: next }));
  const ready = moveReady(value, lesson.startsAt, undefined, zone);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      dismissible={!pending}
      closeLabel={m.common.actions.close}
      title={t.move}
      subtitle={subtitle}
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
          durationMinutes={lesson.durationMinutes}
          exceptId={lesson.id}
          movedFrom={lesson.startsAt}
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

/**
 * The only student of the lesson: he may have one with another teacher at the new time (`BusyNotice`). The lists know his name alone, so over
 * a list the page of the lesson is asked who he is; until it has come nothing is said of him. A developer is told of no clashes.
 */
function useOnlyStudent({ id, taken, student }: MoveSheetProps['lesson'], visible: boolean): { id: string; name: string } | null {
  const api = useApi();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const board = useQuery({
    queryKey: qk('planner', 'getLessonBoard', id),
    queryFn: () => api.planner.getLessonBoard(id),
    enabled: visible && isTeacher && student === undefined && taken === 1,
  });
  if (student !== undefined) return student;
  const participants = taken === 1 ? (board.data?.participants ?? []) : [];
  const only = participants.length === 1 ? participants[0] : undefined;
  return only ? { id: only.studentId, name: only.studentName } : null;
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md },
  footer: { gap: t.space.sm },
}));
