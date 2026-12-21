import { useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText } from '@/api';
import type { LessonNewFormModel } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import {
  Button,
  Card,
  DateTimeField,
  Notice,
  Panel,
  Panels,
  Screen,
  SectionCaption,
  Select,
  Text,
  TextArea,
  TextField,
  type SelectOption,
} from '@/ui';

import { useDateTimeLabels } from '@/components/date-time';
import { DurationStepper } from './duration-stepper';
import { buildAiLessonInput } from './new-lesson-logic';
import { useCreateLesson } from './use-create-lesson';

export type AiLessonFormProps = {
  form: LessonNewFormModel;
  /** Builds the header of the screen; on a tablet the form hands it its main button. */
  header: (aside?: ReactNode) => ReactNode;
  /** Banners shown above the fields. */
  top?: ReactNode;
};

const SPEED = META_LIMITS.speed;
/** Share of a text limit from which its counter is shown. */
const COUNTER_FROM = 0.8;
/** "Not set" in the speed picker (the wire value is `null`). */
const NO_SPEED = 0;

/**
 * The AI create form (`TeacherLessonCreateForm`, docs/spec/05-teacher-lessons-plans.md §1.2.d): title,
 * duration, start and «Тема и пожелания для ИИ» in one card — the topic is written in words, there is no
 * topic picker (owner 01.12.2026) — and the student with his speed in another. Every
 * field has one name and no helper line (docs/design/glass-over-paper.md §1a); the note's counter appears
 * when the limit is near.
 * Submitting — the one main button: under the form on a phone, in the header on a tablet, where the two
 * cards stand side by side — creates the lesson and opens its board, where the plan of every student is
 * built.
 */
export function AiLessonForm({ form, header, top }: AiLessonFormProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonCreateForm;
  const dateTimeLabels = useDateTimeLabels();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(META_LIMITS.lessonDurationMinutes.default);
  const [startsAt, setStartsAt] = useState('');
  const [teacherNote, setTeacherNote] = useState('');
  // `undefined` until the teacher picks: the speed follows the profile, which is re-read after the form has
  // opened from the cached answer.
  const [pickedSpeed, setPickedSpeed] = useState<number | null | undefined>(undefined);
  const member = form.member;
  const speed = pickedSpeed === undefined ? member.speed : pickedSpeed;
  const [error, setError] = useState<string | null>(null);

  const create = useCreateLesson();
  const wait = useRetryWait();

  const speedOptions: SelectOption<number>[] = [
    { value: NO_SPEED, label: t.speedNotSet },
    ...Array.from({ length: SPEED.max - SPEED.min + 1 }, (_, index) => ({ value: SPEED.min + index, label: String(SPEED.min + index) })),
  ];

  const submit = () => {
    setError(null);
    create.mutate(buildAiLessonInput({ title, durationMinutes, startsAt, teacherNote, studentIds: [member.id], speeds: { [member.id]: speed } }, zone), {
      onError: (failure) => {
        wait.note(failure);
        // `studentNotFound`, `invalidStartsAt`, `createFailed`,
        // `rateLimited`, no network — each arrives with its own localised text.
        setError(errorText(failure, t.createFailed));
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      },
    });
  };

  const submitButton = (
    <Button
      label={create.isPending ? t.creating : t.submit}
      size={theme.tablet ? 'md' : 'lg'}
      fullWidth={!theme.tablet}
      leftIcon="sparkles"
      loading={create.isPending}
      disabled={wait.waiting}
      onPress={submit}
      testID="lesson-new-submit"
    />
  );

  const notices = (
    <>
      {top}
      {error ? <Notice tone="error" text={error} onDismiss={() => setError(null)} dismissLabel={m.common.actions.close} testID="lesson-new-error" /> : null}
    </>
  );

  const fields = (
    <>
      <TextField
        label={t.titleLabel}
        placeholder={t.titlePlaceholder}
        value={title}
        onChangeText={setTitle}
        maxLength={META_LIMITS.maxTitleLength}
        returnKeyType="done"
        testID="lesson-new-title"
      />

      {/* «60 мин» between the two marks names itself. */}
      <DurationStepper value={durationMinutes} onChange={setDurationMinutes} accessibilityLabel={t.durationLabel} testID="lesson-new-duration" />

      <DateTimeField
        // The device wall clock: the time is shown and entered in the user's own zone, never with a suffix.
        label={t.dateTimeLabel}
        value={startsAt}
        onChange={setStartsAt}
        today={() => zonedDayKey(Date.now(), zone)}
        placeholder=""
        labels={dateTimeLabels}
        locale={locale}
        testID="lesson-new-starts-at"
      />


      <TextArea
        label={t.noteLabel}
        labelAside={
          teacherNote.length >= META_LIMITS.maxTeacherNoteLength * COUNTER_FROM ? (
            <Text variant="small" color="textMuted" tabular>
              {`${teacherNote.length} / ${META_LIMITS.maxTeacherNoteLength}`}
            </Text>
          ) : undefined
        }
        placeholder={t.notePlaceholder}
        value={teacherNote}
        onChangeText={setTeacherNote}
        maxLength={META_LIMITS.maxTeacherNoteLength}
        testID="lesson-new-note"
      />
    </>
  );

  const students = (
    <View style={styles.student}>
      <Text variant="body" numberOfLines={2} style={styles.studentName}>
        {member.name}
      </Text>
      <Select
        size="xs"
        options={speedOptions}
        value={speed ?? NO_SPEED}
        onChange={(value) => setPickedSpeed(value === NO_SPEED ? null : value)}
        placeholder={t.speedNotSet}
        closeLabel={m.common.actions.close}
        // `speedAria` («Скорость: {name}») is gone on the site; the field's one name is `speedLabel` (93-sync-lessons §1.10).
        sheetTitle={`${t.speedLabel}: ${member.name}`}
        accessibilityLabel={`${t.speedLabel}: ${member.name}`}
        testID={`lesson-new-speed-${member.id}`}
        style={styles.speed}
      />
    </View>
  );

  if (theme.tablet) {
    return (
      <Screen testID="lesson-new-ai-form" header={header(submitButton)} scroll={false} maxWidth="full">
        {notices}
        {/* Next to nothing it could be dismissed with: the reason stays as long as the button is locked. */}
        <RetryWaitLine seconds={wait.seconds} testID="lesson-new-wait" />
        <Panels>
          <Panel weight={3} contentStyle={styles.fields}>
            {fields}
          </Panel>
          <Panel
            weight={2}
            contentStyle={styles.students}
            header={
              <Text variant="sectionTitle" accessibilityRole="header">
                {t.studentLabel}
              </Text>
            }
          >
            {students}
          </Panel>
        </Panels>
      </Screen>
    );
  }

  return (
    <Screen
      testID="lesson-new-ai-form"
      header={header()}
      scrollRef={scrollRef}
      footer={
        <View style={styles.footer}>
          {submitButton}
          <RetryWaitLine seconds={wait.seconds} testID="lesson-new-wait" />
        </View>
      }
    >
      {notices}
      <Card style={styles.fields}>{fields}</Card>
      <View style={styles.section}>
        <SectionCaption>{t.studentLabel}</SectionCaption>
        <Card style={styles.students}>{students}</Card>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space.lg },
  section: { gap: t.space.xs },
  students: { gap: t.space.xs },
  student: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.control.md },
  studentName: { flex: 1, minWidth: 0 },
  // «Не указана» with the chevron of the compact select.
  speed: { width: t.sizes.control.md * 3 },
  footer: { gap: t.space.xs },
}));
