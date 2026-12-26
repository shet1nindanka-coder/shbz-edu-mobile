import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import type { ParticipantPlanRequest } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { RetryWaitLine } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Button, Notice, Segmented, Text, TextArea } from '@/ui';

import { AI_APPEND_DEFAULT, AI_APPEND_MAX, aiPickModes, aiPickRequest, type AiPickMode, type AiPickTarget } from './board-logic';
import { CountStepper } from './count-stepper';

export type AiPickSheetProps = {
  visible: boolean;
  /** The student's set has numbers: the pick appends or edits (or, on an open lesson, replaces). */
  hasItems: boolean;
  /** Whose set it is: an open lesson may be replaced too, a homework draft is edited or picked anew (`aiPickModes`). */
  target: AiPickTarget;
  /** The student's name: the sheet's title says whose set it is. */
  studentName: string;
  /** What the set was picked by the last time: a pick of a whole set begins with these words, an edit of the set does not. */
  initialNote?: string;
  /** The limit of the picks is cooling down (`429`): the owner keeps it, a reopened sheet is still locked. */
  waitSeconds: number;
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
 * The sheet closes only when the pick is accepted (owner 24.12.2026, 99 §7.6). A refusal — the AI's limit, a full queue, no
 * connection — is said here, under the fields: the wish is still in its field, and the next change of the form takes the refusal
 * away. Said over the board, it was past the edge of the screen and the words were lost.
 */
export function AiPickSheet({ visible, hasItems, target, studentName, initialNote = '', waitSeconds, onClose, onClosed, onSubmit }: AiPickSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard.aiPick;
  // The words that differ for a draft: «Подобрать заново», «Весь набор заменится новым.»
  const texts = target === 'draft' ? { ...t, ...dict.planner.homeworkPlans.aiPick } : t;
  const [picked, setPicked] = useState<AiPickMode | null>(null);
  /** null — nothing typed yet: the field shows what the mode begins with. */
  const [typed, setTyped] = useState<string | null>(null);
  const [addCount, setAddCount] = useState(AI_APPEND_DEFAULT);
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const modes = aiPickModes(hasItems, target);
  const current: AiPickMode | null = picked !== null && modes.includes(picked) ? picked : (modes[0] ?? null);
  const editing = current === 'edit';
  const appending = current === 'append';
  const note = typed ?? (editing || appending ? '' : initialNote);
  const request = aiPickRequest({ mode: current ?? 'append', note, addCount }, hasItems, target);

  const reset = () => {
    setPicked(null);
    setTyped(null);
    setAddCount(AI_APPEND_DEFAULT);
    setRefusal(null);
  };
  /** A change of the form: what was refused is not what stands in it any more. */
  const change = (apply: () => void) => {
    setRefusal(null);
    apply();
  };
  const submit = async () => {
    if (!request || sending) return;
    // The answer comes under the fields, where the keyboard was.
    Keyboard.dismiss();
    setRefusal(null);
    setSending(true);
    const refused = await onSubmit(request);
    setSending(false);
    if (refused === null) onClose();
    else setRefusal(refused);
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
        reset();
        onClosed?.();
      }}
      closeLabel={m.common.actions.close}
      title={`${hasItems ? t.reopen : t.open} · ${studentName}`}
      footer={
        <Button
          label={editing ? t.submitEdit : appending ? t.submitAppend : t.submit}
          variant="dark"
          leftIcon="sparkles"
          fullWidth
          loading={sending}
          disabled={request === null || waitSeconds > 0}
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
            onChange={(value) => change(() => setPicked(value))}
            disabled={sending}
            testID="lesson-ai-pick-mode"
          />
        ) : null}
        <TextArea
          label={editing ? t.editLabel : t.noteLabel}
          placeholder={editing ? texts.editPlaceholder : t.notePlaceholder}
          value={note}
          onChangeText={(value) => change(() => setTyped(value))}
          maxLength={META_LIMITS.maxTeacherNoteLength}
          disabled={sending}
          testID="lesson-ai-pick-note"
        />
        {appending ? (
          <View style={styles.field}>
            <Text variant="label">{t.addCountLabel}</Text>
            <CountStepper
              value={addCount}
              min={1}
              max={AI_APPEND_MAX}
              onChange={(value) => change(() => setAddCount(value))}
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
}));
