import { useState } from 'react';
import { View } from 'react-native';

import type { ParticipantPlanRequest } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Segmented, Text, TextArea } from '@/ui';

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
  onClose: () => void;
  onClosed?: () => void;
  onSubmit: (params: ParticipantPlanRequest) => void;
};

/**
 * «Подобрать ИИ» / «Изменить с ИИ» of one student (the site's `LessonBoardAiPickForm`): the topic and wishes are
 * written in words — there is no topic picker (owner 01.12.2026). An empty set is picked from the comment;
 * a set with numbers gets new ones at the end of the main part («Добавить к набору», how many — 1…10) or is
 * edited on request («Изменить по просьбе»: the AI removes and adds only what is asked); an open lesson can
 * also replace the set. A homework draft is edited by request or picked anew (owner 23.12.2026). Why an edit is safe is a hint;
 * that a new pick loses the set is a warning and stays visible.
 */
export function AiPickSheet({ visible, hasItems, target, studentName, onClose, onClosed, onSubmit }: AiPickSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard.aiPick;
  // The words that differ for a draft: «Подобрать заново», «Весь набор заменится новым.»
  const texts = target === 'draft' ? { ...t, ...dict.planner.homeworkPlans.aiPick } : t;
  const [picked, setPicked] = useState<AiPickMode | null>(null);
  const [note, setNote] = useState('');
  const [addCount, setAddCount] = useState(AI_APPEND_DEFAULT);

  const modes = aiPickModes(hasItems, target);
  const current: AiPickMode | null = picked !== null && modes.includes(picked) ? picked : (modes[0] ?? null);
  const editing = current === 'edit';
  const appending = current === 'append';
  const request = aiPickRequest({ mode: current ?? 'append', note, addCount }, hasItems, target);

  const reset = () => {
    setPicked(null);
    setNote('');
    setAddCount(AI_APPEND_DEFAULT);
  };
  const submit = () => {
    if (!request) return;
    onSubmit(request);
    onClose();
  };

  const modeLabels: Record<AiPickMode, string> = { append: t.modeAppend, edit: texts.modeEdit, replace: texts.modeReplace };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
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
          disabled={request === null}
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
            options={modes.map((value) => ({ value, label: modeLabels[value] }))}
            value={current}
            onChange={setPicked}
            testID="lesson-ai-pick-mode"
          />
        ) : null}
        <TextArea
          label={editing ? t.editLabel : t.noteLabel}
          placeholder={editing ? texts.editPlaceholder : t.notePlaceholder}
          value={note}
          onChangeText={setNote}
          maxLength={META_LIMITS.maxTeacherNoteLength}
          testID="lesson-ai-pick-note"
        />
        {appending ? (
          <View style={styles.field}>
            <Text variant="label">{t.addCountLabel}</Text>
            <CountStepper
              value={addCount}
              min={1}
              max={AI_APPEND_MAX}
              onChange={setAddCount}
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
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.field },
  field: { gap: t.space.xxs },
}));
