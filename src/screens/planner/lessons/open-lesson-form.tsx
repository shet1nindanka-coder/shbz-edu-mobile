import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { failedActionText, isNetworkError, qk, useApi } from '@/api';
import type { CreateOpenLessonInput } from '@/api/types';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { keepDashes } from '@/domain/keep-together';
import { LESSON_CALL_MAX_STUDENTS, seatsExceedCall } from '@/domain/lesson-call';
import { plural, useI18n } from '@/i18n';
import { useAppNavigation, useStillHere } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { useNowTick } from '@/services/clock';
import { useKeptForm } from '@/services/kept-forms';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, Notice, Panel, Panels, Screen, Select, Text, useWideTablet } from '@/ui';

import { EMPTY_OPEN, emptyFor, isBegunOpenLesson, isOpenDraft, reopened, sameForm, type OpenLessonDraft } from '../shared/begun-forms';
import { invalidateAroundLesson } from '../shared/invalidate';
import { noteNewLesson } from '../shared/known-lesson';
import { CountStepper } from './count-stepper';
import { LessonWhenFields, type LessonDayProps } from './lesson-when-fields';
import { CAPACITY_MAX, CAPACITY_MIN, buildOpenLessonInput, lessonWhenProblem, targetQuery, type LessonWhen } from './new-lesson-logic';
import { useNoticeReveal } from './use-notice-reveal';

export type OpenLessonFormProps = LessonDayProps & {
  header: ReactNode;
};

/** «Без ведущего» in the developer's leader picker (the wire has no `teacherId` then). */
const NO_TEACHER = '';
/** Every teacher fits one read: the site's picker lists them all. */
const TEACHERS_SHOWN = 300;
/** What the list of students behind the other tab asks for as it opens: it says whether the viewer has video calls. */
const FIRST_TARGETS = targetQuery({ scope: null, q: '', show: null });

/**
 * The open lesson with sign-up (the site's `OpenLessonCreateForm`, 93-sync-lessons §2.5.4): the same card as
 * the individual lesson — **who** (the places, 1…30, and for a developer the leader, or none for a teacher to
 * take), **when** (start, duration, title) — and the pinned main button, «Поставить время» until there is a time
 * ahead. A teacher leads it himself. Success opens the board of the new lesson in place of the form (owner 09.12.2026). Until then what has
 * been typed waits, as in the form of one student. More places than a video call holds — whoever comes twelfth will not get in — is said under
 * them, when the chosen leader has calls at all (100 §6, file S §2.6): a consequence, so not a hint, and nothing is forbidden.
 */
