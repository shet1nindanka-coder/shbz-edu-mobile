import { View } from 'react-native';

import type { AccountStudentRow } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, CopyRow } from '@/ui';

export type StudentAction = 'resetPassword' | 'delete';

export type StudentDetailSheetProps = {
  /** The student shown; `null` closes the sheet. */
  student: AccountStudentRow | null;
  onSelect: (action: StudentAction, student: AccountStudentRow) => void;
  onClose: () => void;
  /** After the exit animation: the screen opens the next sheet only now. */
  onClosed?: () => void;
};

/**
 * Actions of one student row (91-sync-developer C1–C3): the login to copy and the site's two row buttons —
 * reset password, delete (DEVELOPER only). Students are shared, so there is no owner to pick.
 */
export function StudentDetailSheet({ student, onSelect, onClose, onClosed }: StudentDetailSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.studentsManager;
  const copy = dict.topics.widgets.copy;
  const shown = useLatched(student);

  return (
    <BottomSheet
      visible={student !== null}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={shown?.name}
      testID="student-detail-sheet"
    >
      {shown ? (
        <View style={styles.content}>
          <CopyRow
            label={t.loginLabel}
            value={shown.email}
            copiedLabel={copy.copied}
            copiedAnnouncement={format(copy.copiedAria, { label: t.loginLabel })}
            hint={m.teacher.students.copyHint}
            testID="student-detail-login"
          />
          <View style={styles.buttons}>
            <Button
              label={dict.students.passwordReset.button}
              variant="outline"
              leftIcon="key"
              accessibilityLabel={m.accounts.a11y.resetStudentPassword}
              onPress={() => onSelect('resetPassword', shown)}
              testID="student-detail-reset"
            />
            <Button
              label={t.delete}
              variant="danger"
              leftIcon="trash"
              onPress={() => onSelect('delete', shown)}
              testID="student-detail-delete"
            />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Room above the copy row for its «Скопировано» pill.
  content: { gap: t.space.md, paddingTop: t.space.sm, paddingBottom: t.space.md },
  buttons: { gap: t.space.sm },
}));
