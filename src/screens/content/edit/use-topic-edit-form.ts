import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';

import { errorText, failedActionText, hasErrorCode, isApiError, isNetworkError, qk, useApi } from '@/api';
import type { NumbersChangePreview, TopicDetail, UpdateTopicRequest } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useOnLeave } from '@/screens/teacher/students';
import { useKeptForm } from '@/services/kept-forms';
import { keepNumberDrafts } from '@/services/number-drafts';

import { useUploadSlot, type UploadSlot } from '../browse/use-upload-slot';

import {
  NO_TOPIC_DRAFTS,
  canConfirmRemoval,
  draftedValue,
  firstAddedNumber,
  hasTopicDrafts,
  isNumbersChangePreview,
  isSameNumbersText,
  isTopicDrafts,
  missingRequiredField,
  numbersFieldText,
  previewFailureAction,
  removalConfirmation,
  typedOver,
  type TopicFormValues,
} from './topic-edit';

/** `added` — the first of the numbers this save has added: its statement and answer come next. */
export type EditNotice = { tone: 'success' | 'error'; text: string; added?: string };

type Confirmation = Pick<UpdateTopicRequest, 'confirmNumbersRemoval' | 'allowAssignedRemoval'>;

const NOTHING_HERE = { title: false, description: false, numbers: false };
const NO_VALUES: TopicFormValues = { title: '', description: '', numbers: '' };

export type TopicEditForm = {
  values: TopicFormValues;
  setTitle: (value: string) => void;
  setDescription: (value: string) => void;
  setNumbers: (value: string) => void;
  /** Replacement files: uploaded at once, attached to the topic by the next save. */
  theory: UploadSlot;
  homework: UploadSlot;
  /** `api:teacher-uploads` cool-down, shared by both slots. */
  uploadWait: RetryWait;
  /** Something differs from the saved topic (a field or a picked replacement file). */
  dirty: boolean;
  /** `checking` — the preview request; `saving` — the update itself. */
  phase: 'idle' | 'checking' | 'saving';
  /** A required field that was blank at the last save attempt. */
  missing: 'title' | 'numbers' | null;
  /** The preview could not be read and the save went ahead without it. */
  previewError: string | null;
  /** Open confirmation of a destructive change of the number set; `null` — no dialog. */
  plan: NumbersChangePreview | null;
  /** The server's refusal of the last confirmation (it carries a fresh plan). */
  planError: string | null;
  allowAssigned: boolean;
  setAllowAssigned: (value: boolean) => void;
  save: () => void;
  confirm: () => void;
  cancelConfirm: () => void;
  /** Back to the saved topic: drops the typed text and the picked files. */
  reset: () => void;
};

/**
 * The form of the edit screen (site: one multipart form + `TopicEditSubmitButton`,
 * docs/spec/07-developer-content.md §1.3, §1.3.1, §3.2):
 * `idle → checking (numbers preview) → [confirm dialog] → saving → saved | error`.
 * Replacement files are pre-uploaded through `POST /uploads` and travel as ids (00 §2.12).
 *
 * What is typed waits for the developer: «‹ Назад» or an item of the dock used to drop the title, the description and the list of numbers
 * without a word. The files are not kept: an uploaded one that belongs to nothing expires on the server.
 */
