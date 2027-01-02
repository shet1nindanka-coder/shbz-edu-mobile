import { useState } from 'react';
import { View } from 'react-native';

import { META_LIMITS } from '@/api/types/limits';
import { useDateTimeLabels } from '@/components/date-time';
import { lessonAutoTitle } from '@/domain/auto-title';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { DateTimeField, TextField } from '@/ui';

import { BusyNotice } from './busy-notice';
import { DurationStepper } from './duration-stepper';
import { lessonSlot, type LessonWhen } from './new-lesson-logic';
import type { NoticeReveal } from './use-notice-reveal';

/** What a form of a new lesson is told by its page (102 · 4.3). */
export type LessonDayProps = {
  /** The day of the schedule the lesson is composed for: the form opens with it, without an hour. */
  day?: string;
  /** A start has been picked, or cleared: the page follows its day. */
  onPickStart: (startsAt: string) => void;
};

export type LessonWhenFieldsProps = {
  value: LessonWhen;
  onChange: (patch: Partial<LessonWhen>) => void;
  /** The date sheet, which the form's button «Поставить время» opens too. */
  dateOpen: boolean;
  onDateOpenChange: (open: boolean) => void;
  /**
   * The day of the schedule the form was opened for (102 · 4.3). While it is all that stands in the field and nobody has touched it, the missing
   * hour is no mistake of his: the main button asks for it, and the red line stays away.
   */
  askedDay?: string;
  /** Whose lesson it is: he may be busy at that time with another teacher. */
  student?: { id: string; name: string };
  reveal?: NoticeReveal;
  disabled?: boolean;
  /** Prefix of the test ids: `-starts-at`, `-duration`, `-title`. */
  testID: string;
};

/**
 * «Когда» of every kind of lesson (the site's `LessonWhenFields`, 93-sync-lessons §2.5.3): the date and time
 * — required, no past, the time picked by hand (owner 09.12.2026) — the duration and an optional title, always
 * in this order; under the time, what the teacher already has then (`BusyNotice`). The time is the device's own wall clock, never with a zone suffix.
 * The empty title shows the name the lesson gets without one, with the picked day in it: an example («суббота 18:00») beside a picked
 * Friday read as a mistake of the app.
 */
export function LessonWhenFields({ value, onChange, dateOpen, onDateOpenChange, askedDay, student, reveal, disabled = false, testID }: LessonWhenFieldsProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.lessonCreateForm;
  const dateTimeLabels = useDateTimeLabels();
  const slot = lessonSlot(value, zone);
  const [touched, setTouched] = useState(false);
  const untouched = !touched && askedDay !== undefined && value.startsAt === askedDay;
  return (
    <View style={styles.fields}>
      <DateTimeField
        label={t.dateTimeLabel}
        value={value.startsAt}
        onChange={(startsAt) => onChange({ startsAt })}
        today={() => zonedDayKey(Date.now(), zone)}
        requireTime
        placeholder={t.dateTimePlaceholder}
        labels={untouched ? { ...dateTimeLabels, timeRequired: undefined } : dateTimeLabels}
        locale={locale}
        open={dateOpen}
        onOpenChange={(open) => {
          onDateOpenChange(open);
          if (open) return;
          setTouched(true);
          reveal?.reveal();
        }}
        disabled={disabled}
        testID={`${testID}-starts-at`}
      />
      {/* «60 мин» between the two marks names itself; the field's name stays the spoken one. */}
      <DurationStepper
        value={value.durationMinutes}
        onChange={(durationMinutes) => {
          // Its marks must not go away from under the finger.
          reveal?.settle();
          onChange({ durationMinutes });
        }}
        accessibilityLabel={t.durationLabel}
        disabled={disabled}
        testID={`${testID}-duration`}
      />
      <BusyNotice
        startsAt={value.startsAt}
        durationMinutes={value.durationMinutes}
        student={student}
        onPick={(startsAt) => onChange({ startsAt })}
        reveal={reveal}
        testID={`${testID}-busy`}
      />
      <TextField
        label={t.titleLabel}
        // What the server calls it itself; until there is a time, the subject alone.
        placeholder={lessonAutoTitle({ subject: 'MATH', startsAt: slot ? new Date(slot.from) : null }, dict.lessonTitle, locale, zone)}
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
