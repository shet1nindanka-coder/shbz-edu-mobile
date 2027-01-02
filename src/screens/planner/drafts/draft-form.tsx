import type { FlashListRef } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance, type TextInputInstance } from 'react-native';

import { failedActionText, isNetworkError, qk, useApi } from '@/api';
import type { CreateHomeworkPlanInput, HomeworkPlanNewModel } from '@/api/types';
import { LIMITS, META_LIMITS } from '@/api/types/limits';
import { AiByNoteOnly } from '@/components/ai-by-note-only';
import { useDateTimeLabels, useDeadlineSuggestion } from '@/components/date-time';
import { LessonNumberPicker, type PickerRow } from '@/components/lesson-number-picker';
import { pickedNumbersOf } from '@/components/picked-numbers';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { attendanceLabelFor } from '@/domain/attendance';
import { formatInZone } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { zonedDayKey } from '@/domain/time-zone';
import { topicOfSet } from '@/domain/topic-of-set';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useStillHere } from '@/navigation';
import { Hint } from '@/providers';
import { useNowTick } from '@/services/clock';
import { rememberDeadline, rememberWish } from '@/services/homework-memory';
import { useKeptForm } from '@/services/kept-forms';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, Card, CheckRow, DateTimeField, ListRow, Panel, Panels, Screen, Segmented, Text, TextArea, useWideTablet } from '@/ui';

import { DurationStepper } from '../lessons/duration-stepper';
import { checkedMemberIds, composeModeOf, toggleId } from '../lessons/new-lesson-logic';
import { hasPassed, isHomeworkDraft, sameForm, type AddedStudent, type HomeworkDraft } from '../shared/begun-forms';
import { FormNotice, type FormNoticeValue } from '../shared/form-notice';
import { invalidateDraftLists } from '../shared/invalidate';
import { PickedSummary } from '../shared/picked-summary';
import { useSectionReveal } from '../shared/use-section-reveal';
import { MAX_DRAFT_STUDENTS, sheetTicks, studentsOfForm, withSheetClosed, withTick, withoutStudents } from './draft-students';
import { DraftStudentsSheet } from './draft-students-sheet';
import {
  buildDraftInput,
  deadlineReady,
  draftFormReady,
  draftTotalTime,
  homeworkGivenTo,
  memberFact,
  type DraftFormStart,
} from './drafts-logic';
import { useRememberMinutes } from './last-minutes';
import { leaveCountedOut } from './leave-counted-out';
import { noteLessonHomework, useLessonHomework } from './lesson-homework';
import { useFormNumbers } from './use-form-numbers';

export type DraftFormProps = {
  form: HomeworkPlanNewModel;
  /** Of what the form is made (`draftSourceKey`): a begun one waits under it. */
  sourceKey: string;
  /** What the fields begin with (`draftFormStart`). */
  start: DraftFormStart;
  header: ReactNode;
  /** Banners above the form (a failed refresh, «ИИ-подбор сейчас недоступен…»). */
  top?: ReactNode;
  /** «Сменить» of the student: back to the chooser; absent when the student comes with a lesson. */
  onChangeStudent?: () => void;
};

/**
 * «Новое ДЗ» (97-sync-staff §2.6; owner 23.12.2026: «из частей занятия») — the form of «Новое занятие», for a homework: whom
 * it is for, until when, and the tasks: the AI selects them by a wish and the minutes a day, or the teacher ticks them in
 * the number grid, where a counted number is locked with its reason. The main button is pinned under the form and names the first step that is
 * missing — a grey button did not say what it waited for: «Выбрать ученика» with nobody ticked, «Поставить срок», which opens the date, by hand without
 * a number «Выбрать номера», as in a new lesson. After a lesson every name says
 * the one thing that decides whether he is given homework — he has it already, he was not there, how much of his counts as done — and
 * who has it already is not checked at first: two teachers gave the same homework twice. It creates a draft and opens it in place of
 * the form for EVERY `plan` outcome: the draft exists even when the AI pick was refused. The student sees nothing yet.
 *
 * Of the chosen students whom the AI may not read about it picks by the wish alone (100 §6.5): they are named over the field, and an empty wish
 * is asked for by the main button — but not after a lesson, whose topics are known: there the line over the field asks for nothing either.
 *
 * [MOBILE] One tap in the chooser is one student; others are added here (102 · 2.1, `DraftStudentsSheet`): «Ещё ученику» right under his name. From two on they
 * stand as after a lesson, rows with a tick, and the deadline, the minutes and the wish are one for all. It is one draft: the AI picks a set for
 * each of them, and a set picked by hand goes to all, where the card of a number says by name whom it does not fit (`groupPickerTopics`,
 * `leaveCountedOut`). The address keeps the first student, the kept form the others.
 *
 * What has been typed waits for the same student, or the same lesson (`useKeptForm`), as in «Новое занятие»: without a deadline that has
 * passed, and without numbers he cannot be given any more.
 */
