import { View } from 'react-native';

import { parseLocalDateTimeInput, zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, DateTimeField, Text } from '@/ui';

import { useDateTimeLabels } from '@/components/date-time';

import { QuestionRefusal } from '../shared/question-refusal';
import { moveReady } from './board-logic';

/** What has been picked and not sent yet. It lives with the page: a tablet that is turned or split draws the banner anew. */
export type SchedulePick = { value: string; dateOpen: boolean };

export const NO_SCHEDULE_PICK: SchedulePick = { value: '', dateOpen: false };

export type ScheduleBannerProps = {
  pick: SchedulePick;
  onPick: (patch: Partial<SchedulePick>) => void;
  pending: boolean;
  /** Why the last press did not work: the picked time stays in the field. */
  error: string | null;
  /** The schedule limit is cooling down: seconds until it may be pressed again. */
  waitSeconds: number;
  /** «Кирилл Зайцев получит уведомление» (`toldLine`); null — nobody hears of the time. */
  told: string | null;
  /** `startsAt` as an ISO instant (read from the device wall clock of the picker). */
  onSchedule: (startsAtIso: string) => void;
};

/** «Понедельник, 28 декабря, 15:00» whole. */
const FIELD_WIDTH = 320;

/**
 * "The lesson has no time" (docs/spec/05-teacher-lessons-plans.md §1.3 banners; 93-sync-lessons §2.7.3): an
 * unscheduled lesson never starts and never reaches the students' "Lesson" tab, so the board offers to set
 * its time — a date field named «Дата и время занятия» (the device's own zone; the time must be picked, a
 * past one is refused) and its button. Until the time is complete the button is «Поставить время» and opens that field, as in a new
 * lesson: a grey «Назначить время» said nothing. Whom the server writes to is said, as under «Перенести»; why the time matters is a
 * hint (off by default).
 */
export function ScheduleBanner({ pick, onPick, pending, error, waitSeconds, told, onSchedule }: ScheduleBannerProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const labels = useDateTimeLabels();
  const { value, dateOpen } = pick;
  const setDateOpen = (open: boolean) => onPick({ dateOpen: open });
  const instant = moveReady(value, null, undefined, zone) ? parseLocalDateTimeInput(value, zone) : null;
  // The one name of the field: the time is the device's own, so no zone is said.
  const name = t.dateTimeAria;

  const field = (
    <DateTimeField
      value={value}
      onChange={(next) => onPick({ value: next })}
      today={() => zonedDayKey(Date.now(), zone)}
      placeholder={name}
      accessibilityLabel={name}
      labels={labels}
      locale={locale}
      requireTime
      open={dateOpen}
      onOpenChange={setDateOpen}
      disabled={pending}
      testID="lesson-schedule-value"
    />
  );
  const toldLine = told ? (
    <Text variant="small" color="textMuted" testID="lesson-schedule-told">
      {told}
    </Text>
  ) : null;
  const refusal = <QuestionRefusal error={error} seconds={waitSeconds} testID="lesson-schedule" />;
  const submit =
    instant === null && !pending ? (
      <Button label={m.planner.lessonNew.setTime} variant="outline" leftIcon="calendar" onPress={() => setDateOpen(true)} testID="lesson-schedule-set-time" style={styles.submit} />
    ) : (
      <Button
        label={pending ? t.scheduling : t.schedule}
        variant="outline"
        leftIcon="calendarCheck"
        loading={pending}
        disabled={waitSeconds > 0}
        onPress={() => {
          if (instant) onSchedule(instant.toISOString());
        }}
        testID="lesson-schedule-submit"
        style={styles.submit}
      />
    );

  return (
    <Card style={styles.card} testID="lesson-schedule-banner">
      {theme.tablet ? (
        // One row: a field as wide as the window and a button under it took a sixth of a lying tablet away from the class.
        <>
          <View style={styles.row}>
            <View style={styles.field}>{field}</View>
            <View style={styles.told}>{toldLine}</View>
            {submit}
          </View>
          {refusal}
        </>
      ) : (
        <>
          {field}
          {toldLine}
          {refusal}
          {submit}
        </>
      )}
      <Hint>
        <Text variant="small" color="textMuted">
          {m.planner.lessonBoard.noTime}
        </Text>
      </Hint>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  submit: { alignSelf: t.tablet ? 'center' : 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  field: { width: FIELD_WIDTH },
  told: { flex: 1, minWidth: 0 },
}));
