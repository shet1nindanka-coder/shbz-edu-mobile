import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { errorText, isNetworkError, qk, useApi } from '@/api';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { useKeptForm } from '@/services/kept-forms';

import { EMPTY_NEW_TOPIC, isNewTopicEmpty, isNewTopicForm } from '../edit/topic-edit';

import { createHint, type CreateHint } from './create-hint';
import { useUploadSlot, type UploadSlot } from './use-upload-slot';

export type ManualCreateState = {
  /** Something is typed: in this visit or in an earlier one. */
  begun: boolean;
  title: string;
  description: string;
  numbers: string;
  setTitle: (value: string) => void;
  setDescription: (value: string) => void;
  setNumbers: (value: string) => void;
  theory: UploadSlot;
  homework: UploadSlot;
  /** What «Создать тему» waits for, and whether it is drawn or only spoken. */
  hint: CreateHint;
  canSubmit: boolean;
  submitting: boolean;
  error: string | null;
  /** `api:topics-create` and `api:teacher-uploads` cool-downs. */
  createWait: RetryWait;
  uploadWait: RetryWait;
  submit: () => void;
};

/**
 * Manual create form (site: `TopicCreateForm`, docs/spec/07-developer-content.md §1.4). The state lives
 * in a hook so the typed text and the uploaded files survive switching to the AI panel and closing the
 * sheet; the text also outlives the page (`useKeptForm`). Submit is offered only when both files are uploaded, nothing is uploading and the title and the
 * numbers are non-blank.
 */
export function useManualCreate(onCreated: (topicId: string) => void): ManualCreateState {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const t = dict.topics.createForm;
  const form = useKeptForm({ member: 'content', name: 'topicNew' }, { empty: EMPTY_NEW_TOPIC, isForm: isNewTopicForm, isEmpty: isNewTopicEmpty });
  const { title, description, numbers } = form.value;
  const [error, setError] = useState<string | null>(null);
  const createWait = useRetryWait();
  const uploadWait = useRetryWait();
  const theory = useUploadSlot(uploadWait.note);
  const homework = useUploadSlot(uploadWait.note);

  const create = useMutation({
    mutationFn: (input: { theoryFileId: string; homeworkFileId: string }) =>
      api.content.createTopic({ title, description, numbers, theoryFileId: input.theoryFileId, homeworkFileId: input.homeworkFileId }),
    onSuccess: ({ topicId }) => {
      void queryClient.invalidateQueries({ queryKey: qk('content') });
      form.forget();
      setError(null);
      theory.reset();
      homework.reset();
      onCreated(topicId);
    },
    onError: (failure) => {
      createWait.note(failure);
      // The site's own line of a lost connection says what was not done; `createFailed` speaks of the database.
      setError(isNetworkError(failure) ? t.networkCreate : errorText(failure, t.createFailed));
      // Perhaps only the answer was lost: then the list has the topic.
      if (isNetworkError(failure)) void queryClient.invalidateQueries({ queryKey: qk('content') });
    },
  });

  const uploading = theory.uploading || homework.uploading;
  const ready = theory.file !== null && homework.file !== null;
  const canSubmit =
    ready && !uploading && !create.isPending && !createWait.waiting && title.trim().length > 0 && numbers.trim().length > 0;

  return {
    begun: form.kept,
    title,
    description,
    numbers,
    setTitle: (next) => form.change({ title: next }),
    setDescription: (next) => form.change({ description: next }),
    setNumbers: (next) => form.change({ numbers: next }),
    theory,
    homework,
    hint: createHint({ theory, homework, title, numbers }),
    canSubmit,
    submitting: create.isPending,
    error,
    createWait,
    uploadWait,
    submit: () => {
      if (!canSubmit || theory.file === null || homework.file === null) return;
      setError(null);
      create.mutate({ theoryFileId: theory.file.id, homeworkFileId: homework.file.id });
    },
  };
}
