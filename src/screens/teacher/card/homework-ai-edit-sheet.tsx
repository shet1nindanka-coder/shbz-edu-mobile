import { useState } from 'react';
import { View } from 'react-native';

import { MAX_TEACHER_NOTE_LENGTH } from '@/domain/lesson-plan';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Notice, Text, TextArea } from '@/ui';

import type { HomeworkAiEditState } from './use-homework-ai-edit';

export type HomeworkAiEditSheetProps = {
  visible: boolean;
  /** The homework's label: the sheet says which one it changes. */
  title: string;
  state: HomeworkAiEditState;
  onClose: () => void;
};

/**
 * The form of «Изменить с ИИ» (the site's `HomeworkAiEdit` form): what to change, in words. Topics are not
 * chosen — the AI takes the homework's own topics and those named in the request. The change is applied at
 * once and the student is notified; numbers the student has already worked on stay (the hint says so).
 */
export function HomeworkAiEditSheet({ visible, title, state, onClose }: HomeworkAiEditSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review.aiEdit;
  const [instruction, setInstruction] = useState('');

  const close = () => {
    if (state.submitting) return;
    state.dismissError();
    onClose();
  };

  const send = async () => {
    if (await state.submit(instruction)) {
      setInstruction('');
      onClose();
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      closeLabel={m.common.actions.close}
      title={t.open}
      dismissible={!state.submitting}
      testID="homework-ai-edit-sheet"
      footer={
        <Button
          label={state.submitting ? t.submitting : t.submit}
          leftIcon="sparkles"
          variant="dark"
          size="lg"
          fullWidth
          loading={state.submitting}
          disabled={state.submitting}
          onPress={() => void send()}
          testID="homework-ai-edit-submit"
        />
      }
    >
      <View style={styles.form}>
        <Text variant="small" color="textMuted" numberOfLines={2}>
          {title}
        </Text>
        <TextArea
          label={t.instructionLabel}
          value={instruction}
          placeholder={t.instructionPlaceholder}
          maxLength={MAX_TEACHER_NOTE_LENGTH}
          onChangeText={(value) => {
            setInstruction(value);
            if (state.error) state.dismissError();
          }}
          disabled={state.submitting}
          testID="homework-ai-edit-instruction"
        />
        {state.error ? <Notice tone="error" text={state.error} testID="homework-ai-edit-error" /> : null}
        <Hint>
          <Text variant="small" color="textMuted">
            {t.note}
          </Text>
        </Hint>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space.field, paddingBottom: t.space.md },
}));