export function DraftForm({ form, sourceKey, start, header, top, onChangeStudent }: DraftFormProps) {
  const styles = useStyles();
  const theme = useTheme();
  // Narrower, two fifths of the window do not hold the date field beside its icon and the total time beside the stepper.
  const roomy = useWideTablet();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.homeworkPlans.createForm;
  const tc = dict.planner.lessonCompose;
  const lessonForm = dict.planner.lessonCreateForm;
  const dateTimeLabels = useDateTimeLabels();
  const suggestion = useDeadlineSuggestion();
  const now = useNowTick(30_000);

  // Only the teacher's own choices are state. The default — every member but the ones who have homework from this lesson already —
  // is derived from what has been read, and that may come after the form has opened.
  const { members } = form;
  /** Of a lesson its participants are the choice; to one student others can be added. */
  const canAdd = form.sourceLessonId === null;
  const first = members.length === 1 ? (members[0] ?? null) : null;
  const studentName = first?.name ?? '';
  // As it opened: a form that is read again meanwhile does not change what stands in the fields.
  const [begins] = useState(start);
  const empty: HomeworkDraft = { ...begins, studentName, choices: {} };
  const kept = useKeptForm<HomeworkDraft>({ member: 'planner', name: 'homework', id: sourceKey }, { empty, isForm: isHomeworkDraft, isEmpty: (value) => sameForm(value, empty) });
  /** The form as it was sent (`SoloLessonForm`). */
  const [sent, setSent] = useState<HomeworkDraft | null>(null);
  const draft = sent ?? kept.value;
  const { choices, deadlineAt, mode: chosenMode, dailyMinutes, teacherNote } = draft;
  const change = (patch: Partial<HomeworkDraft>) => kept.change({ ...patch, studentName });
  const dropPassed = useRef(() => {
    if (hasPassed(kept.value.deadlineAt, new Date())) change({ deadlineAt: '' });
  });
  useEffect(() => dropPassed.current(), []);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [notice, setNotice] = useState<FormNoticeValue | null>(null);

  const rememberMinutes = useRememberMinutes();

  const wait = useRetryWait();
  // What the names say after a lesson. Neither read holds the form back: until they come the names stand alone.
  const lessonId = form.sourceLessonId;
  const lesson = useQuery({ queryKey: qk('planner', 'getLessonBoard', lessonId ?? ''), queryFn: () => api.planner.getLessonBoard(lessonId ?? ''), enabled: lessonId !== null });
  const given = homeworkGivenTo(useLessonHomework(lessonId));
  const students = studentsOfForm(members, draft.others);
  const only = students.length === 1 ? first : null;
  const uncheckedIds = only ? [] : students.filter((student) => !(choices[student.id] ?? !given.has(student.id))).map((student) => student.id);
  const studentIds = checkedMemberIds(students, uncheckedIds);
  const ticked = students.filter((student) => studentIds.includes(student.id));
  const nobody = ticked.length === 0;
  const mode = composeModeOf(chosenMode, form.aiAvailable, form.topics.length);
  const { topics, settled, openingTopicId, isByNoteOnly, goneIds } = useFormNumbers(form, first, students, studentIds, mode === 'manual');
  const gone = canAdd ? goneIds.join('|') : '';
  const { change: changeKept } = kept;
  useEffect(() => {
    if (gone !== '') changeKept((current) => withoutStudents(current, gone.split('|')));
  }, [gone, changeKept]);
  const free = useMemo(() => new Set(topics.flatMap((topic) => topic.numbers.flatMap((number) => (number.blockedReason ? [] : [number.id])))), [topics]);
  const numberIds = useMemo(() => draft.numberIds.filter((id) => free.has(id)), [draft.numberIds, free]);
  // At most 40 numbers in a set: from there on the picker locks the unpicked cards and the footer says why.
  const roomLeft = LIMITS.maxItemsPerPart - numberIds.length;
  const totalTime = draftTotalTime(dailyMinutes, deadlineAt, now, { totalTime: t.totalTime, duration: dict.planner.statistics.hours.duration }, zone);

  const create = useMutation({
    mutationFn: async (input: CreateHomeworkPlanInput) => {
      const created = await api.planner.createHomeworkPlan(input);
      if (input.numberIds !== undefined && input.studentIds.length > 1) await leaveCountedOut(api.planner, created.planId);
      return created;
    },
    onSuccess: (created, input) => {
      kept.forget();
      // The next homework of the evening is offered this deadline, and the pick can be asked for again in the same words.
      rememberDeadline(input.deadlineAt);
      if (form.sourceLessonId) noteLessonHomework(queryClient, form.sourceLessonId, created.planId);
      if (input.numberIds === undefined) {
        const minutes = input.dailyMinutes ?? dailyMinutes;
        rememberWish(created.planId, { note: input.teacherNote ?? '', minutes });
        rememberMinutes(minutes);
      }
      // The draft is also a row at the student («Черновик, ученик его не видит»).
      invalidateDraftLists(queryClient);
      // The form is replaced, not covered: "back" from the board must not return to a form that would
      // create the same draft again. Only the form is replaced: a teacher who has left it meanwhile stays put.
      if (stillHere()) navigation.replace({ screen: 'planner.draftBoard', planId: created.planId });
    },
    onError: (failure) => {
      setSent(null);
      wait.note(failure);
      // Only the answer may have been lost: the draft is then in «Черновики ДЗ», and in the caption of the student.
      if (isNetworkError(failure)) invalidateDraftLists(queryClient);
      // `topicAndDeadlineRequired` (the form stood open until its deadline had passed), `selectAtLeastOneStudent`,
      // `tooManyStudents`, `pickNumbers`, `tooManyMain`, `createFailed`, `rateLimited`, no network — each with its text.
      setNotice({ tone: 'error', text: failedActionText(failure, t.createFailed) });
    },
  });
  const busy = create.isPending;
  const state = { mode, deadlineAt, studentIds, dailyMinutes, teacherNote, numberIds };

  // The page, the panel of a tablet, or the list whose header the form is: with a press on «Выбрать вручную» the switch keeps its place.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const listRef = useRef<FlashListRef<PickerRow>>(null);
  const pageScroller = () => scrollRef.current ?? (listRef.current?.getNativeScrollRef() as ScrollViewInstance | null | undefined) ?? null;
  const { sectionRef: tasksRef, carry: carryTasks, show: showTasks } = useSectionReveal(pageScroller, mode);
  /** The left panel of a tablet, where the students stand. */
  const studentsPanelRef = useRef<ScrollViewInstance>(null);
  const { sectionRef: studentsRef, show: showStudents } = useSectionReveal(() => studentsPanelRef.current ?? pageScroller(), 'students');

  /** «Кому ДЗ» is open. */
  const [choosing, setChoosing] = useState(false);
  const closeChoice = () => {
    setChoosing(false);
    if (withSheetClosed(kept.value) !== kept.value) kept.change(withSheetClosed);
  };
  const tickInForm = (studentId: string, checked: boolean) => {
    if (checked && studentIds.length >= MAX_DRAFT_STUDENTS) {
      setNotice({ tone: 'ask', text: format(dict.apiPlanner.homeworkPlans.tooManyStudents, { max: MAX_DRAFT_STUDENTS }) });
      return;
    }
    setNotice(null);
    kept.change((current) => ({ ...current, studentName, choices: { ...current.choices, [studentId]: checked } }));
  };
  const askForStudent = () => {
    if (canAdd) {
      setChoosing(true);
      return;
    }
    setNotice({ tone: 'ask', text: m.planner.draftNew.tickStudents });
    showStudents();
  };

  const noNumbers = mode === 'manual' && numberIds.length === 0;
  const byNoteOnly = mode === 'ai' ? ticked.filter(({ id }) => members.find((member) => member.id === id)?.aiByNoteOnly ?? isByNoteOnly(id)) : [];
  const asksWish = byNoteOnly.length > 0 && !form.sourceLessonId && teacherNote.trim() === '';
  const noteRef = useRef<TextInputInstance>(null);
  const submit = () => {
    if (asksWish) {
      noteRef.current?.focus();
      return;
    }
    if (noNumbers) {
      setNotice({ tone: 'ask', text: m.common.actions.tickNumbers });
      showTasks();
      return;
    }
    if (!draftFormReady(state)) return;
    setNotice(null);
    setSent(draft);
    create.mutate(buildDraftInput(state, form, zone));
  };

  const captionOf = (member: AddedStudent): string | null => {
    const fact = memberFact(member.id, given, lesson.data?.participants ?? []);
    const overview = dict.planner.lessonBoard.overview;
    const homework = m.planner.lessonBoard.homework;
    let text: string | null = null;
    if (fact?.kind === 'given') {
      const date = fact.until ? formatInZone(fact.until, 'weekdayDayMonthShort', locale, zone) : null;
      text = date ? format(homework.alreadyUntil, { date: keepTogether(date) }) : homework.already;
    } else if (fact?.kind === 'away') {
      text = attendanceLabelFor(dict.planner.attendance.labels[fact.attendance], member.name);
    } else if (fact?.kind === 'solved') {
      text = format(m.planner.lessonBoard.countedTotal, { count: format(overview.count, { done: fact.solved, total: fact.total }) });
    }
    // Two students of one full name are told apart by the login.
    return [member.login, text].filter(Boolean).join(', ') || null;
  };

  const oneMore = canAdd ? (
    <Button
      label={m.planner.draftNew.oneMore}
      variant="outline"
      size="md"
      leftIcon="plus"
      onPress={() => setChoosing(true)}
      disabled={busy}
      style={styles.oneMore}
      testID="draft-new-one-more"
    />
  ) : null;

  const student = only ? (
    <View style={styles.students}>
      <ListRow
        left={<Avatar name={only.name} tone="neutral" />}
        title={only.name}
        subtitle={captionOf(only) ?? undefined}
        subtitleLines={2}
        chevron={onChangeStudent !== undefined}
        divider={false}
        inset={0}
        style={styles.member}
        // The site's read-only field with «Сменить»: the whole row goes back to the chooser.
        onPress={onChangeStudent}
        accessibilityLabel={`${lessonForm.studentLabel}: ${[only.name, captionOf(only)].filter(Boolean).join(', ')}${onChangeStudent ? `. ${lessonForm.changeStudent}` : ''}`}
        disabled={busy}
        testID="draft-new-student"
      />
      {oneMore}
    </View>
  ) : null;

  const studentRows = only ? null : (
    // The names say who they are; what the list is called is for the screen reader.
    <View ref={studentsRef} collapsable={false} accessibilityLabel={t.studentsLabel} style={styles.students} testID="draft-new-students">
      {students.map((entry) => (
        <CheckRow
          key={entry.id}
          left={<Avatar name={entry.name} tone="neutral" />}
          label={entry.name}
          description={captionOf(entry) ?? undefined}
          descriptionLines={2}
          accessibilityLabel={[entry.name, captionOf(entry)].filter(Boolean).join(', ')}
          checked={studentIds.includes(entry.id)}
          onChange={(checked) => tickInForm(entry.id, checked)}
          disabled={busy}
          testID={`draft-new-student-${entry.id}`}
        />
      ))}
      {oneMore}
    </View>
  );

  const when = (
    <>
      <DateTimeField
        // The device wall clock: the time is shown and entered in the user's own zone, never with a suffix.
        label={t.deadlineLabel}
        value={deadlineAt}
        onChange={(value) => change({ deadlineAt: value })}
        today={() => zonedDayKey(Date.now(), zone)}
        // A deadline cannot be a day that has passed (93-sync-lessons §2.9); it keeps the 23:59 default.
        disablePastDays
        placeholder={t.deadlinePlaceholder}
        suggestion={suggestion}
        open={deadlineOpen}
        onOpenChange={setDeadlineOpen}
        labels={dateTimeLabels}
        locale={locale}
        disabled={busy}
        testID="draft-new-deadline"
      />
      {mode === 'ai' ? (
        <View style={styles.field}>
          <Text variant="label">{t.dailyMinutesLabel}</Text>
          {/* Same range and step as a lesson's duration: 15…240 minutes in steps of 5. */}
          <View style={styles.minutes}>
            <DurationStepper value={dailyMinutes} onChange={(minutes) => change({ dailyMinutes: minutes })} accessibilityLabel={t.dailyMinutesLabel} disabled={busy} testID="draft-new-daily-minutes" />
            {/* What it comes to until the deadline: a value, so it stays with the hints off. */}
            {totalTime ? (
              <Text variant="small" color="textMuted" tabular style={styles.total} testID="draft-new-total">
                {totalTime}
              </Text>
            ) : null}
          </View>
          <Hint>
            <Text variant="small" color="textMuted">
              {t.dailyMinutesHint}
            </Text>
          </Hint>
        </View>
      ) : null}
    </>
  );

  const tasks = (
    <View ref={tasksRef} style={styles.fields} collapsable={false}>
      {form.aiAvailable ? (
        <View style={styles.field}>
          <Text variant="label">{lessonForm.tasksLabel}</Text>
          <Segmented
            fill
            accessibilityLabel={t.modeAria}
            options={[
              { value: 'ai', label: tc.modeAi },
              { value: 'manual', label: tc.modeManual, disabled: topics.length === 0 },
            ]}
            value={mode}
            onChange={(next) => {
              if (next !== mode && !theme.tablet) carryTasks();
              change({ mode: next });
              setNotice(null);
            }}
            disabled={busy}
            testID="draft-new-mode"
          />
        </View>
      ) : null}
      {mode === 'ai' ? (
        <View style={styles.wish}>
          {byNoteOnly.length === 0 ? null : form.sourceLessonId ? (
            // The topics come from the lesson: nothing has to be written, and only what must not be is said.
            <Text variant="small" color="textMuted" testID="draft-new-by-note">
              {only ? m.planner.draftNew.lessonByNote : format(m.planner.draftNew.lessonByNoteFor, { names: byNoteOnly.map((member) => member.name).join(', ') })}
            </Text>
          ) : (
            <AiByNoteOnly names={only ? undefined : byNoteOnly.map((member) => member.name)} testID="draft-new-by-note" />
          )}
          <TextArea
            ref={noteRef}
            label={t.noteLabel}
            // The «287 / 500» counter near the limit is the field's own (94 R14).
            // After a lesson an empty wish has a meaning of its own: the topics of that lesson.
            placeholder={form.sourceLessonId ? m.planner.draftNew.lessonNote : byNoteOnly.length > 0 ? t.notePlaceholder : m.common.aiWish}
            value={teacherNote}
            onChangeText={(note) => change({ teacherNote: note })}
            maxLength={META_LIMITS.maxTeacherNoteLength}
            disabled={busy}
            testID="draft-new-note"
          />
        </View>
      ) : null}
    </View>
  );

  const toggle = (id: string) => {
    kept.change((current) => ({ ...current, studentName, numberIds: toggleId(current.numberIds.filter((picked) => free.has(picked)), id) }));
    setNotice(null);
  };

  const actions = (
    <View style={styles.actions}>
      <FormNotice value={notice} onDismiss={() => setNotice(null)} testID="draft-new" />
      {mode === 'manual' ? (
        <PickedSummary
          numbers={pickedNumbersOf(topics, numberIds)}
          onRemove={toggle}
          limits={roomLeft <= 0 ? [format(tc.limitReached, { max: LIMITS.maxItemsPerPart })] : []}
          disabled={busy}
          onClear={() => change({ numberIds: [] })}
          testID="draft-new"
        />
      ) : null}
      {!busy && nobody ? (
        <Button label={m.planner.draftNew.pickStudent} leftIcon="user" fullWidth size={theme.tablet ? 'md' : 'lg'} onPress={askForStudent} testID="draft-new-pick-student" />
      ) : !busy && !deadlineReady(deadlineAt, new Date(now)) ? (
        <Button
          label={m.common.deadline.set}
          leftIcon="calendar"
          fullWidth
          size={theme.tablet ? 'md' : 'lg'}
          onPress={() => setDeadlineOpen(true)}
          testID="draft-new-set-deadline"
        />
      ) : (
        <Button
          label={busy ? t.creating : noNumbers ? m.common.actions.pickNumbers : asksWish ? m.common.actions.writeWish : mode === 'ai' ? t.submit : t.submitManual}
          leftIcon={asksWish ? 'edit' : mode === 'ai' ? 'sparkles' : noNumbers ? undefined : 'plus'}
          fullWidth
          size={theme.tablet ? 'md' : 'lg'}
          loading={busy}
          disabled={wait.waiting}
          onPress={submit}
          testID="draft-new-submit"
        />
      )}
      <RetryWaitLine seconds={wait.seconds} testID="draft-new-wait" />
    </View>
  );

  // Numbers handed over with the form, or picked before it was left. Not the ones being picked now: the topic would jump with every tap.
  const [openedOn] = useState(numberIds);

  const picker = (layout: 'list' | 'inline', above?: ReactNode) => (
    <LessonNumberPicker
      topics={topics}
      // Numbers handed over with the form: their topic is the first thing to see; else the one the student, or the first of several, works on now, and never
      // the first topic of the bank, when anything is known of him.
      initialTopicId={topicOfSet(form.topics.map((topic) => ({ topicId: topic.id, numbers: topic.numbers })), openedOn) ?? openingTopicId}
      loading={!settled}
      selectedIds={numberIds}
      onToggle={toggle}
      remaining={roomLeft}
      header={above}
      layout={layout}
      listRef={listRef}
      disabled={busy}
      testID="draft-new-numbers"
    />
  );

  const cards = (
    <>
      {studentRows ? <Card>{studentRows}</Card> : null}
      <Card style={styles.fields}>
        {student}
        {when}
        {tasks}
      </Card>
    </>
  );

  const page = theme.tablet ? (
    <Screen testID="draft-new-form" header={header} scroll={false} maxWidth="full">
      {top}
      <Panels>
        <Panel weight={roomy ? 2 : 1} contentStyle={styles.fields} scrollRef={studentsPanelRef}>
          {student}
          {studentRows}
          {when}
        </Panel>
        {/* As in the form of a lesson (`SoloLessonForm`). */}
        <Panel weight={roomy ? 3 : 1} contentStyle={styles.fields} scrollRef={scrollRef} footer={actions} footerAt={mode === 'manual' ? 'bottom' : 'content'}>
          {tasks}
          {mode === 'manual' ? picker('inline') : null}
        </Panel>
      </Panels>
    </Screen>
  ) : mode === 'manual' ? (
    // The grid can be long: the picker owns the list and the form scrolls above it as its header.
    <Screen testID="draft-new-form" header={header} scroll={false} padded={false} maxWidth="full" footer={actions}>
      {picker(
        'list',
        <View style={styles.listHeader}>
          {top}
          {cards}
        </View>,
      )}
    </Screen>
  ) : (
    <Screen testID="draft-new-form" header={header} footer={actions} scrollRef={scrollRef}>
      {top}
      {cards}
    </Screen>
  );

  return (
    <>
      {page}
      {/* Beside the page, at one place for every window and for both ways of picking: a tablet may be turned while it is open. */}
      {canAdd && first ? (
        <DraftStudentsSheet
          visible={choosing}
          ticked={sheetTicks(draft, first)}
          onToggle={(entry, checked) => {
            setNotice(null);
            kept.change((current) => ({ ...withTick(current, first.id, entry, checked), studentName }));
          }}
          onClose={closeChoice}
        />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space.lg },
  // A named control stands under its label as in the fields next to it (`FieldShell`).
  field: { gap: t.space.xxs },
  wish: { gap: t.space.sm },
  // The first line of the card, on the left edge of its fields: 44 to press, without the air of a list row.
  member: { minHeight: t.sizes.minTouch, paddingVertical: 0, marginTop: -t.space.sm },
  students: { gap: t.space.xs },
  // At its own width: the gradient button of the page is the wide one.
  oneMore: { alignSelf: 'flex-start' },
  minutes: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  total: { flex: 1, minWidth: 0 },
  listHeader: { gap: t.space.block },
  actions: { gap: t.space.xs },
}));
