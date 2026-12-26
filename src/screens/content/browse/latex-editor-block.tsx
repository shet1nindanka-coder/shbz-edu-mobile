import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { failedActionText, isNetworkError, isNotFoundError, qk, useApi } from '@/api';
import type { TopicNumber } from '@/api/types';
import { MathPreview } from '@/components/math';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Dialog, IconButton, Notice, TextArea } from '@/ui';

import { BrokenFormulasNotice } from '../shared/broken-formulas-notice';
import { canSaveLatexDraft, hasLatex } from '../shared/number-fill-status';
import { openingNumberText, rememberNumberText, type NumberPart } from '../shared/number-text';

/** What an unnamed empty field takes — a format name, the same in every language. */
const FORMAT_PLACEHOLDER = 'LaTeX';

export type LatexEditorBlockProps = {
  /** Which value of the number this block edits. */
  kind: NumberPart;
  /** The topic the typed text waits under when it is left unsaved. */
  topicId: string;
  /** The number as the server holds it now: its recorded spelling and both saved values. */
  entry: Pick<TopicNumber, 'id' | 'number' | 'conditionLatex' | 'answerLatex'>;
  /** The server accepted a save (the stored string) or a delete (`null`). */
  onChanged: (value: string | null) => void;
  /** «Удалить …» was chosen in the «⋯» of the screen: this block asks and deletes. */
  confirmDelete: boolean;
  /** The question is answered — cancelled, deleted or failed. */
  onDeleteSettled: () => void;
  /**
   * The block shares the screen with the other value's editor (tablet panels): its save is an ordinary
   * button then — a screen has one gradient action.
   */
  secondary?: boolean;
  /**
   * Name the field («Условие» / «Ответ»). A phone shows one editor under the switch that already names
   * it; a tablet shows the two side by side and each needs its name.
   */
  named?: boolean;
};

/**
 * LaTeX editor of one value of a number (site: one panel of `TeacherSingleNumberCard`,
 * docs/spec/07-developer-content.md §1.4b, §4.9; text: docs/design/glass-over-paper.md §1a): a saved
 * value and a draft. «Сохранить» is offered when the draft is non-blank and differs from the saved
 * value; the «вернуть» mark only while the draft differs. Deleting the saved value is asked for from the «⋯»
 * of the screen; the dialog, the request and what came of it are here, next to the value. Under the preview of a
 * SAVED value — the formulas in it that cannot be read (`BrokenFormulasNotice`).
 * Unlike the site's card the preview follows the DRAFT — the spec's phone mapping asks for it — and it
 * needs no caption: it is the rendered card right under the field.
 * The typed text is never saved by itself and never lost in silence (98 R31, 97-sync-developer §2.8): every change is
 * remembered at once, so it is here again after «‹ Назад», the save of the topic or a look at another number, and the row of
 * the number says «Условие не сохранено». A save, a deletion and «вернуть» leave nothing to remember.
 * Rendered inside a card (a `Panel` of the number screen): the block brings no surface of its own.
 */
