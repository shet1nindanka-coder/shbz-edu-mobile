import { View } from 'react-native';

import { RetryWaitLine } from '@/components/retry-wait';
import { useDateTimeLabels } from '@/components/date-time';
import { localDayKey, parentCallDayBounds, type ParentCallDayChoice } from '@/domain/parent-call-state';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, DateTimeField, Icon, Notice, Segmented, Text, TextArea, accessibilityLabelOf } from '@/ui';

import { CALL_DAY_CHOICES } from '../logic';
import type { RecordCallForm } from './use-record-call';

/**
 * The fields of «Записать звонок»: how the call ended, when it took place, and the comment, marked as staff-only
 * (the lock and «только для учителей»: the journal is shared by every teacher and read by the developer; a
 * student never sees it).
 * Every field has one name — its label or its placeholder; the site's placeholder sentence of the comment is
 * not shown.
 *
 * The day (owner 09.12.2026, 93-sync-teacher-students §2.12 item 1): «Сегодня · Вчера · Другая дата» in one
 * row; «Другая дата» opens a date-only picker bounded to the last 60 days of the device's calendar. A refusal
 * of the day is said under it.
 */
export function RecordCallFields({ form }: { form: RecordCallForm }) {
  const styles = useStyles();
  const theme = useTheme();
  const { locale, dict, m } = useI18n();
  const t = dict.planner.calls;
  const dateLabels = useDateTimeLabels();
  // The device's calendar, as the site's browser reads it; the moment is checked again on «Сохранить».
  const bounds = parentCallDayBounds(new Date());
  const dayLabels: Record<ParentCallDayChoice, string> = { today: t.whenToday, yesterday: t.whenYesterday, custom: t.whenOther };
  const custom = form.day === 'custom';

  return (
    <View style={styles.form}>
      <Segmented
        options={[
          { value: 'REACHED', label: t.reached },
          { value: 'NO_ANSWER', label: t.noAnswer },
        ]}
        value={form.outcome}
        onChange={form.setOutcome}
        accessibilityLabel={t.outcomeAria}
        fill
        disabled={form.pending}
        testID="call-record-outcome"
      />
      {/* What the choice does to the reminder is a consequence, not a hint: it stands under it, and only while it is chosen (100 §2.8). */}
      {form.outcome === 'NO_ANSWER' ? (
        <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="call-record-attempt">
          {t.attemptHint}
        </Text>
      ) : null}

      <View style={styles.day}>
        <Segmented
          options={CALL_DAY_CHOICES.map((value) => ({ value, label: dayLabels[value] }))}
          value={form.day}
          onChange={form.setDay}
          accessibilityLabel={t.whenAria}
          fill
          disabled={form.pending}
          testID="call-record-day"
        />
        {custom ? (
          <DateTimeField
            mode="date"
            value={form.customDay}
            today={() => localDayKey(new Date())}
            minDay={bounds.min}
            maxDay={bounds.max}
            onChange={form.setCustomDay}
            placeholder={t.dateLabel}
            accessibilityLabel={t.dateLabel}
            labels={dateLabels}
            locale={locale}
            error={form.dayError}
            disabled={form.pending}
            testID="call-record-date"
          />
        ) : form.dayError ? (
          // «Сегодня» / «Вчера» are refused only when the device clock is far off: the server's line.
          <Notice tone="error" text={form.dayError} testID="call-record-day-error" />
        ) : null}
      </View>

      <View style={styles.field}>
        <View style={styles.label}>
          <Icon name="lock" size={theme.sizes.icon.sm} color="textMuted" />
          <Text variant="label" style={styles.labelText}>
            {t.comment}
          </Text>
          <Text variant="small" color="textMuted" numberOfLines={1}>
            {m.calls.form.staffOnly}
          </Text>
        </View>
        <TextArea
          value={form.comment}
          onChangeText={form.setComment}
          accessibilityLabel={accessibilityLabelOf([t.comment, m.calls.form.staffOnly])}
          numberOfLines={3}
          autoCapitalize="sentences"
          disabled={form.pending}
          testID="call-record-comment"
        />
      </View>

    </View>
  );
}

export type RecordCallSaveProps = {
  form: RecordCallForm;
  /** The list is reloading after a saved call: the next record waits for the new state. */
  settling: boolean;
};

/**
 * The one main action of the form — the gradient button — with the refusal of the last press right over it. After a save it keeps
 * spinning until the list shows the call (the site: «форма ждёт свежих данных»), so the row never flashes its previous state.
 */
export function RecordCallSave({ form, settling }: RecordCallSaveProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.calls;
  return (
    <View style={styles.save}>
      {form.error ? <Notice tone="error" text={form.error} testID="call-record-error" /> : null}
      {/* Outside the error: the limiter bucket is the teacher's, so a form opened for another student
          (which starts without an error) is locked too and must say until when. */}
      <RetryWaitLine seconds={form.wait.seconds} testID="call-record-wait" />
      <Button
        // One word: the sheet is about one call. The site's «Сохранить звонок» is the spoken name.
        label={form.pending ? t.saving : dict.common.save}
        accessibilityLabel={form.pending ? t.saving : t.save}
        size="lg"
        fullWidth
        onPress={form.submit}
        loading={form.pending}
        disabled={form.wait.waiting || settling}
        testID="call-record-save"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space.md },
  save: { gap: t.space.xs },
  field: { gap: t.space.xxs },
  // The date field belongs to «Другая дата»: closer to the choice than to the next field.
  day: { gap: t.space.xs },
  label: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  // The name of the field on the left, the privacy promise at the right edge of the same line.
  labelText: { flex: 1, minWidth: 0 },
}));
