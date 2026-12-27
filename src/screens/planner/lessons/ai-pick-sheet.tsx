import { useRef, useState } from 'react';
import { Keyboard, View, type TextInputInstance } from 'react-native';

import type { ParticipantPlanRequest } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { AiByNoteOnly } from '@/components/ai-by-note-only';
import { RetryWaitLine } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, Notice, Segmented, Text, TextArea } from '@/ui';

import { AI_APPEND_DEFAULT, AI_APPEND_MAX, aiPickModes, aiPickRequest, type AiPickMode, type AiPickTarget } from './board-logic';
import { CountStepper } from './count-stepper';

/** What stands in the form and has not been sent: the mode, the words (null — nothing typed) and how many. */
export type AiPickDraft = { mode: AiPickMode | null; typed: string | null; addCount: number };

const EMPTY_DRAFT: AiPickDraft = { mode: null, typed: null, addCount: AI_APPEND_DEFAULT };

export type AiPickSheetProps = {
  visible: boolean;
  /** The student's set has numbers: the pick appends or edits (or, on an open lesson, replaces). */
  hasItems: boolean;
  /** Whose set it is: an open lesson may be replaced too, a homework draft is edited or picked anew (`aiPickModes`). */
  target: AiPickTarget;
  /** The AI may not read about this student (`aiByNoteOnly`): it picks by the wish alone (100 §6.5). */
  byNoteOnly: boolean;
  /** The student's name: the sheet's title says whose set it is. */
  studentName: string;
  /** What the set was picked by the last time: a pick of a whole set begins with these words, an edit of the set does not. */
  initialNote?: string;
  /** The limit of the picks is cooling down (`429`): the owner keeps it, a reopened sheet is still locked. */
  waitSeconds: number;
  /**
   * The form as the teacher has left it for this student; null — not begun. Its owner keeps it for as long as the page is open: a wish of
   * three lines was gone when the sheet was closed to look at a number once more.
   */
  draft: AiPickDraft | null;
  onDraftChange: (draft: AiPickDraft | null) => void;
  onClose: () => void;
  onClosed?: () => void;
  /** Asks for the pick; resolves to the words of the refusal, or to null — accepted. */
  onSubmit: (params: ParticipantPlanRequest) => Promise<string | null>;
};

/**
 * «Подобрать ИИ» / «Изменить с ИИ» of one student (the site's `LessonBoardAiPickForm`): the topic and wishes are
 * written in words — there is no topic picker (owner 01.12.2026). An empty set is picked from the comment;
 * a set with numbers gets new ones at the end of the main part («Добавить к набору», how many — 1…10) or is
 * edited on request («Изменить по просьбе»: the AI removes and adds only what is asked); an open lesson can
 * also replace the set. A homework draft is edited by request or picked anew (owner 23.12.2026). Why an edit is safe is a hint;
 * that a new pick loses the set is a warning and stays visible.
 *
 * Of a student the AI may not read about, a new pick and an edit need a wish: until there is one the main button is «Написать просьбу» and
 * leads into the field. More numbers can be added to his set without a word: the set itself says what it is about.
 *
 * The sheet closes only when the pick is accepted (owner 24.12.2026, 99 §7.6). A refusal — the AI's limit, a full queue, no
 * connection — is said here, under the fields: the wish is still in its field, and the next change of the form takes the refusal
 * away. Said over the board, it was past the edge of the screen and the words were lost. Closed without sending, the wish waits for this
 * student (`draft`).
 */