export function OpenLessonForm({ header, day, onPickStart }: OpenLessonFormProps) {
  const styles = useStyles();
  const theme = useTheme();
  const roomy = useWideTablet();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const user = useCurrentUser();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.form;
  const wait = useRetryWait();

  const role = user.role === 'DEVELOPER' ? 'DEVELOPER' : 'TEACHER';
  const isDeveloper = role === 'DEVELOPER';
  const empty = emptyFor(EMPTY_OPEN, day);
  const kept = useKeptForm<OpenLessonDraft>({ member: 'planner', name: 'openLesson' }, { empty, isForm: isOpenDraft, isEmpty: (value) => sameForm(value, empty) });
  /** The form as it was sent (`SoloLessonForm`). */
  const [sent, setSent] = useState<OpenLessonDraft | null>(null);
  const { when, capacity, teacherId } = sent ?? kept.value;
  const changeWhen = (patch: Partial<LessonWhen>) => {
    kept.change((current) => ({ ...current, when: { ...current.when, ...patch } }));
    if (patch.startsAt !== undefined) onPickStart(patch.startsAt);
  };
  const reopen = useRef(() => {
    const form = reopened(kept.value, { day, now: new Date(), isBegun: isBegunOpenLesson });
    if (form !== kept.value) kept.change(() => form);
  });
  useEffect(() => reopen.current(), []);
  const [dateOpen, setDateOpen] = useState(false);
  // A time that was ahead when it was picked passes while the form stands open.
  const now = useNowTick(30_000);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reveal = useNoticeReveal(() => scrollRef.current);
  const [error, setError] = useState<string | null>(null);

  const teachers = useQuery({
    queryKey: qk('accounts', 'listAccounts', { role: 'teachers', show: TEACHERS_SHOWN }),
    queryFn: () => api.accounts.listAccounts({ role: 'teachers', show: TEACHERS_SHOWN }),
    enabled: isDeveloper,
  });
  const teacherRows = teachers.data?.role === 'teachers' ? teachers.data.rows : [];
  // The viewer as the leader; of a lesson that has none yet the school's own switch.
  const targets = useQuery({ queryKey: qk('planner', 'getLessonTargets', FIRST_TARGETS), queryFn: () => api.planner.getLessonTargets(FIRST_TARGETS) });
  const callsEnabled = teacherRows.find((teacher) => teacher.id === teacherId)?.callsEnabled ?? targets.data?.callsEnabled ?? false;

  const create = useMutation({
    mutationFn: (input: CreateOpenLessonInput) => api.planner.createOpenLesson(input),
    onMutate: () => setError(null),
    onSuccess: (created, input) => {
      kept.forget();
      noteNewLesson(queryClient, created.lessonId, { title: input.title, startsAt: input.startsAt, durationMinutes: input.durationMinutes ?? when.durationMinutes });
      // The lesson is in every calendar and in the lessons list at once.
      invalidateAroundLesson(queryClient);
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'getSchedule') });
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'listLessons') });
      if (stillHere()) navigation.replace({ screen: 'planner.lessonBoard', lessonId: created.lessonId });
    },
    onError: (failure) => {
      setSent(null);
      wait.note(failure);
      // Only the answer may have been lost: the notice over the button then names the lesson that is there after all.
      if (isNetworkError(failure)) invalidateAroundLesson(queryClient);
      // `startsAtRequired`, `startsAtInPast`, `teacherNotFound`, `openLessonCreateFailed`, `rateLimited`, no network.
      setError(failedActionText(failure, t.createFailed));
    },
  });
  const busy = create.isPending;
  const timeSet = lessonWhenProblem(when, new Date(now)) === null;

  const submit = () => {
    setSent(kept.value);
    create.mutate(buildOpenLessonInput({ capacity, teacherId: teacherId || null }, when, role, zone));
  };

  const who = (
    // One distance between everything of the form: the seats and the leader stood closer to each other than the other fields.
    <View style={styles.fields}>
      {/* Who will see it is a consequence (98 O10); the only thing that makes it another lesson than the one of a student. */}
      <Text variant="small" color="textMuted" testID="open-lesson-means">
        {keepDashes(m.planner.lessonNew.openMeans)}
      </Text>
      <View style={styles.field}>
        <Text variant="label">{t.capacityLabel}</Text>
        <CountStepper
          value={capacity}
          min={CAPACITY_MIN}
          max={CAPACITY_MAX}
          onChange={(places) => kept.change({ capacity: places })}
          accessibilityLabel={t.capacityLabel}
          decreaseLabel={m.planner.schedule.capacityDecrease}
          increaseLabel={m.planner.schedule.capacityIncrease}
          disabled={busy}
          testID="open-lesson-capacity"
        />
        {seatsExceedCall(capacity, callsEnabled) ? (
          <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="open-lesson-call-seats">
            {plural(locale, LESSON_CALL_MAX_STUDENTS, t.callSeatsForms)}
          </Text>
        ) : null}
      </View>
      {isDeveloper ? (
        <Select
          label={t.teacherLabel}
          accessibilityLabel={t.teacherAria}
          sheetTitle={t.teacherAria}
          options={[{ value: NO_TEACHER, label: t.teacherNone }, ...teacherRows.map((teacher) => ({ value: teacher.id, label: teacher.name }))]}
          value={teacherId}
          onChange={(leader) => kept.change({ teacherId: leader })}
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
      onChange={changeWhen}
      dateOpen={dateOpen}
      onDateOpenChange={setDateOpen}
      askedDay={day}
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

  // A tablet: the panels of the form for one student, so that the switch between the two kinds changes only what is different — «when»
  // stays where it was, the places and the leader stand where the tasks were, and the button is right under them.
  if (theme.tablet) {
    return (
      <Screen testID="lesson-new-open" header={header} scroll={false} maxWidth="full">
        <Panels>
          <Panel weight={roomy ? 2 : 1} contentStyle={styles.fields} scrollRef={scrollRef}>
            {whenFields}
          </Panel>
          <Panel weight={roomy ? 3 : 1} contentStyle={styles.fields} footer={actions} footerAt="content">
            {who}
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
