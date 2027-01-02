import type { FlashListRef } from '@shopify/flash-list';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance, type TextInputInstance } from 'react-native';

import { failedActionText } from '@/api';
import type { LessonNewFormModel } from '@/api/types';
import { LIMITS, META_LIMITS } from '@/api/types/limits';
import { AiByNoteOnly } from '@/components/ai-by-note-only';
import { LessonNumberPicker, type PickerRow } from '@/components/lesson-number-picker';
import { pickedNumbersOf } from '@/components/picked-numbers';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { keepDashes } from '@/domain/keep-together';
import { speedScale } from '@/domain/speed-scale';
import { topicOfSet } from '@/domain/topic-of-set';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { useNowTick } from '@/services/clock';
import { useKeptForm } from '@/services/kept-forms';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, Button, Card, ListRow, Panel, Panels, Screen, Segmented, Select, Text, TextArea, useWideTablet, type SelectOption } from '@/ui';

import { EMPTY_SOLO, emptyFor, isBegunLesson, isSoloDraft, reopened, sameForm, type SoloLessonDraft } from '../shared/begun-forms';
import { FormNotice, type FormNoticeValue } from '../shared/form-notice';
import { composePickerTopics } from '../shared/lesson-picker-topics';
import { PickedSummary } from '../shared/picked-summary';
import { useSectionReveal } from '../shared/use-section-reveal';
import { LessonWhenFields, type LessonDayProps } from './lesson-when-fields';
import {
  buildAiLessonInput,
  buildManualLessonInput,
  composeModeOf,
  currentSpeed,
  lessonWhenProblem,
  toggleId,
  type LessonWhen,
} from './new-lesson-logic';
import { useCreateLesson } from './use-create-lesson';
import { useNoticeReveal } from './use-notice-reveal';

export type SoloLessonFormProps = LessonDayProps & {
  form: LessonNewFormModel;
  header: ReactNode;
  /** Banners above the form (a failed refresh, «ИИ-подбор недоступен»). */
  top?: ReactNode;
};

/** "Not set" in the speed picker (the wire value is `null`). */
const NO_SPEED = 0;

/**
 * The individual lesson (the site's `SoloLessonComposeForm`, 93-sync-lessons §2.5.3) — one form for the AI
 * pick and the manual choice: **who** (the student — a row that goes back to the chooser), **when** (start,
 * duration, title; kept across the AI ↔ manual switch), **tasks** (the switch, then the AI wishes and the speed of
 * the student, or the number grid). The main button is pinned under the form: until the start is complete and in the
 * future it is «Поставить время» and opens the date, then by hand without a number «Выбрать номера» — it brings the
 * topic into sight and says over itself what is missing. The student hears of the lesson at once, and his row says so
 * before it is made. Success opens the new lesson's board in place of the form. On a phone the switch keeps its place on
 * the screen (`useSectionReveal`).
 *
 * Of a student the AI may not read about it picks by the wish alone (100 §6.5): that is said over the field, there is no speed to give, and
 * without a word in it the main button is «Написать просьбу».
 *
 * What has been typed waits for this student (`useKeptForm`): a look at the topics, or a closed app, used to empty the form. Only what is
 * not true any more is left out — a time that has passed, numbers that are gone from the bank. Opened from a day of the schedule (`day`), the form
 * has that day and no hour; one that was begun for another day moves to it (`reopened`).
 */
