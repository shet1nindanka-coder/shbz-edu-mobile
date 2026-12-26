import { View } from 'react-native';

import { META_LIMITS } from '@/api/types/limits';
import { useDateTimeLabels } from '@/components/date-time';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { DateTimeField, TextField } from '@/ui';

import { BusyNotice } from './busy-notice';
import { DurationStepper } from './duration-stepper';
import type { LessonWhen } from './new-lesson-logic';

export type LessonWhenFieldsProps = {
  value: LessonWhen;
  onChange: (patch: Partial<LessonWhen>) => void;
  disabled?: boolean;
  /** Prefix of the test ids: `-starts-at`, `-duration`, `-title`. */
  testID: string;
};

/**
 * «Когда» of every kind of lesson (the site's `LessonWhenFields`, 93-sync-lessons §2.5.3): the date and time
 * — required, no past, the time picked by hand (owner 09.12.2026) — the duration and an optional title, always
 * in this order; under the time, what the teacher already has then (`BusyNotice`). The time is the device's own wall clock, never with a zone suffix.
 */
export function LessonWhenFields({ value, onChange, disabled = false, testID }: LessonWhenFieldsProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonCreateForm;
  const dateTimeLabels = useDateTimeLabels();
  return (
    <View style={styles.fields}>
      <DateTimeField
        label={t.dateTimeLabel}
        value={value.startsAt}
        onChange={(startsAt) => onChange({ startsAt })}
        today={() => zonedDayKey(Date.now(), zone)}
        requireTime
        placeholder={t.dateTimePlaceholder}
        labels={dateTimeLabels}
        locale={locale}
        disabled={disabled}
        testID={`${testID}-starts-at`}
      />
      {/* «60 мин» between the two marks names itself; the field's name stays the spoken one. */}
      <DurationStepper
        value={value.durationMinutes}
        onChange={(durationMinutes) => onChange({ durationMinutes })}
        accessibilityLabel={t.durationLabel}
        disabled={disabled}
        testID={`${testID}-duration`}
      />
      <BusyNotice startsAt={value.startsAt} durationMinutes={value.durationMinutes} onPick={(startsAt) => onChange({ startsAt })} testID={`${testID}-busy`} />
      <TextField
        label={t.titleLabel}
        // The site's «Необязательно. Иначе: …» is cut in a one-line field before its example auto-title.
        placeholder={m.planner.lessonNew.titlePlaceholder}
        value={value.title}
        onChangeText={(title) => onChange({ title })}
        maxLength={META_LIMITS.maxTitleLength}
        disabled={disabled}
        returnKeyType="done"
        testID={`${testID}-title`}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space.field },
}));
