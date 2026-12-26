import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { failedActionText, isNetworkError, useApi } from '@/api';
import type { StudentDeletionFacts } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Dialog, Notice, Text } from '@/ui';

import { keepTail } from '../facts-line';
import { deletionLines } from './deletion-lines';
import { isStudentGone } from './error-text';
import { invalidateStudents } from './invalidate-students';
import { useLatched } from './use-latched';

/** `login` tells namesakes apart in the question. */
export type DeleteStudentTarget = { id: string; name: string; login: string };

export type DeleteStudentDialogProps = {
  /** The student to delete; `null` keeps the dialog closed. */
  student: DeleteStudentTarget | null;
  /** What goes and what stays (`StudentCardResponse.deletion`); null — not known yet. */
  facts: StudentDeletionFacts | null;
  onClose: () => void;
  /** The account and everything attached to it are gone. */
  onDeleted: (student: DeleteStudentTarget) => void;
  /** `404`: somebody else already removed (or re-assigned) the student; `message` is localised. */
  onMissing: (message: string) => void;
};

/**
 * "Delete this student?" (docs/spec/04-teacher-students.md D3, §3.2; 95-sync-teacher-students §2.11). Nothing of it can
 * be restored, so the question names the login (namesakes) and, under it, what exactly will be erased and what will
 * stay: only the lines that are not zero.
 */
export function DeleteStudentDialog({ student, facts, onClose, onDeleted, onMissing }: DeleteStudentDialogProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const t = dict.students.list;
  const texts = dict.students.studentsManager;
  const confirm = dict.topics.widgets.confirm;
  const shown = useLatched(student);
  const lines = facts ? deletionLines(facts, texts) : [];
  const [error, setError] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: (target: DeleteStudentTarget) => api.teacherStudents.deleteStudent(target.id),
    onSuccess: (_result, target) => {
      setError(null);
      invalidateStudents(queryClient);
      onDeleted(target);
    },
    onError: (failure) => {
      const text = failedActionText(failure, t.notices.studentDelete);
      if (isStudentGone(failure)) {
        setError(null);
        invalidateStudents(queryClient);
        onMissing(text);
        return;
      }
      // deleteFailed, serviceUnavailable, no connection: the dialog stays for a manual retry.
      setError(text);
      if (isNetworkError(failure)) invalidateStudents(queryClient);
    },
  });

  const cancel = () => {
    if (remove.isPending) return;
    setError(null);
    onClose();
  };

  return (
    <Dialog
      visible={student !== null}
      title={texts.deleteTitle}
      confirmLabel={confirm.confirm}
      pendingLabel={confirm.pending}
      cancelLabel={confirm.cancel}
      pending={remove.isPending}
      onConfirm={() => {
        if (!student) return;
        setError(null);
        remove.mutate(student);
      }}
      onCancel={cancel}
      testID="delete-student-dialog"
    >
      <Text variant="body" color="label">
        {texts.deleteBefore}
        <Text variant="bodyStrong" color="textStrong">
          {shown?.name ?? ''}
        </Text>
        {texts.deleteLogin}
        <Text variant="bodyStrong" color="textStrong">
          {shown?.login ?? ''}
        </Text>
        {texts.deleteAfter}
      </Text>
      {lines.length > 0 ? (
        <View accessibilityRole="list" style={styles.facts} testID="delete-student-facts">
          {lines.map((line) => (
            <Text key={line} variant="small" color="textMuted">
              {keepTail(line)}
            </Text>
          ))}
        </View>
      ) : null}
      {error ? <Notice tone="error" text={error} testID="delete-student-error" /> : null}
    </Dialog>
  );
}

const useStyles = makeStyles((t) => ({
  facts: { gap: t.space.xxs },
}));
