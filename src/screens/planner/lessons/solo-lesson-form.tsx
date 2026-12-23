import { useMemo, useState, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { errorText } from '@/api';
import type { LessonNewFormModel } from '@/api/types';
import { LIMITS, META_LIMITS } from '@/api/types/limits';
import { LessonNumberPicker, countSelectedTopics } from '@/components/lesson-number-picker';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { keepDashes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, IconButton, ListRow, Notice, Panel, Panels, Screen, Segmented, Select, Text, TextArea, type SelectOption } from '@/ui';

import { LessonWhenFields } from './lesson-when-fields';
import {
  EMPTY_LESSON_WHEN,
  buildAiLessonInput,
  buildManualLessonInput,
  composeModeOf,
  currentSpeed,
  lessonWhenReady,
  toggleId,
  type ComposeMode,
  type LessonWhen,
} from './new-lesson-logic';
import { useCreateLesson } from './use-create-lesson';

export type SoloLessonFormProps = {
  form: LessonNewFormModel;
  header: ReactNode;
  /** Banners above the form (a failed refresh, «ИИ-подбор недоступен»). */
  top?: ReactNode;
};

/** Narrower, two fifths of the window do not hold a field with its example title («Иначе: Математика, суббота 18:00»). */
const ROOMY_MIN_WINDOW = 1000;

const SPEED = META_LIMITS.speed;
/** "Not set" in the speed picker (the wire value is `null`). */
const NO_SPEED = 0;

/**
 * The individual lesson (the site's `SoloLessonComposeForm`, 93-sync-lessons §2.5.3) — one form for the AI
 * pick and the manual choice, in the site's order: **who** (the student — a row that goes back to the chooser
 * — and, for the AI, his speed), **when** (start, duration, title; kept across the AI ↔ manual switch),
 * **tasks** (the switch, then the AI wishes or the number grid). The main button is pinned under the form and
 * stays off until the start is complete and in the future (and, by hand, a number is picked). Success opens
 * the new lesson's board in place of the form.
 */
export function SoloLessonForm({ form, header, top }: SoloLessonFormProps) {
  const styles = useStyles();
  const theme = useTheme();
  const roomy = useWindowDimensions().width >= ROOMY_MIN_WINDOW;
  const navigation = useAppNavigation();
  const { dict, m, zone } = useI18n();
  const t = dict.planner.lessonCreateForm;
  const tc = dict.planner.lessonCompose;

  const member = form.member;
  const topics = form.composeTopics;
  const [when, setWhen] = useState<LessonWhen>(EMPTY_LESSON_WHEN);
  const [chosenMode, setChosenMode] = useState<ComposeMode | null>(null);
  // `undefined` until the teacher picks: the speed follows the profile, re-read after the form opened.
  const [pickedSpeed, setPickedSpeed] = useState<number | null | undefined>(undefined);
  const [teacherNote, setTeacherNote] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const create = useCreateLesson();
  const wait = useRetryWait();
  const mode = composeModeOf(chosenMode, form.aiAvailable, topics.length);
  const speed = currentSpeed(member, pickedSpeed);
  const busy = create.isPending;
  const selectedTopics = useMemo(() => countSelectedTopics(topics, selectedIds), [topics, selectedIds]);
  // At most 40 numbers in a set: from there on the picker locks the unpicked cards and the footer says why.
  const roomLeft = LIMITS.maxItemsPerPart - selectedIds.length;
  const ready = lessonWhenReady(when) && (mode === 'ai' || selectedIds.length > 0);

  const speedOptions: SelectOption<number>[] = [
    { value: NO_SPEED, label: t.speedNotSet },
    ...Array.from({ length: SPEED.max - SPEED.min + 1 }, (_, index) => ({ value: SPEED.min + index, label: String(SPEED.min + index) })),
  ];

  const submit = () => {
    if (mode === 'manual' && selectedIds.length === 0) {
      setError(tc.pickNumbers);
      return;
    }
    setError(null);
    const input =
      mode === 'ai'
        ? buildAiLessonInput({ studentId: member.id, teacherNote, speed }, when, zone)
        : buildManualLessonInput({ studentId: member.id, numberIds: selectedIds }, when, zone);
    create.mutate(input, {
      onError: (failure) => {
        wait.note(failure);
        // `startsAtRequired`, `invalidStartsAt`, `startsAtInPast` (the form stood open until its time had passed),
        // `tooManyNumbers`, `studentNotFound`, `rateLimited`, no network — each with its own text.
        setError(errorText(failure, mode === 'ai' ? t.createFailed : tc.composeFailed));
      },
    });
  };

  const who = (
    <View style={styles.group}>
      <ListRow
        title={member.name}
        // Only for a namesake: two students of one full name are told apart by the login.
        subtitle={member.login ?? undefined}
        chevron
        divider={false}
        inset={0}
        style={styles.member}
        // The site's read-only field with «Сменить»: the whole row goes back to the chooser.
        onPress={() => navigation.replace({ screen: 'planner.lessonNew' })}
        accessibilityLabel={`${t.studentLabel}: ${[member.name, member.login].filter(Boolean).join(', ')}. ${t.changeStudent}`}
        disabled={busy}
        testID="lesson-new-student"
      />
      {mode === 'ai' ? (
        <View style={styles.group}>
          <Select
            label={t.speedLabel}
            options={speedOptions}
            value={speed ?? NO_SPEED}
            onChange={(value) => setPickedSpeed(value === NO_SPEED ? null : value)}
            placeholder={t.speedNotSet}
            closeLabel={m.common.actions.close}
            sheetTitle={t.speedLabel}
            disabled={busy}
            testID="lesson-new-speed"
          />
          <Hint>
            <Text variant="small" color="textMuted">
              {keepDashes(t.speedHint)}
            </Text>
          </Hint>
        </View>
      ) : null}
    </View>
  );

  const whenFields = <LessonWhenFields value={when} onChange={(patch) => setWhen((current) => ({ ...current, ...patch }))} disabled={busy} testID="lesson-new" />;

  const tasks = (
    <View style={styles.group}>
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
            setChosenMode(next);
            setError(null);
          }}
          disabled={busy}
          testID="lesson-new-mode"
        />
      </View>
      {mode === 'ai' ? (
        <TextArea
          label={t.noteLabel}
          placeholder={t.notePlaceholder}
          value={teacherNote}
          onChangeText={setTeacherNote}
          maxLength={META_LIMITS.maxTeacherNoteLength}
          disabled={busy}
          testID="lesson-new-note"
        />
      ) : null}
    </View>
  );

  const toggle = (numberId: string) => {
    setSelectedIds((current) => toggleId(current, numberId));
    setError(null);
  };

  const summary =
    mode === 'manual' && selectedIds.length > 0 ? (
      <View style={styles.summary}>
        <View style={styles.summaryText}>
          <Text variant="small" color="textMuted" tabular testID="lesson-new-selected">
            {selectedTopics > 1 ? format(tc.selectedAcrossTopics, { n: selectedIds.length, topics: selectedTopics }) : format(tc.selected, { n: selectedIds.length })}
          </Text>
          {roomLeft <= 0 ? (
            <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="lesson-new-limit">
              {format(tc.limitReached, { max: LIMITS.maxItemsPerPart })}
            </Text>
          ) : null}
        </View>
        <IconButton icon="close" accessibilityLabel={tc.clearSelection} onPress={() => setSelectedIds([])} disabled={busy} testID="lesson-new-clear" />
      </View>
    ) : null;

  const actions = (
    <View style={styles.actions}>
      {error ? <Notice tone="error" text={error} onDismiss={() => setError(null)} dismissLabel={m.common.actions.close} testID="lesson-new-error" /> : null}
      {summary}
      <Button
        label={mode === 'ai' ? (busy ? t.creating : tc.compose) : busy ? tc.composing : tc.compose}
        leftIcon={mode === 'ai' ? 'sparkles' : undefined}
        fullWidth
        size={theme.tablet ? 'md' : 'lg'}
        loading={busy}
        disabled={!ready || wait.waiting}
        onPress={submit}
        testID="lesson-new-submit"
      />
      <RetryWaitLine seconds={wait.seconds} testID="lesson-new-wait" />
    </View>
  );

  const picker = (layout: 'list' | 'inline', above?: ReactNode) => (
    <LessonNumberPicker
      topics={topics}
      selectedIds={selectedIds}
      onToggle={toggle}
      remaining={roomLeft}
      header={above}
      layout={layout}
      disabled={busy}
      testID="lesson-new-numbers"
    />
  );

  if (theme.tablet) {
    return (
      <Screen testID="lesson-new-solo" header={header} scroll={false} maxWidth="full">
        {top}
        <Panels>
          <Panel weight={roomy ? 2 : 1} contentStyle={styles.fields}>
            {who}
            {whenFields}
          </Panel>
          <Panel weight={roomy ? 3 : 1} contentStyle={styles.fields} footer={actions}>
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
    <Screen testID="lesson-new-solo" header={header} footer={actions}>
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
  listHeader: { gap: t.space.block, paddingTop: t.space.sm },
  actions: { gap: t.space.xs },
  summary: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  summaryText: { flex: 1, minWidth: 0 },
}));
