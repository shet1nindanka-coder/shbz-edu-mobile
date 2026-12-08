import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { CreateOpenLessonInput, CreateOpenLessonResponse } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { useDateTimeLabels } from '@/components/date-time';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, DateTimeField, Notice, Select, Text, TextField } from '@/ui';

import { CountStepper } from '../lessons/count-stepper';
import { DurationStepper } from '../lessons/duration-stepper';
import { invalidateAroundLesson } from '../shared/invalidate';
import {
  buildOpenLessonInput,
  CAPACITY_DEFAULT,
  CAPACITY_MAX,
  CAPACITY_MIN,
  validateOpenLessonForm,
  type OpenLessonFormProblem,
  type StaffRole,
} from './schedule-logic';

export type OpenLessonFormProps = {
  visible: boolean;
  role: StaffRole;
  onClose: () => void;
  /** The lesson is in the schedule: the screen says so and shows its day. */
  onCreated: (created: CreateOpenLessonResponse, startsAt: string) => void;
};

/** «Без ведущего» in the developer's teacher picker (the wire has no teacherId then). */
const NO_TEACHER = '';
/** Every teacher fits one read: the site's picker lists them all. */
const TEACHERS_SHOWN = 300;

/**
 * «Новое занятие» (the site's `OpenLessonCreateForm`) as a sheet behind the header's "+": an optional title
 * (empty — «Математика, суббота 18:00»), the date and time in the device's own zone, the duration and the
 * places (1…30, 10 by default). A teacher becomes its leader; a developer may name one or leave it without a
 * leader for a teacher to take. What the lesson is for is a hint.
 */
export function OpenLessonForm({ visible, role, onClose, onCreated }: OpenLessonFormProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.form;
  const dateTimeLabels = useDateTimeLabels();
  const wait = useRetryWait();

  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(META_LIMITS.lessonDurationMinutes.default);
  const [capacity, setCapacity] = useState(CAPACITY_DEFAULT);
  const [teacherId, setTeacherId] = useState<string>(NO_TEACHER);
  const [problem, setProblem] = useState<OpenLessonFormProblem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isDeveloper = role === 'DEVELOPER';
  const teachers = useQuery({
    queryKey: qk('accounts', 'listAccounts', { role: 'teachers', show: TEACHERS_SHOWN }),
    queryFn: () => api.accounts.listAccounts({ role: 'teachers', show: TEACHERS_SHOWN }),
    enabled: visible && isDeveloper,
  });
  const teacherRows = teachers.data?.role === 'teachers' ? teachers.data.rows : [];

  const create = useMutation({
    mutationFn: (input: CreateOpenLessonInput) => api.planner.createOpenLesson(input),
    onMutate: () => setError(null),
    onSuccess: (created, input) => {
      invalidateAroundLesson(queryClient);
      onCreated(created, input.startsAt);
      onClose();
    },
    onError: (failure) => {
      wait.note(failure);
      // `startsAtRequired`, `startsAtInPast`, `teacherNotFound`, `openLessonCreateFailed`, `rateLimited`, no network.
      setError(errorText(failure, t.createFailed));
    },
  });

  const reset = () => {
    setTitle('');
    setStartsAt('');
    setDurationMinutes(META_LIMITS.lessonDurationMinutes.default);
    setCapacity(CAPACITY_DEFAULT);
    setTeacherId(NO_TEACHER);
    setProblem(null);
    setError(null);
  };

  const submit = () => {
    const found = validateOpenLessonForm({ startsAt });
    setProblem(found);
    if (found) return;
    create.mutate(buildOpenLessonInput({ title, startsAt, durationMinutes, capacity, teacherId: teacherId || null }, role, zone));
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={reset}
      closeLabel={m.common.actions.close}
      title={dict.schedule.sections.create}
      footer={
        <View style={styles.footer}>
          <Button
            label={create.isPending ? t.creating : t.submit}
            leftIcon="calendarPlus"
            fullWidth
            loading={create.isPending}
            disabled={wait.waiting}
            onPress={submit}
            testID="open-lesson-submit"
          />
          <RetryWaitLine seconds={wait.seconds} testID="open-lesson-wait" />
        </View>
      }
      testID="open-lesson-form"
    >
      <View style={styles.content}>
        {error ? <Notice tone="error" text={error} onDismiss={() => setError(null)} dismissLabel={m.common.actions.close} testID="open-lesson-error" /> : null}
        <Hint>
          <Text variant="small" color="textMuted">
            {t.hint}
          </Text>
        </Hint>
        <TextField
          label={t.titleLabel}
          placeholder={t.titlePlaceholder}
          value={title}
          onChangeText={setTitle}
          maxLength={META_LIMITS.maxTitleLength}
          returnKeyType="done"
          testID="open-lesson-title"
        />
        <DateTimeField
          // The device wall clock: the time is shown and entered in the user's own zone, never with a suffix.
          label={t.dateTimeLabel}
          value={startsAt}
          onChange={(next) => {
            setStartsAt(next);
            if (next) setProblem(null);
          }}
          today={() => zonedDayKey(Date.now(), zone)}
          placeholder={t.dateTimePlaceholder}
          labels={dateTimeLabels}
          locale={locale}
          error={problem === 'dateRequired' ? t.dateRequired : null}
          disabled={create.isPending}
          testID="open-lesson-starts-at"
        />
        <View style={styles.row}>
          <View style={styles.field}>
            <Text variant="label">{t.durationLabel}</Text>
            <DurationStepper value={durationMinutes} onChange={setDurationMinutes} accessibilityLabel={t.durationLabel} testID="open-lesson-duration" />
          </View>
          <View style={styles.field}>
            <Text variant="label">{t.capacityLabel}</Text>
            <CountStepper
              value={capacity}
              min={CAPACITY_MIN}
              max={CAPACITY_MAX}
              onChange={setCapacity}
              accessibilityLabel={t.capacityLabel}
              decreaseLabel={m.planner.schedule.capacityDecrease}
              increaseLabel={m.planner.schedule.capacityIncrease}
              testID="open-lesson-capacity"
            />
          </View>
        </View>
        {isDeveloper ? (
          <Select
            label={t.teacherLabel}
            accessibilityLabel={t.teacherAria}
            sheetTitle={t.teacherAria}
            options={[{ value: NO_TEACHER, label: t.teacherNone }, ...teacherRows.map((teacher) => ({ value: teacher.id, label: teacher.name }))]}
            value={teacherId}
            onChange={setTeacherId}
            placeholder={t.teacherNone}
            closeLabel={m.common.actions.close}
            disabled={create.isPending}
            testID="open-lesson-teacher"
          />
        ) : null}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.field },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.xl, rowGap: t.space.field },
  field: { gap: t.space.xs },
  footer: { gap: t.space.xs },
}));
