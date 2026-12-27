import { useRef } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { RetryWaitLine } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Notice, Text, TextArea, TextField } from '@/ui';

import { NumbersField } from '../shared/numbers-field';

import { createHintText } from './create-hint';
import { UploadSlotField } from './upload-slot-field';
import type { ManualCreateState } from './use-manual-create';

/**
 * Manual create form: title, optional description, two pre-uploaded files and the numbers field. Every
 * field has one name (docs/design/glass-over-paper.md §1a): no placeholders, no
 * «необязательно». One line over «Создать тему» says what it waits for, with the hints off too (98 O10; the site, 26.12.2026): from an empty
 * form on, a grey button that says nothing was a riddle. That everything is there is a hint.
 */
export function ManualCreateForm({ state }: { state: ManualCreateState }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.topics.createForm;
  const hint = createHintText(state.hint, t);
  const line = (
    <Text variant="small" color="textMuted" testID="create-hint">
      {hint}
    </Text>
  );
  // «Далее» on the title moves to the description instead of closing the keyboard.
  const descriptionRef = useRef<TextInputInstance>(null);

  return (
    <View style={styles.root} testID="manual-create-form">
      <TextField
        label={t.titleLabel}
        value={state.title}
        onChangeText={state.setTitle}
        disabled={state.submitting}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => descriptionRef.current?.focus()}
        testID="create-title"
      />
      <TextArea
        ref={descriptionRef}
        label={t.descriptionLabel}
        value={state.description}
        onChangeText={state.setDescription}
        numberOfLines={3}
        disabled={state.submitting}
        testID="create-description"
      />
      <UploadSlotField label={t.theoryFile} slot={state.theory} disabled={state.submitting || state.uploadWait.waiting} testID="create-theory" />
      <UploadSlotField
        label={t.homeworkFile}
        slot={state.homework}
        disabled={state.submitting || state.uploadWait.waiting}
        testID="create-homework"
      />
      <RetryWaitLine seconds={state.uploadWait.seconds} testID="create-upload-wait" />
      <NumbersField
        value={state.numbers}
        onChangeText={state.setNumbers}
        rows={4}
        disabled={state.submitting}
        testID="create-numbers"
      />

      {state.error ? <Notice tone="error" text={state.error} testID="create-error" /> : null}
      <RetryWaitLine seconds={state.createWait.seconds} testID="create-wait" />

      <View style={styles.submit}>
        {state.submitting ? null : state.hint === 'ready' ? <Hint>{line}</Hint> : line}
        <Button
          label={state.submitting ? t.submitting : t.submit}
          loading={state.submitting}
          disabled={!state.canSubmit}
          accessibilityHint={state.canSubmit ? undefined : hint}
          onPress={state.submit}
          testID="create-submit"
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.lg },
  // The reason belongs to its button.
  submit: { gap: t.space.sm },
}));