export function useTopicEditForm({
  topicId,
  detail,
  onNotice,
}: {
  topicId: string;
  detail: TopicDetail | undefined;
  onNotice: (notice: EditNotice | null) => void;
}): TopicEditForm {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.topics.edit;
  const s = dict.topics.submit;

  const saved = useMemo<TopicFormValues>(
    () =>
      detail
        ? { title: detail.topic.title, description: detail.topic.description, numbers: numbersFieldText(detail.topic.homeworkNumbers) }
        : NO_VALUES,
    [detail],
  );
  // The typed statements and answers belong to the numbers of the topic: one that left it — by this form or by another
  // developer — takes its text with it. The save of the topic neither saves nor forgets the others (98 R31).
  useEffect(() => {
    if (detail) keepNumberDrafts(topicId, detail.topic.homeworkNumbers.map((entry) => entry.id));
  }, [topicId, detail]);

  const kept = useKeptForm({ member: 'content', name: 'topicEdit', id: topicId }, { empty: NO_TOPIC_DRAFTS, isForm: isTopicDrafts, isEmpty: (form) => !hasTopicDrafts(form) });
  const drafts = kept.value;
  // Typed in this visit: such a field stands also when the saved value changes under it, as it always did.
  const [here, setHere] = useState(NOTHING_HERE);
  useOnLeave(() => setHere(NOTHING_HERE));
  const type = (field: keyof TopicFormValues, value: string) => {
    setHere((current) => ({ ...current, [field]: true }));
    kept.change({ [field]: typedOver(value, saved[field]) });
  };
  const dropDrafts = () => {
    setHere(NOTHING_HERE);
    kept.forget();
  };
  const [phase, setPhase] = useState<TopicEditForm['phase']>('idle');
  const [missing, setMissing] = useState<TopicEditForm['missing']>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [plan, setPlan] = useState<NumbersChangePreview | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [allowAssigned, setAllowAssigned] = useState(false);
  const uploadWait = useRetryWait();
  const theory = useUploadSlot(uploadWait.note);
  const homework = useUploadSlot(uploadWait.note);

  const values: TopicFormValues = {
    title: draftedValue(drafts, 'title', saved.title, here.title),
    description: draftedValue(drafts, 'description', saved.description, here.description),
    numbers: draftedValue(drafts, 'numbers', saved.numbers, here.numbers),
  };
  const dirty =
    values.title !== saved.title ||
    values.description !== saved.description ||
    !isSameNumbersText(values.numbers, saved.numbers) ||
    theory.file !== null ||
    homework.file !== null;

  const preview = useMutation({ mutationFn: (numbers: string) => api.content.previewNumbersChange(topicId, numbers) });
  const update = useMutation({ mutationFn: (input: UpdateTopicRequest) => api.content.updateTopic(topicId, input) });

  const refreshContent = () => void queryClient.invalidateQueries({ queryKey: qk('content') });

  // The last save had no answer. Read again, the topic is what was typed: it was saved, and «Не удалось» is not true.
  const [unanswered, setUnanswered] = useState<TopicFormValues | null>(null);
  const arrived =
    unanswered !== null && !dirty && saved.title === unanswered.title && saved.description === unanswered.description && saved.numbers === unanswered.numbers;
  const [arrivals, setArrivals] = useState(0);
  if (arrived) {
    setUnanswered(null);
    setArrivals(arrivals + 1);
  }
  const sayArrived = useEffectEvent(() => onNotice({ tone: 'success', text: t.notices.saved }));
  useEffect(() => {
    if (arrivals > 0) sayArrived();
  }, [arrivals]);

  const runUpdate = async (confirmation?: Confirmation) => {
    setPhase('saving');
    setUnanswered(null);
    const before = detail?.topic.homeworkNumbers ?? [];
    try {
      const result = await update.mutateAsync({
        title: values.title,
        description: values.description,
        numbers: values.numbers,
        // Omitted ids keep the current files.
        theoryFileId: theory.file?.id,
        homeworkFileId: homework.file?.id,
        ...confirmation,
      });
      // The stored topic is shown at once (normalised title, renumbered order); the lists refetch.
      queryClient.setQueryData(qk('content', 'getTopic', topicId), result);
      refreshContent();
      dropDrafts();
      // The files now belong to the topic: the slots must forget them, not replace them next time.
      theory.reset();
      homework.reset();
      setMissing(null);
      setPlan(null);
      setPlanError(null);
      // "Could not check, saving as is" is over once the save went through.
      setPreviewError(null);
      onNotice({ tone: 'success', text: t.notices.saved, added: firstAddedNumber(before, result.topic.homeworkNumbers) ?? undefined });
    } catch (failure) {
      if (hasErrorCode(failure, 'numbersConfirm', 'numbersAssigned') && isNumbersChangePreview(failure.details)) {
        // The set of dangerous numbers changed since the preview: the dialog shows what is true now.
        setPlan(failure.details);
        setAllowAssigned(false);
        setPlanError(failure.message);
        return;
      }
      setPlan(null);
      setPlanError(null);
      // «…Сохраняем как есть» over «Не удалось сохранить»: the outcome takes its place.
      setPreviewError(null);
      // The pre-uploaded file is gone on the server: the slot must not offer it again.
      if (hasErrorCode(failure, 'filesUnavailable')) {
        theory.reset();
        homework.reset();
      }
      // Without an answer too: the topic may be saved all the same, and the page shows it before he presses again.
      if (hasErrorCode(failure, 'topicNotFound') || isNetworkError(failure)) refreshContent();
      setUnanswered(isNetworkError(failure) ? values : null);
      onNotice({ tone: 'error', text: failedActionText(failure, m.content.edit.saveFailed) });
    } finally {
      setPhase('idle');
    }
  };

  const save = () => {
    if (phase !== 'idle' || plan !== null || theory.uploading || homework.uploading) return;
    const blank = missingRequiredField(values);
    setMissing(blank);
    if (blank) {
      onNotice({ tone: 'error', text: t.notices.invalid });
      return;
    }
    void (async () => {
      setPhase('checking');
      setPreviewError(null);
      onNotice(null);
      let next: NumbersChangePreview;
      try {
        next = await preview.mutateAsync(values.numbers);
      } catch (failure) {
        // A request that never got an answer is the site's "could not check"; an answered one has its own text.
        const message = isNetworkError(failure) ? s.previewFailed : errorText(failure, s.previewFailed);
        // SPEC-GAP: the site submits after ANY failed preview and lets the server refuse. A refusal the
        // save would only repeat stops here, with the preview's more specific sentence (it names the twins).
        if (previewFailureAction(isApiError(failure) ? failure.code : undefined) === 'stop') {
          if (hasErrorCode(failure, 'topicNotFound')) refreshContent();
          setPhase('idle');
          onNotice({ tone: 'error', text: message });
          return;
        }
        setPreviewError(message);
        await runUpdate();
        return;
      }
      if (!next.requiresConfirmation) {
        await runUpdate();
        return;
      }
      setAllowAssigned(false);
      setPlanError(null);
      setPlan(next);
      setPhase('idle');
    })();
  };

  return {
    values,
    setTitle: (value) => {
      setMissing((current) => (current === 'title' ? null : current));
      type('title', value);
    },
    setDescription: (value) => type('description', value),
    setNumbers: (value) => {
      setMissing((current) => (current === 'numbers' ? null : current));
      type('numbers', value);
    },
    theory,
    homework,
    uploadWait,
    dirty,
    phase,
    missing,
    previewError,
    plan,
    planError,
    allowAssigned,
    setAllowAssigned,
    save,
    confirm: () => {
      if (plan === null || phase !== 'idle' || !canConfirmRemoval(plan, allowAssigned)) return;
      setPlanError(null);
      void runUpdate(removalConfirmation(plan, allowAssigned));
    },
    cancelConfirm: () => {
      if (phase === 'saving') return;
      setPlan(null);
      setPlanError(null);
    },
    reset: () => {
      if (phase !== 'idle') return;
      dropDrafts();
      theory.reset();
      homework.reset();
      setMissing(null);
      setPreviewError(null);
      // A refused save is over with what was to be saved.
      onNotice(null);
    },
  };
}
