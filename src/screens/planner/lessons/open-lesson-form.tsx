import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText, qk, useApi } from '@/api';
import type { CreateOpenLessonInput } from '@/api/types';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useAppNavigation, useStillHere } from '@/navigation';
import { Hint, useCurrentUser } from '@/providers';
import { useNowTick } from '@/services/clock';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, Notice, Panel, Panels, Screen, Select, Text } from '@/ui';

import { invalidateAroundLesson } from '../shared/invalidate';
import { CountStepper } from './count-stepper';
import { LessonWhenFields } from './lesson-when-fields';
import { CAPACITY_DEFAULT, CAPACITY_MAX, CAPACITY_MIN, EMPTY_LESSON_WHEN, buildOpenLessonInput, lessonWhenProblem, type LessonWhen } from './new-lesson-logic';
import { useNoticeReveal } from './use-notice-reveal';

export type OpenLessonFormProps = {
  header: ReactNode;
};

/** «Без ведущего» in the developer's leader picker (the wire has no `teacherId` then). */
const NO_TEACHER = '';
/** Every teacher fits one read: the site's picker lists them all. */
const TEACHERS_SHOWN = 300;

/**
 * The open lesson with sign-up (the site's `OpenLessonCreateForm`, 93-sync-lessons §2.5.4): the same card as
 * the individual lesson — **who** (the places, 1…30, and for a developer the leader, or none for a teacher to
 * take), **when** (start, duration, title) — and the pinned main button, «Поставить время» until there is a time
 * ahead. A teacher leads it himself. Success opens the board of the new lesson in place of the form (owner 09.12.2026).
 */
export function OpenLessonForm({ header }: OpenLessonFormProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const user = useCurrentUser();
  const { dict, m, zone } = useI18n();
  const t = dict.schedule.form;
  const wait = useRetryWait();

  const role = user.role === 'DEVELOPER' ? 'DEVELOPER' : 'TEACHER';
  const isDeveloper = role === 'DEVELOPER';
  const [when, setWhen] = useState<LessonWhen>(EMPTY_LESSON_WHEN);
  const [dateOpen, setDateOpen] = useState(false);
  // A time that was ahead when it was picked passes while the form stands open.
  const now = useNowTick(30_000);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reveal = useNoticeReveal(() => scrollRef.current);
  const [capacity, setCapacity] = useState(CAPACITY_DEFAULT);
  const [teacherId, setTeacherId] = useState<string>(NO_TEACHER);
  const [error, setError] = useState<string | null>(null);

  const teachers = useQuery({
    queryKey: qk('accounts', 'listAccounts', { role: 'teachers', show: TEACHERS_SHOWN }),
    queryFn: () => api.accounts.listAccounts({ role: 'teachers', show: TEACHERS_SHOWN }),
    enabled: isDeveloper,
  });
  const teacherRows = teachers.data?.role === 'teachers' ? teachers.data.rows : [];

  const create = useMutation({
    mutationFn: (input: CreateOpenLessonInput) => api.planner.createOpenLesson(input),
    onMutate: () => setError(null),
    onSuccess: (created) => {
      // The lesson is in every calendar and in the lessons list at once.
      invalidateAroundLesson(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'getSchedule') });
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'listLessons') });
      if (stillHere()) navigation.replace({ screen: 'planner.lessonBoard', lessonId: created.lessonId });
    },
    onError: (failure) => {
      wait.note(failure);
      // `startsAtRequired`, `startsAtInPast`, `teacherNotFound`, `openLessonCreateFailed`, `rateLimited`, no network.
      setError(errorText(failure, t.createFailed));
    },
  });
  const busy = create.isPending;
  const timeSet = lessonWhenProblem(when, new Date(now)) === null;

  const submit = () => create.mutate(buildOpenLessonInput({ capacity, teacherId: teacherId || null }, when, role, zone));

  const who = (
    // One distance between everything of the form: the seats and the leader stood closer to each other than the other fields.
    <View style={styles.fields}>
      <Hint>
        <Text variant="small" color="textMuted">
          {dict.planner.lessonNew.kinds.openHint}
        </Text>
      </Hint>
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
          disabled={busy}
          testID="open-lesson-capacity"
        />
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
          disabled={busy}
          testID="open-lesson-teacher"
        />
      ) : null}
    </View>
  );

  const whenFields = (
    <LessonWhenFields
      value={when}
      onChange={(patch) => setWhen((current) => ({ ...current, ...patch }))}
      dateOpen={dateOpen}
      onDateOpenChange={setDateOpen}
      reveal={reveal}
      disabled={busy}
      testID="open-lesson"
    />
  );

  const actions = (
    <View style={styles.actions}>
      {error ? <Notice tone="error" text={error} onDismiss={() => setError(null)} dismissLabel={m.common.actions.close} testID="open-lesson-error" /> : null}
      {!busy && !timeSet ? (
        <Button
          label={m.planner.lessonNew.setTime}
          leftIcon="calendar"
          fullWidth
          size={theme.tablet ? 'md' : 'lg'}
          onPress={() => setDateOpen(true)}
          testID="open-lesson-set-time"
        />
      ) : (
        <Button
          label={busy ? t.creating : t.submit}
          leftIcon="calendarPlus"
          fullWidth
          size={theme.tablet ? 'md' : 'lg'}
          loading={busy}
          disabled={wait.waiting}
          onPress={submit}
          testID="open-lesson-submit"
        />
      )}
      <RetryWaitLine seconds={wait.seconds} testID="open-lesson-wait" />
    </View>
  );

  // A tablet: one panel down to the dock (93-sync-lessons §3.7 — the open kind has no number grid to put
  // beside the form), the main button pinned as its footer.
  if (theme.tablet) {
    return (
      <Screen testID="lesson-new-open" header={header} scroll={false} maxWidth="full">
        <Panels>
          <Panel contentStyle={styles.fields} footer={actions} scrollRef={scrollRef}>
            {who}
            {whenFields}
          </Panel>
        </Panels>
      </Screen>
    );
  }

  return (
    <Screen testID="lesson-new-open" header={header} footer={actions} scrollRef={scrollRef}>
      <Card style={styles.fields}>
        {who}
        {whenFields}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space.lg },
  // A named control stands under its label as in the fields next to it (`FieldShell`).
  field: { gap: t.space.xxs },
  actions: { gap: t.space.xs },
}));