export function LatexEditorBlock({ kind, topicId, entry, onChanged, confirmDelete, onDeleteSettled, secondary = false, named = false }: LatexEditorBlockProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const single = dict.topics.singleNumber;
  const manager = dict.topics.answerManager;
  const isCondition = kind === 'condition';
  const saved = isCondition ? entry.conditionLatex : entry.answerLatex;
  const texts = isCondition
    ? {
        name: m.content.number.condition,
        label: single.conditionLabel,
        save: manager.saveCondition,
        removeTitle: manager.deleteConditionTitle,
        removeDescription: manager.deleteConditionDescription,
        saveFailed: dict.topics.errors.conditionSave,
        removeFailed: dict.topics.errors.conditionDelete,
        savedNotice: m.content.number.conditionSaved,
        removedNotice: m.content.number.conditionDeleted,
      }
    : {
        name: dict.topics.viewNumbers.answer,
        label: single.answerLabel,
        save: manager.saveAnswer,
        removeTitle: manager.deleteAnswerTitle,
        removeDescription: manager.deleteAnswerDescription,
        saveFailed: dict.topics.errors.answerSave,
        removeFailed: dict.topics.errors.answerDelete,
        savedNotice: m.content.number.answerSaved,
        removedNotice: m.content.number.answerDeleted,
      };

  const [draft, setDraft] = useState(() => openingNumberText(topicId, entry, kind));
  const change = (text: string, savedNow: string | null) => {
    setDraft(text);
    rememberNumberText(topicId, entry, kind, text, savedNow);
  };
  // The saved value the draft was last compared with. When the server value changes under the editor
  // (another developer, a realtime refresh) an untouched draft follows it; an edited one — typed now or before — is kept.
  const [synced, setSynced] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  if (saved !== synced) {
    if (draft.trim() === (synced ?? '').trim()) setDraft(saved ?? '');
    // The text of a save whose answer was lost is on the server: nothing has failed.
    else if (draft.trim() === (saved ?? '').trim()) setError(null);
    setSynced(saved);
  }
  const [success, setSuccess] = useState<string | null>(null);
  // Save and delete of one value share a bucket (60 / 60 s).
  const wait = useRetryWait();
  // `404 numberNotFound`: the number (or its topic) was deleted elsewhere. Re-read it, so the screen turns
  // into the not-found state instead of offering a save that can only fail again (90-addendum-1 A.3 rule 6). Without an answer too:
  // the server may have the text all the same.
  const rereadAfter = (failure: unknown) => {
    if (isNotFoundError(failure) || isNetworkError(failure)) void queryClient.invalidateQueries({ queryKey: qk('content') });
  };

  const save = useMutation({
    mutationFn: (value: string) => (isCondition ? api.content.saveCondition(entry.id, value) : api.content.saveAnswer(entry.id, value)),
    onSuccess: (stored) => {
      // The server normalises the text: both the saved value and the draft become what it stored.
      change(stored, stored);
      setSynced(stored);
      setError(null);
      setSuccess(texts.savedNotice);
      onChanged(stored);
    },
    onError: (failure) => {
      wait.note(failure);
      setSuccess(null);
      setError(failedActionText(failure, texts.saveFailed));
      rereadAfter(failure);
    },
  });

  const remove = useMutation({
    mutationFn: () => (isCondition ? api.content.deleteCondition(entry.id) : api.content.deleteAnswer(entry.id)),
    onSuccess: () => {
      change('', null);
      setSynced(null);
      setError(null);
      setSuccess(texts.removedNotice);
      onDeleteSettled();
      onChanged(null);
    },
    onError: (failure) => {
      wait.note(failure);
      setSuccess(null);
      onDeleteSettled();
      setError(failedActionText(failure, texts.removeFailed));
      rereadAfter(failure);
    },
  });

  const busy = save.isPending || remove.isPending;
  const dirty = draft.trim() !== (saved ?? '').trim();
  const canSave = canSaveLatexDraft(draft, saved) && !busy && !wait.waiting;

  return (
    <View style={styles.root}>
      <TextArea
        // One name per field: the label on a tablet, the format on a phone (the switch above names the value).
        label={named ? texts.name : undefined}
        placeholder={named ? undefined : FORMAT_PLACEHOLDER}
        accessibilityLabel={texts.label}
        value={draft}
        onChangeText={(value) => {
          change(value, saved);
          if (success) setSuccess(null);
        }}
        numberOfLines={4}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        disabled={busy}
        inputStyle={styles.mono}
        testID={`latex-${kind}-input`}
      />

      {hasLatex(draft) ? (
        <View>
          <MathPreview value={draft} testID={`latex-${kind}-preview`} />
        </View>
      ) : null}
      <BrokenFormulasNotice value={draft === saved ? saved : null} testID={`latex-${kind}-broken`} />

      {error ? <Notice tone="error" text={error} testID={`latex-${kind}-error`} /> : null}
      <RetryWaitLine seconds={wait.seconds} testID={`latex-${kind}-wait`} />
      {success ? (
        <Notice
          tone="success"
          text={success}
          onDismiss={() => setSuccess(null)}
          dismissLabel={m.common.actions.close}
          testID={`latex-${kind}-success`}
        />
      ) : null}

      {/* One line: back to the saved text (only while the draft differs) and save. */}
      <View style={styles.actions}>
        {dirty && !busy ? (
          <IconButton
            icon="rotateCcw"
            accessibilityLabel={m.content.number.resetDraft}
            onPress={() => change(saved ?? '', saved)}
            testID={`latex-${kind}-reset`}
          />
        ) : null}
        <Button
          label={save.isPending ? manager.saving : dict.common.save}
          accessibilityLabel={save.isPending ? undefined : texts.save}
          variant={secondary ? 'outline' : 'primary'}
          loading={save.isPending}
          disabled={!canSave}
          onPress={() => {
            setError(null);
            save.mutate(draft);
          }}
          style={styles.grow}
          testID={`latex-${kind}-save`}
        />
      </View>

      <Dialog
        visible={confirmDelete}
        title={format(texts.removeTitle, { number: entry.number })}
        description={texts.removeDescription}
        confirmLabel={dict.topics.widgets.confirm.confirm}
        pendingLabel={dict.topics.widgets.confirm.pending}
        cancelLabel={dict.topics.widgets.confirm.cancel}
        pending={remove.isPending}
        // Save and delete share a bucket: after a 429 the wait line under the field counts down.
        confirmDisabled={wait.waiting || save.isPending}
        onConfirm={() => {
          setError(null);
          remove.mutate();
        }}
        onCancel={onDeleteSettled}
        testID={`latex-${kind}-confirm`}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space.md },
  mono: { ...t.typography.mono },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
}));
