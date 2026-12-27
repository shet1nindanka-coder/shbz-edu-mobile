import { View } from 'react-native';

import type { ParentCallStudentOverview } from '@/api/types';
import { useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students/use-latched';
import { makeStyles } from '@/theme';
import { BottomSheet } from '@/ui';

import { ParentCallLine } from '../list/parent-call-line';
import { CallHistory } from './call-history';
import { RecordCallFields, RecordCallSave } from './record-call-form';
import { useSummaryLink } from './summary-link';
import type { RecordCallForm, RecordCallTarget } from './use-record-call';

export type { RecordCallTarget } from './use-record-call';

export type RecordCallSheetProps = {
  /** The student the call is about; null = the sheet is closed. */
  target: RecordCallTarget | null;
  /** The form of that student (`useRecordCall`), kept by the page: the panel of a tablet shows the same one. */
  form: RecordCallForm;
  /** The live overview row of that student: its history is shown under the form. */
  student: ParentCallStudentOverview | null;
  /** His login, when another row bears the same name. */
  login: string | null;
  /** The list is reloading after a saved call: the next record waits for the new state. */
  settling: boolean;
  onClose: () => void;
};

/**
 * What a row of the list opens for a teacher (06 §1.4 "Call form", §3.10; 93-sync-teacher-students §2.12): the
 * record form — outcome, the day, the staff-only comment, Save in the sheet's footer — and the student's earlier
 * calls under it, without a caption. Under the name — whom the call is to (`ParentCallLine`). After Save the sheet stays with its spinner until the list has the new
 * state, then closes. Closed with something typed and not saved, it waits for the same student in the memory of the app, and his row
 * says «звонок не записан»; another student starts empty. «Сводка» beside the name leads to what a parent is told.
 */
export function RecordCallSheet({ target, form, student, login, settling, onClose }: RecordCallSheetProps) {
  const styles = useStyles();
  const { m } = useI18n();
  // The history and the login belong to the student the form shows, also while the sheet slides away.
  const shown = useLatched(student);
  const shownLogin = useLatched(student ? (login ?? '') : null) || null;
  const person = shown && form.shown && shown.studentId === form.shown.studentId ? shown : null;
  const history = person && person.history.length > 0 ? person : null;
  // While the call is being saved the sheet stays open, also when the screen loses focus (it is only
  // hidden until the user returns): a refusal and the typed comment must not go away with it.
  const close = () => {
    if (!form.isBusy()) onClose();
  };
  const summary = useSummaryLink(form.shown && !form.pending ? { id: form.shown.studentId, name: form.shown.studentName } : null, close);

  return (
    <BottomSheet
      visible={target !== null}
      onClose={close}
      onClosed={() => {
        form.reset();
        summary.onClosed();
      }}
      closeLabel={m.common.actions.close}
      title={form.shown?.studentName}
      titleAction={summary.action}
      dismissible={!form.pending}
      footer={<RecordCallSave form={form} settling={settling} />}
      // «Не дозвонились» came to where ✕ had been, and the call was turned into another one.
      holdHeight={form.error !== null || form.dayError !== null || form.wait.waiting}
      testID="call-record-sheet"
    >
      {form.shown ? (
        <View style={styles.content}>
          <ParentCallLine login={person ? shownLogin : null} style={styles.line} />
          <RecordCallFields form={form} />
          {history ? (
            <View style={styles.history}>
              <CallHistory key={history.studentId} student={history} />
            </View>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Under the name in the sheet's title row, whose button makes the row taller than the text.
  line: { marginTop: -t.space.lg },
  content: { gap: t.space.lg, paddingTop: t.space.xs },
  // No caption: the hairline is what parts the form from the earlier calls.
  history: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
}));