export function AiPickSheet({ visible, hasItems, target, byNoteOnly, studentName, initialNote = '', waitSeconds, draft, onDraftChange, onClose, onClosed, onSubmit }: AiPickSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard.aiPick;
  // The words that differ for a draft: «Подобрать заново», «Весь набор заменится новым.»
  const texts = target === 'draft' ? { ...t, ...dict.planner.homeworkPlans.aiPick } : t;
  const { mode: picked, typed, addCount } = draft ?? EMPTY_DRAFT;
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  /** The pick is accepted: the words stay under the eye until the sheet is gone, and then they are forgotten. */
  const [sent, setSent] = useState(false);

  const modes = aiPickModes(hasItems, target);
  const current: AiPickMode | null = picked !== null && modes.includes(picked) ? picked : (modes[0] ?? null);
  const editing = current === 'edit';
  const appending = current === 'append';
  const note = typed ?? (editing || appending ? '' : initialNote);
  const request = aiPickRequest({ mode: current ?? 'append', note, addCount }, hasItems, target);
  const asksWish = byNoteOnly && !appending && note.trim() === '';
  const field = useRef<TextInputInstance>(null);

  /** A change of the form: what was refused is not what stands in it any more. */
  const change = (patch: Partial<AiPickDraft>) => {
    setRefusal(null);
    onDraftChange({ ...(draft ?? EMPTY_DRAFT), ...patch });
  };
  const submit = async () => {
    if (asksWish) {
      field.current?.focus();
      return;
    }
    if (!request || sending) return;
    // The answer comes under the fields, where the keyboard was.
    Keyboard.dismiss();
    setRefusal(null);
    setSending(true);
    const refused = await onSubmit(request);
    setSending(false);
    if (refused === null) {
      setSent(true);
      onClose();
    } else setRefusal(refused);
  };

  const modeLabels: Record<AiPickMode, string> = { append: t.modeAppend, edit: texts.modeEdit, replace: texts.modeReplace };

  return (
    <BottomSheet
      visible={visible}
      // Also on blur: a pick on its way keeps the sheet, its answer has no other place.
      onClose={() => {
        if (!sending) onClose();
      }}
      dismissible={!sending}
      onClosed={() => {
        // Sent, or without a word in it: nothing waits. A mode or a figure alone is no wish.
        if (sent || !typed?.trim()) onDraftChange(null);
        setSent(false);
        setRefusal(null);
        onClosed?.();
      }}
      closeLabel={m.common.actions.close}
      title={`${hasItems ? t.reopen : t.open} · ${studentName}`}
      footer={
        <Button
          label={asksWish ? m.common.actions.writeWish : editing ? t.submitEdit : appending ? t.submitAppend : t.submit}
          variant="dark"
          leftIcon={asksWish ? 'edit' : 'sparkles'}
          fullWidth
          loading={sending}
          disabled={(request === null && !asksWish) || waitSeconds > 0}
          onPress={submit}
          testID="lesson-ai-pick-submit"
        />
      }
      testID="lesson-ai-pick-sheet"
    >
      <View style={styles.content}>
        {modes.length > 0 ? (
          <Segmented
            fill
            accessibilityLabel={t.modeAria}
            options={modes.map((value) => ({ value, label: modeLabels[value], shortLabel: m.planner.lessonBoard.aiModeShort[value] }))}
            // Two full names fit a phone, three do not.
            compact={modes.length > 2 && !theme.tablet}
            value={current}
            onChange={(value) => change({ mode: value })}
            disabled={sending}
            testID="lesson-ai-pick-mode"
          />
        ) : null}
        <View style={styles.wish}>
          {byNoteOnly ? <AiByNoteOnly testID="lesson-ai-pick-by-note" /> : null}
          <TextArea
            ref={field}
            label={editing ? t.editLabel : t.noteLabel}
            placeholder={editing ? texts.editPlaceholder : byNoteOnly ? t.notePlaceholder : m.common.aiWish}
            value={note}
            onChangeText={(value) => change({ typed: value })}
            maxLength={META_LIMITS.maxTeacherNoteLength}
            disabled={sending}
            testID="lesson-ai-pick-note"
          />
        </View>
        {appending ? (
          <View style={styles.field}>
            <Text variant="label">{t.addCountLabel}</Text>
            <CountStepper
              value={addCount}
              min={1}
              max={AI_APPEND_MAX}
              onChange={(value) => change({ addCount: value })}
              disabled={sending}
              accessibilityLabel={t.addCountLabel}
              decreaseLabel={m.planner.lessonBoard.addCountDecrease}
              increaseLabel={m.planner.lessonBoard.addCountIncrease}
              testID="lesson-ai-pick-count"
            />
          </View>
        ) : null}
        {editing || appending ? (
          <Hint>
            <Text variant="small" color="textMuted">
              {editing ? texts.editNote : t.appendNote}
            </Text>
          </Hint>
        ) : current === 'replace' ? (
          // A warning, not a hint: the set is replaced — it stays visible with hints off.
          <Text variant="small" color="textMuted" testID="lesson-ai-pick-replace-warning">
            {texts.replaceWarning}
          </Text>
        ) : null}
        {refusal ? <Notice tone="error" text={refusal} testID="lesson-ai-pick-refusal" /> : null}
        <RetryWaitLine seconds={waitSeconds} testID="lesson-ai-pick-wait" />
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.field },
  field: { gap: t.space.xxs },
  wish: { gap: t.space.sm },
}));
