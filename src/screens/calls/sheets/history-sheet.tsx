import { View } from 'react-native';

import type { ParentCallStudentOverview } from '@/api/types';
import { useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students/use-latched';
import { makeStyles } from '@/theme';
import { BottomSheet } from '@/ui';

import { LoginLine } from '../list/login-line';
import { CallHistory } from './call-history';

export type HistorySheetProps = {
  /** The student whose calls are shown (the live overview row); null = the sheet is closed. */
  student: ParentCallStudentOverview | null;
  /** His login, when another row bears the same name. */
  login: string | null;
  onClose: () => void;
};

/**
 * The calls of one student for a viewer who only reads (the developer): the row of the list opens it. A
 * teacher reads the same history under the record form.
 */
export function HistorySheet({ student, login, onClose }: HistorySheetProps) {
  const styles = useStyles();
  const { m } = useI18n();
  // The sheet keeps showing the student while it slides away.
  const shown = useLatched(student);
  const shownLogin = useLatched(student ? (login ?? '') : null) || null;

  return (
    <BottomSheet
      visible={student !== null}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={shown?.studentName}
      testID="call-history-sheet"
    >
      {shown ? (
        <View style={styles.content}>
          <LoginLine login={shownLogin} style={styles.login} />
          <CallHistory key={shown.studentId} student={shown} />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Under the name in the sheet's title row, whose button makes the row taller than the text.
  login: { marginTop: -t.space.md },
  content: { gap: t.space.xxs },
}));
