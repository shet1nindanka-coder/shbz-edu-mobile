import { useState } from 'react';

import type { PhotoRetentionQuestion } from '@/api/types';
import { useI18n } from '@/i18n';
import { Dialog } from '@/ui';

import { retentionQuestionTexts } from './logic';

export type PhotoRetentionDialogProps = {
  /** The server's question; null keeps the dialog closed. */
  question: PhotoRetentionQuestion | null;
  /** The confirmed call is running. */
  pending: boolean;
  /** Send the same call again with the term the question named. */
  onConfirm: () => void;
  onCancel: () => void;
  testID: string;
};

/**
 * The question before solution photos are deleted (95-sync-developer C5, C6): one dialog for the settings (a
 * shorter term) and for «Автоудаление фото сейчас». A photo is the only copy of a student's work, so how many of
 * them go and by which term is said before anything has happened. Counted by the server.
 */
export function PhotoRetentionDialog({ question, pending, onConfirm, onCancel, testID }: PhotoRetentionDialogProps) {
  const { dict, m, locale } = useI18n();
  // The sheet slides away after the question is answered: keep its words on it meanwhile.
  const [last, setLast] = useState(question);
  if (question && question !== last) setLast(question);
  if (!last) return null;
  const texts = retentionQuestionTexts(last, dict.planner.devPanel.retentionConfirm, locale);
  return (
    <Dialog
      visible={question !== null}
      title={texts.title}
      description={texts.description}
      confirmLabel={texts.confirm}
      pendingLabel={texts.pending}
      cancelLabel={m.common.actions.cancel}
      pending={pending}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testID={testID}
    />
  );
}