export function SoloLessonForm({ form, header, top, day, onPickStart }: SoloLessonFormProps) {
  const styles = useStyles();
  const theme = useTheme();
  // Narrower, two fifths of the window do not hold a field with the name the lesson gets by itself («Математика, понедельник 18:00»).
  const roomy = useWideTablet();
  // A time that was ahead when it was picked passes while the form stands open.
  const now = useNowTick(30_000);
  const navigation = useAppNavigation();
  const { dict, m, zone } = useI18n();
  const t = dict.planner.lessonCreateForm;
  const tc = dict.planner.lessonCompose;

  const member = form.member;
  // His lessons and homeworks, and the topic he works on now. Asked as the form opens, as in «Новое ДЗ»: by hand, the numbers have it already.
  const { settled, statusOf, noteOf, isOnLesson, isOnLessonAhead, isGiven, openingTopicId } = useStudentNumberFacts(member.id, true);
  const topics = useMemo(
    () => composePickerTopics(form.composeTopics, settled ? { statusOf, noteOf, isOnLesson, isOnLessonAhead, isGiven } : undefined),
    [form.composeTopics, settled, statusOf, noteOf, isOnLesson, isOnLessonAhead, isGiven],
  );
  const empty = emptyFor(EMPTY_SOLO, day);
  const kept = useKeptForm<SoloLessonDraft>({ member: 'planner', name: 'lesson', id: member.id }, { empty, isForm: isSoloDraft, isEmpty: (value) => sameForm(value, empty) });
  /** The form as it was sent: it stands under the spinner, and until the page of the lesson is there, though nothing is kept any more. */
  const [sent, setSent] = useState<SoloLessonDraft | null>(null);
  const draft = sent ?? kept.value;
  const { when, mode: chosenMode, note: teacherNote } = draft;
  const change = (patch: Partial<SoloLessonDraft>) => kept.change({ ...patch, studentName: member.name });
  const changeWhen = (patch: Partial<LessonWhen>) => {
    kept.change((current) => ({ ...current, studentName: member.name, when: { ...current.when, ...patch } }));
    if (patch.startsAt !== undefined) onPickStart(patch.startsAt);
  };
  // Only of a form that was left: a time that passes while it stands open stays in the field, and the button says what to do.
  const reopen = useRef(() => {
    const form = reopened(kept.value, { day, now: new Date(), isBegun: isBegunLesson });
    if (form !== kept.value) kept.change(() => ({ ...form, studentName: member.name }));
  });
  useEffect(() => reopen.current(), []);
  const inBank = useMemo(() => new Set(topics.flatMap((topic) => topic.numbers.map((number) => number.id))), [topics]);
  const selectedIds = useMemo(() => draft.numberIds.filter((id) => inBank.has(id)), [draft.numberIds, inBank]);
  const [dateOpen, setDateOpen] = useState(false);
  const [notice, setNotice] = useState<FormNoticeValue | null>(null);

  const create = useCreateLesson({ onCreated: kept.forget });
  const wait = useRetryWait();
  const mode = composeModeOf(chosenMode, form.aiAvailable, topics.length);
  const speed = currentSpeed(member, draft.speed);
  const busy = create.isPending;
  // Picked before the form was left. Not the ones being picked now: the topic would jump with every tap.
  const [openedOn] = useState(selectedIds);
  // At most 40 numbers in a set: from there on the picker locks the unpicked cards and the footer says why.
  const roomLeft = LIMITS.maxItemsPerPart - selectedIds.length;
  const timeSet = lessonWhenProblem(when, new Date(now)) === null;

  // The page, the panel of a tablet, or the list whose header the form is.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const listRef = useRef<FlashListRef<PickerRow>>(null);
  const page = () => scrollRef.current ?? (listRef.current?.getNativeScrollRef() as ScrollViewInstance | null | undefined) ?? null;
  const reveal = useNoticeReveal(page);
  const tasksPanelRef = useRef<ScrollViewInstance>(null);
  const { sectionRef: tasksRef, carry: carryTasks, show: showTasks } = useSectionReveal(() => (theme.tablet ? tasksPanelRef.current : page()), mode);

  const speedOptions: SelectOption<number>[] = [
    { value: NO_SPEED, label: t.speedNotSet },
    ...speedScale({ of: dict.students.aiProfile.speedOf, slow: m.planner.lessonNew.speedSlow, fast: m.planner.lessonNew.speedFast }),
  ];

  const noNumbers = mode === 'manual' && selectedIds.length === 0;
  // The AI knows nothing of him: without a wish there is nothing to pick by.
  const byNoteOnly = mode === 'ai' && form.aiByNoteOnly;
  const asksWish = byNoteOnly && teacherNote.trim() === '';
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
    setNotice(null);
    setSent(draft);
    const input =
      mode === 'ai'
        ? buildAiLessonInput({ studentId: member.id, teacherNote, speed }, when, zone)
        : buildManualLessonInput({ studentId: member.id, numberIds: selectedIds }, when, zone);
    create.mutate(input, {
      onError: (failure) => {
        setSent(null);
        wait.note(failure);
        // `startsAtRequired`, `invalidStartsAt`, `startsAtInPast` (the form stood open until its time had passed),
        // `tooManyNumbers`, `studentNotFound`, `rateLimited`, no network — each with its own text.
        setNotice({ tone: 'error', text: failedActionText(failure, mode === 'ai' ? t.createFailed : tc.composeFailed) });
      },
    });
  };

  // Only for a namesake the login: two students of one full name are told apart by it.
  const about = [member.login, m.planner.told.self].filter(Boolean).join(', ');
  const who = (
    <ListRow
      left={<Avatar name={member.name} tone="neutral" />}
      title={member.name}
      subtitle={about}
      subtitleLines={2}
      chevron
      divider={false}
      inset={0}
      style={styles.member}
      // The site's read-only field with «Сменить»: the whole row goes back to the chooser.
      onPress={() => navigation.replace({ screen: 'planner.lessonNew', day })}
      accessibilityLabel={`${t.studentLabel}: ${member.name}, ${about}. ${t.changeStudent}`}
      disabled={busy}
      testID="lesson-new-student"
    />
  );

  const whenFields = (
    <LessonWhenFields
      value={when}
      onChange={changeWhen}
      dateOpen={dateOpen}
      onDateOpenChange={setDateOpen}
      askedDay={day}
      student={member}
      reveal={reveal}
      disabled={busy}
      testID="lesson-new"
    />
  );

  const tasks = (
    <View ref={tasksRef} style={styles.fields} collapsable={false}>
      <View style={styles.field}>
        <Text variant="label">{t.tasksLabel}</Text>
        <Segmented
          fill
          accessibilityLabel={tc.modeAria}
          options={[
            { value: 'ai', label: tc.modeAi, disabled: !form.aiAvailable, accessibilityLabel: form.aiAvailable ? tc.modeAi : tc.aiUnavailable },
            { value: 'manual', label: tc.modeManual, disabled: topics.length === 0 },
          ]}
          value={mode}
          onChange={(next) => {
            if (next !== mode && !theme.tablet) carryTasks();
            change({ mode: next });
            setNotice(null);
          }}
          disabled={busy}
          testID="lesson-new-mode"
        />
      </View>
      {mode === 'ai' ? (
        <>
          <View style={styles.group}>
            {byNoteOnly ? <AiByNoteOnly testID="lesson-new-by-note" /> : null}
            <TextArea
              ref={noteRef}
              label={t.noteLabel}
              placeholder={byNoteOnly ? t.notePlaceholder : m.common.aiWish}
              value={teacherNote}
              onChangeText={(note) => change({ note })}
              maxLength={META_LIMITS.maxTeacherNoteLength}
              disabled={busy}
              testID="lesson-new-note"
            />
          </View>
          {/* SPEC-GAP: 93-sync-lessons §2.5.3 has the speed as the first field, under the student. Two teachers met it before the day and the
              time, and took it for a mark they had to give: it stands with what it is for, and its name says so. */}
          {byNoteOnly ? null : (
            <View style={styles.group}>
              <Select
                label={m.common.speedForAi}
                options={speedOptions}
                value={speed ?? NO_SPEED}
                onChange={(value) => change({ speed: value === NO_SPEED ? null : value })}
                placeholder={t.speedNotSet}
                closeLabel={m.common.actions.close}
                sheetTitle={m.common.speedForAi}
                disabled={busy}
                testID="lesson-new-speed"
              />
              <Hint>
                <Text variant="small" color="textMuted">
                  {keepDashes(t.speedHint)}
                </Text>
              </Hint>
            </View>
          )}
        </>
      ) : null}
    </View>
  );

  const toggle = (numberId: string) => {
    kept.change((current) => ({ ...current, studentName: member.name, numberIds: toggleId(current.numberIds.filter((id) => inBank.has(id)), numberId) }));
    setNotice(null);
  };

  const summary =
    mode === 'manual' ? (
      <PickedSummary
        numbers={pickedNumbersOf(topics, selectedIds)}
        onRemove={toggle}
        limits={roomLeft <= 0 ? [format(tc.limitReached, { max: LIMITS.maxItemsPerPart })] : []}
        disabled={busy}
        onClear={() => change({ numberIds: [] })}
        testID="lesson-new"
      />
    ) : null;

  const actions = (
    <View style={styles.actions}>
      <FormNotice value={notice} onDismiss={() => setNotice(null)} testID="lesson-new" />
      {summary}
      {!busy && !timeSet ? (
        <Button
          label={m.planner.lessonNew.setTime}
          leftIcon="calendar"
          fullWidth
          size={theme.tablet ? 'md' : 'lg'}
          onPress={() => setDateOpen(true)}
          testID="lesson-new-set-time"
        />
      ) : (
        <Button
          label={busy ? (mode === 'ai' ? t.creating : tc.composing) : noNumbers ? m.common.actions.pickNumbers : asksWish ? m.common.actions.writeWish : tc.compose}
          leftIcon={mode !== 'ai' ? undefined : asksWish ? 'edit' : 'sparkles'}
          fullWidth
          size={theme.tablet ? 'md' : 'lg'}
          loading={busy}
          disabled={wait.waiting}
          onPress={submit}
          testID="lesson-new-submit"
        />
      )}
      <RetryWaitLine seconds={wait.seconds} testID="lesson-new-wait" />
    </View>
  );

  const picker = (layout: 'list' | 'inline', above?: ReactNode) => (
    <LessonNumberPicker
      topics={topics}
      // The first topic of the bank is «Линейные уравнения» for a student of any class.
      initialTopicId={topicOfSet(form.composeTopics.map((topic) => ({ topicId: topic.id, numbers: topic.numbers })), openedOn) ?? openingTopicId}
      loading={!settled}
      selectedIds={selectedIds}
      onToggle={toggle}
      remaining={roomLeft}
      header={above}
      layout={layout}
      listRef={listRef}
      disabled={busy}
      testID="lesson-new-numbers"
    />
  );

  if (theme.tablet) {
    return (
      <Screen testID="lesson-new-solo" header={header} scroll={false} maxWidth="full">
        {top}
        <Panels>
          <Panel weight={roomy ? 2 : 1} contentStyle={styles.fields} scrollRef={scrollRef}>
            {who}
            {whenFields}
          </Panel>
          {/* Under the last field, as in a form of paper; the grid of numbers changes its height with every topic, and there it is pinned. */}
          <Panel weight={roomy ? 3 : 1} contentStyle={styles.fields} scrollRef={tasksPanelRef} footer={actions} footerAt={mode === 'manual' ? 'bottom' : 'content'}>
            {tasks}
            {mode === 'manual' ? picker('inline') : null}
          </Panel>
        </Panels>
      </Screen>
    );
  }

  const formCard = (
    <Card style={styles.fields}>
      {who}
      {whenFields}
      {tasks}
    </Card>
  );

  if (mode === 'manual') {
    // The grid can be long: the picker owns the list and the form scrolls above it as its header.
    return (
      <Screen testID="lesson-new-solo" header={header} scroll={false} padded={false} maxWidth="full" footer={actions}>
        {picker(
          'list',
          <View style={styles.listHeader}>
            {top}
            {formCard}
          </View>,
        )}
      </Screen>
    );
  }

  return (
    <Screen testID="lesson-new-solo" header={header} footer={actions} scrollRef={scrollRef}>
      {top}
      {formCard}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space.lg },
  group: { gap: t.space.sm },
  // A named control stands under its label as in the fields next to it (`FieldShell`).
  field: { gap: t.space.xxs },
  // The first line of the card, on the left edge of its fields: 44 to press, without the air of a list row.
  member: { minHeight: t.sizes.minTouch, paddingVertical: 0, marginTop: -t.space.sm },
  listHeader: { gap: t.space.block },
  actions: { gap: t.space.xs },
}));
