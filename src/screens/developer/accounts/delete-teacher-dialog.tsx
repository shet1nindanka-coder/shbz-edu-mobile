import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText, hasErrorCode, useApi } from '@/api';
import type { AccountTeacherRow } from '@/api/types';
import { format, plural, useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Notice, Text } from '@/ui';

export type DeleteTeacherDialogProps = {
  /** The teacher to delete; `null` keeps the dialog closed. */
  teacher: AccountTeacherRow | null;
  onClose: () => void;
  /** The account is gone; `releasedLessons` of his lessons and drafts stay without a leader. */
  onDeleted: (teacher: AccountTeacherRow, releasedLessons: number) => void;
  /** `404 teacherNotFound`: somebody else already deleted the teacher; `message` is localised. */
  onMissing: (message: string) => void;
};

/**
 * "Delete teacher?" (91-sync-developer C3; the site's `TeacherDeleteDialog`). Nothing is transferred:
 * students are shared, and his lessons and homework drafts stay with `teacherId = null` — open lessons can be
 * taken by another teacher. What disappears with the account for good (his tests) is the one red panel.
 */
export function DeleteTeacherDialog({ teacher, onClose, onDeleted, onMissing }: DeleteTeacherDialogProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, locale } = useI18n();
  const t = dict.students.teachersManager;
  const notices = dict.students.accounts.notices;
  const shown = useLatched(teacher);
  const [error, setError] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: (target: AccountTeacherRow) => api.accounts.deleteTeacher(target.id),
    onSuccess: ({ releasedLessons }, target) => {
      setError(null);
      onDeleted(target, releasedLessons);
    },
    onError: (failure) => {
      const text = errorText(failure, notices.teacherDelete);
      if (hasErrorCode(failure, 'teacherNotFound')) {
        setError(null);
        onMissing(text);
        return;
      }
      // deleteFailed, serviceUnavailable, no connection: the dialog stays for a manual retry.
      setError(text);
    },
  });

  const cancel = () => {
    if (remove.isPending) return;
    setError(null);
    onClose();
  };

  const confirm = () => {
    if (!teacher || remove.isPending) return;
    setError(null);
    remove.mutate(teacher);
  };

  return (
    // Not the shared `Dialog`: its two equal buttons cut «Удалить учителя» off at phone width, so the
    // confirm action gets the room here and «Отмена» keeps its own width.
    <BottomSheet
      visible={teacher !== null}
      onClose={cancel}
      closeLabel={t.cancel}
      showClose={false}
      dismissible={!remove.isPending}
      testID="delete-teacher-dialog"
      footer={
        <View style={styles.actions}>
          <Button label={t.cancel} variant="outline" disabled={remove.isPending} onPress={cancel} testID="delete-teacher-cancel" />
          <Button
            label={remove.isPending ? t.deleting : t.confirm}
            variant="dangerSolid"
            leftIcon="trash"
            loading={remove.isPending}
            onPress={confirm}
            style={styles.confirm}
            testID="delete-teacher-confirm"
          />
        </View>
      }
    >
      {shown ? (
        <View style={styles.content} accessibilityRole="alert">
          <View style={styles.intro}>
            <Text variant="kicker">{t.kicker}</Text>
            <Text variant="sectionTitle" accessibilityRole="header">
              {format(t.heading, { name: shown.name })}
            </Text>
            <Text variant="body" color="label">
              {t.description}
            </Text>
          </View>

          {/* Nothing is lost here, so it is muted text, not a warning — shown always, like the site's. */}
          {shown.lessonCount > 0 ? (
            <Text variant="small" color="textMuted" testID="delete-teacher-lessons-stay">
              {format(t.lessonsStay, { lessons: plural(locale, shown.lessonCount, t.lessonForms) })}
            </Text>
          ) : null}

          {shown.testCount > 0 ? (
            <View style={styles.cascade} testID="delete-teacher-cascade">
              <Text variant="small" color="redText">
                {t.cascadeBefore}
                {plural(locale, shown.testCount, t.testForms)}
                {t.cascadeAfter}
              </Text>
            </View>
          ) : null}

          {error ? <Notice tone="error" text={error} testID="delete-teacher-error" /> : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md, paddingTop: t.space.xxs, paddingBottom: t.space.md },
  intro: { gap: t.space.sm },
  // A soft panel in the status red: what is deleted for good.
  cascade: {
    borderRadius: t.radii.lg,
    backgroundColor: t.colors.redSoft,
    paddingVertical: t.space.md,
    paddingHorizontal: t.space.lg,
  },
  actions: { flexDirection: 'row', gap: t.space.md },
  confirm: { flex: 1 },
}));
