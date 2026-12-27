import { View } from 'react-native';

import type { ParentCallStudentOverview } from '@/api/types';
import { useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students/use-latched';
import { makeStyles } from '@/theme';
import { BottomSheet } from '@/ui';

import { ParentCallLine } from '../list/parent-call-line';
import { CallHistory } from './call-history';
import { useSummaryLink } from './summary-link';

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

  const summary = useSummaryLink(shown ? { id: shown.studentId, name: shown.studentName } : null, onClose);

  return (
    <BottomSheet
      visible={student !== null}
      onClose={onClose}
      onClosed={summary.onClosed}
      closeLabel={m.common.actions.close}
      title={shown?.studentName}
      titleAction={summary.action}
      testID="call-history-sheet"
    >
      {shown ? (
        <View style={styles.content}>
          <ParentCallLine login={shownLogin} many style={styles.line} />
          <CallHistory key={shown.studentId} student={shown} />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Under the name in the sheet's title row, whose button makes the row taller than the text.
  line: { marginTop: -t.space.md },
  content: { gap: t.space.xxs },
}));
