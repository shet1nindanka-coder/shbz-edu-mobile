import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, CopyRow, ListRow } from '@/ui';

import { useLatched } from './use-latched';

export type StudentAction = 'open' | 'resetPassword';

/** What the sheet needs of a student: any row of a list (students, the summary). */
export type StudentActionsTarget = { id: string; name: string; email: string };

export type StudentActionsSheetProps = {
  /** The student whose actions are shown; `null` closes the sheet. */
  student: StudentActionsTarget | null;
  onClose: () => void;
  onSelect: (action: StudentAction, student: StudentActionsTarget) => void;
  /** After the exit animation: the screen opens the next sheet only now (two modals never overlap). */
  onClosed?: () => void;
};

/**
 * Actions of one student (the "⋯" of the tablet summary): the login as a copy-on-tap value, open the card,
 * reset the password. Deleting a student is the developer's (27.11.2026, `/developer/accounts`): a teacher
 * has no delete anywhere.
 */
export function StudentActionsSheet({ student, onClose, onSelect, onClosed }: StudentActionsSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.list;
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
          <CopyRow
            label={t.loginLabel}
            value={shown.email}
            copiedLabel={copy.copied}
            copiedAnnouncement={format(copy.copiedAria, { label: t.loginLabel })}
            hint={m.teacher.students.copyHint}
            testID="student-actions-login"
          />
          <View>
            <ListRow title={t.viewProgress} chevron inset={0} onPress={() => onSelect('open', shown)} testID="student-actions-open" />
            <ListRow
              title={dict.students.passwordReset.button}
              chevron
              inset={0}
              divider={false}
              onPress={() => onSelect('resetPassword', shown)}
              testID="student-actions-reset"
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
}));
