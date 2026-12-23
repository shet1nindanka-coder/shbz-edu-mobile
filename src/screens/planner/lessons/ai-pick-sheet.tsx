import { useState } from 'react';
import { View } from 'react-native';

import type { ParticipantPlanRequest } from '@/api/types';
import { META_LIMITS } from '@/api/types/limits';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Segmented, Text, TextArea } from '@/ui';

import { AI_APPEND_DEFAULT, AI_APPEND_MAX, aiPickModes, aiPickRequest, type AiPickMode } from './board-logic';
import { CountStepper } from './count-stepper';

export type AiPickSheetProps = {
  visible: boolean;
  /** The student's set has numbers: the pick appends or edits (or, on an open lesson, replaces). */
  hasItems: boolean;
  /** An open lesson: «Заменить набор» is offered too. */
  isOpen: boolean;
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
 * also replace the set. Why each mode is safe is a hint; that a replace loses unmarked numbers is a warning
 * and stays visible.
 */
export function AiPickSheet({ visible, hasItems, isOpen, studentName, onClose, onClosed, onSubmit }: AiPickSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard.aiPick;
  const [mode, setMode] = useState<AiPickMode>('append');
  const [note, setNote] = useState('');
  const [addCount, setAddCount] = useState(AI_APPEND_DEFAULT);

  const modes = aiPickModes(hasItems, isOpen);
  const current: AiPickMode | null = modes.length === 0 ? null : modes.includes(mode) ? mode : 'append';
  const editing = current === 'edit';
  const appending = current === 'append';
  const request = aiPickRequest({ mode: current ?? 'append', note, addCount }, hasItems, isOpen);

  const reset = () => {
    setMode('append');
    setNote('');
    setAddCount(AI_APPEND_DEFAULT);
  };
  const submit = () => {
    if (!request) return;
    onSubmit(request);
    onClose();
  };

  const modeLabels: Record<AiPickMode, string> = { append: t.modeAppend, edit: t.modeEdit, replace: t.modeReplace };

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
            onChange={setMode}
            testID="lesson-ai-pick-mode"
          />
        ) : null}
        <TextArea
          label={editing ? t.editLabel : t.noteLabel}
          placeholder={editing ? t.editPlaceholder : t.notePlaceholder}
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
              {editing ? t.editNote : t.appendNote}
            </Text>
          </Hint>
        ) : current === 'replace' ? (
          // A warning, not a hint: the set is replaced — it stays visible with hints off.
          <Text variant="small" color="textMuted" testID="lesson-ai-pick-replace-warning">
            {t.replaceWarning}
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
