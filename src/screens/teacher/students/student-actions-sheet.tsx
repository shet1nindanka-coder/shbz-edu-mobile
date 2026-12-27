import { View } from 'react-native';

import { SheetActionRow } from '@/components/action-sheet';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, CopyRow } from '@/ui';

import { useLatched } from './use-latched';

/** What the sheet needs of a student: any row of a list (students, the summary). */
export type StudentActionsTarget = { id: string; name: string; email: string };

export type StudentActionsSheetProps = {
  /** The student whose actions are shown; `null` closes the sheet. */
  student: StudentActionsTarget | null;
  onClose: () => void;
  /** «Выдать ДЗ»: his page of issuing. */
  onAssign: (student: StudentActionsTarget) => void;
  /** «Звонок родителям»: his form in «Звонки». */
  onCall: (student: StudentActionsTarget) => void;
  onResetPassword: (student: StudentActionsTarget) => void;
  /** After the exit animation: the screen opens the next sheet only now (two modals never overlap). */
  onClosed?: () => void;
};

/**
 * The «⋯» of the tablet summary: «Выдать ДЗ» — what a teacher comes to a student for most often —, «Звонок родителям», the login as a copy-on-tap value and
 * the password reset, rows of the platform's action sheets (docs/design/glass-over-paper.md §7). The card itself opens by «Открыть», which
 * stands next to the «⋯».
 * Deleting a student is the developer's (27.11.2026, `/developer/accounts`): a teacher has no delete anywhere.
 */
export function StudentActionsSheet({ student, onClose, onAssign, onCall, onResetPassword, onClosed }: StudentActionsSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const loginLabel = dict.students.credentials.login;
  const copy = dict.topics.widgets.copy;
  const shown = useLatched(student);

  return (
    <BottomSheet
      visible={student !== null}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      title={shown?.name}
      testID="student-actions-sheet"
    >
      {shown ? (
        <View style={styles.content}>
          <View accessibilityRole="menu">
            <SheetActionRow label={dict.students.detail.tabAssign} icon="send" onPress={() => onAssign(shown)} testID="student-actions-assign" />
            <SheetActionRow label={m.teacher.card.parentCall} icon="phone" onPress={() => onCall(shown)} testID="student-actions-call" />
          </View>
          <CopyRow
            // The soft fill of a field has no edge on the glass of a sheet: the value stands under its label, not indented.
            variant="plain"
            label={loginLabel}
            value={shown.email}
            copiedLabel={copy.copied}
            copiedAnnouncement={format(copy.copiedAria, { label: loginLabel })}
            hint={m.teacher.students.copyHint}
            testID="student-actions-login"
          />
          <View accessibilityRole="menu">
            <SheetActionRow label={dict.students.passwordReset.button} icon="key" onPress={() => onResetPassword(shown)} testID="student-actions-reset" />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Room above the copy row for its «Скопировано» pill.
  content: { gap: t.space.md, paddingBottom: t.space.sm },
}));
