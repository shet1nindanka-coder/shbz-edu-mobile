import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { failedActionText, hasErrorCode, isNetworkError, useApi } from '@/api';
import type { TeacherHomeworkAssignment } from '@/api/types';
import { RetryWaitLine, type RetryWait } from '@/components/retry-wait';
import { formatDayMonthTime } from '@/domain/dates';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { keepWhen } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { Dialog, Notice, Text } from '@/ui';

import { useLatched } from '../students/use-latched';
import { dropHomework, invalidateStudentData } from './invalidate';
import { orderRange, renumberWords, renumberedByCancel } from './review-logic';

export type CancelHomeworkDialogProps = {
  studentId: string;
  /** The homework to cancel; `null` keeps the dialog closed. */
  assignment: TeacherHomeworkAssignment | null;
  /** The homeworks of the page: some of them may change their «ДЗ N» with it. */
  others: readonly TeacherHomeworkAssignment[];
  onClose: () => void;
  onCancelled: (assignment: TeacherHomeworkAssignment) => void;
  /** `404 homeworkNotFound`: it was already cancelled elsewhere; `message` is localised. */
  onMissing: (message: string) => void;
  /**
   * The cool-down of the `api:teacher-homeworks` bucket (`429` names `retryAfterSeconds`). Owned by the
   * screen, so closing and reopening the dialog keeps the lock and its line.
   */
  wait: RetryWait;
};

/**
 * "Cancel this homework?" (docs/spec/04-teacher-students.md S4, §3.5). The question names the homework and its deadline — two
 * cards of one topic look alike — and its buttons are «Не отменять» and «Отменить ДЗ»: «Отмена» beside «Да, отменить» were two
 * cancels. The text names what goes with it: the deadline and — when the student has sent anything — the solution photos and
 * the AI check results, which cannot be downloaded afterwards. Statuses already set are kept. Last, which of the others will be called by another
 * number, or by none (`renumberedByCancel`, `renumberWords`): a consequence, never a hint.
 */
export function CancelHomeworkDialog({ studentId, assignment, others, onClose, onCancelled, onMissing, wait }: CancelHomeworkDialogProps) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.review;
  const mt = m.teacher.cancelHomework;
  const shown = useLatched(assignment);
  const [error, setError] = useState<string | null>(null);

  const cancel = useMutation({
    mutationFn: (target: TeacherHomeworkAssignment) => api.teacherStudents.cancelHomework(target.id),
    onSuccess: (_result, target) => {
      setError(null);
      // Out of the page before the question leaves it: under it stood the homework that was just cancelled, with live buttons.
      dropHomework(queryClient, studentId, target.id);
      void invalidateStudentData(queryClient);
      onCancelled(target);
    },
    onError: (failure) => {
      wait.note(failure);
      const text = failedActionText(failure, t.errors.cancel);
      if (hasErrorCode(failure, 'homeworkNotFound')) {
        setError(null);
        void invalidateStudentData(queryClient);
        onMissing(text);
        return;
      }
      // migrationMissing, rateLimited, serviceUnavailable, no connection: the dialog stays for a manual retry.
      setError(text);
      // Perhaps only the answer was lost: the page shows the truth before he presses again.
      if (isNetworkError(failure)) void invalidateStudentData(queryClient);
    },
  });

  const close = () => {
    if (cancel.isPending) return;
    setError(null);
    onClose();
  };

  // Cancelling wipes every photo of the homework: the attached ones and the checked batches.
  const photos = shown?.photoGallery.total ?? 0;
  const checks = shown?.checks.length ?? 0;
  const orders = shown ? renumberedByCancel(others, shown) : [];
  const words = renumberWords(orders);
  const deadline = shown?.deadlineAt ? formatDayMonthTime(shown.deadlineAt, locale, zone) : null;

  return (
    <Dialog
      visible={assignment !== null}
      title={shown ? format(mt.title, { title: homeworkAssignmentLabel(shown, locale) }) : t.cancelTitle}
      confirmLabel={t.cancelLabel}
      pendingLabel={t.cancelPending}
      cancelLabel={t.cancelKeep}
      pending={cancel.isPending}
      // A refusal that named a wait: «Отменить ДЗ» stays locked until it is over (90-addendum-1 A.3 rule 3).
      confirmDisabled={wait.waiting}
      onConfirm={() => {
        if (!assignment || wait.waiting) return;
        setError(null);
        cancel.mutate(assignment);
      }}
      onCancel={close}
      testID="cancel-homework-dialog"
    >
      {deadline ? (
        <Text variant="bodyStrong" testID="cancel-homework-deadline">
          {keepWhen(format(t.deadlineUntil, { date: deadline }))}
        </Text>
      ) : null}
      <Text variant="body" color="label">
        {mt.gone}
      </Text>
      {photos > 0 || checks > 0 ? (
        <Text variant="body" color="label" testID="cancel-homework-files">
          {t.cancelFilesBefore}
          <Text variant="bodyStrong" color="textStrong">
            {t.cancelFilesStrong}
          </Text>
          {':'}
          {photos > 0 ? format(t.cancelFilesPhotos, { n: photos }) : ''}
          {photos > 0 && checks > 0 ? ',' : ''}
          {checks > 0 ? format(t.cancelFilesChecks, { n: checks }) : ''}
          {t.cancelFilesAfter}
        </Text>
      ) : null}
      <Text variant="body" color="label">
        {mt.kept}
      </Text>
      {words ? (
        <Text variant="body" color="label" testID="cancel-homework-renumber">
          {format(mt[words], { from: orderRange(orders), to: orderRange(orders.map((order) => order - 1)) })}
        </Text>
      ) : null}
      {error ? <Notice tone="error" text={error} testID="cancel-homework-error" /> : null}
      <RetryWaitLine wait={wait} testID="cancel-homework-wait" />
    </Dialog>
  );
}
