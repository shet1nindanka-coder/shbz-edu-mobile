import { View } from 'react-native';

import type { AccountTeacherRow } from '@/api/types';
import { SheetActionRow, SheetActionSeparator } from '@/components/action-sheet';
import { format, useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students';
import { useNowTick } from '@/services/clock';
import { makeStyles } from '@/theme';
import { BottomSheet, CopyRow, Text } from '@/ui';

import { teacherLessonsLine } from './accounts-logic';

export type TeacherAction = 'resetPassword' | 'delete';

export type TeacherActionsSheetProps = {
  /** The teacher whose actions are shown; `null` closes the sheet. */
  teacher: AccountTeacherRow | null;
  onClose: () => void;
  onSelect: (action: TeacherAction, teacher: AccountTeacherRow) => void;
  /** After the exit animation: the screen opens the next sheet only now (two modals never overlap). */
  onClosed?: () => void;
};

/**
 * Actions of one teacher row (docs/spec/04-teacher-students.md S9b; layout: docs/design/
 * glass-over-paper.md §7 "a row that needs actions"): the login as a copy-on-tap value, the teacher's lessons and
 * the next one, and the two actions of the site's «⋯» — reset password and, last under a line, delete.
 */
export function TeacherActionsSheet({ teacher, onClose, onSelect, onClosed }: TeacherActionsSheetProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.teachersManager;
  const copy = dict.topics.widgets.copy;
  const shown = useLatched(teacher);
  const now = useNowTick(60_000);

  return (
    <BottomSheet
      visible={teacher !== null}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={shown?.name}
      testID="teacher-actions-sheet"
    >
      {shown ? (
        <View style={styles.content}>
          <CopyRow
            // The soft fill of a field has no edge on the glass of a sheet: the value stands under its label, not indented.
            variant="plain"
            label={t.loginLabel}
            value={shown.email}
            copiedLabel={copy.copied}
            copiedAnnouncement={format(copy.copiedAria, { label: t.loginLabel })}
            hint={m.teacher.students.copyHint}
            testID="teacher-actions-login"
          />
          <Text variant="small" color="textMuted" testID="teacher-actions-lessons">
            {teacherLessonsLine(shown, now, locale, dict.students, m.accounts.row.noLessonsAhead, zone)}
          </Text>
          <View accessibilityRole="menu" style={styles.actions}>
            <SheetActionRow
              label={dict.students.passwordReset.button}
              icon="key"
              accessibilityLabel={m.accounts.a11y.resetTeacherPassword}
              onPress={() => onSelect('resetPassword', shown)}
              testID="teacher-actions-reset"
            />
            <SheetActionSeparator />
            <SheetActionRow
              label={t.delete}
              icon="trash"
              tone="danger"
              accessibilityLabel={t.dialogAria}
              onPress={() => onSelect('delete', shown)}
              testID="teacher-actions-delete"
            />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Room above the copy row for its «Скопировано» pill.
  content: { gap: t.space.md, paddingTop: t.space.sm, paddingBottom: t.space.sm },
  actions: { gap: t.space.xxs },
}));
