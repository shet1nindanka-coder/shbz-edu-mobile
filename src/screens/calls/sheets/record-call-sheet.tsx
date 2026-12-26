import { View } from 'react-native';

import type { ParentCallStudentOverview, RecordCallResponse } from '@/api/types';
import { useI18n } from '@/i18n';
import { useLatched } from '@/screens/teacher/students/use-latched';
import { makeStyles } from '@/theme';
import { BottomSheet } from '@/ui';

import { LoginLine } from '../list/login-line';
import { CallHistory } from './call-history';
import { RecordCallFields, RecordCallSave } from './record-call-form';
import { useRecordCall, type RecordCallTarget } from './use-record-call';

export type { RecordCallTarget } from './use-record-call';

export type RecordCallSheetProps = {
  /** The student the call is about; null = the sheet is closed. */
  target: RecordCallTarget | null;
  /** The live overview row of that student: its history is shown under the form. */
  student: ParentCallStudentOverview | null;
  /** His login, when another row bears the same name. */
  login: string | null;
  /** The list is reloading after a saved call: the next record waits for the new state. */
  settling: boolean;
  onClose: () => void;
  /** The call is saved; the form spins until the returned promise settles (the list has the new state). */
  onSaved: (response: RecordCallResponse, target: RecordCallTarget) => Promise<void> | void;
  /** The call of a refused «Сохранить» is in the journal after all (`useRecordCall`). */
  onArrived: (target: RecordCallTarget) => void;
  /** Reads the list again: after a «Сохранить» without an answer. */
  readAgain: () => void;
  /** The student is gone (deleted): the list must drop the row. */
  onMissing: (message: string, target: RecordCallTarget) => void;
};

/**
 * What a row of the list opens for a teacher (06 §1.4 "Call form", §3.10; 93-sync-teacher-students §2.12): the
 * record form — outcome, the day, the staff-only comment, Save in the sheet's footer — and the student's earlier
 * calls under it, without a caption. After Save the sheet stays with its spinner until the list has the new
 * state, then closes. Closed with something typed and not saved, it waits for the same student in the memory of the app, and his row
 * says «звонок не записан»; another student starts empty.
 */
export function RecordCallSheet({ target, student, login, settling, onClose, onSaved, onArrived, readAgain, onMissing }: RecordCallSheetProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const form = useRecordCall({ target, student, onSaved, onArrived, readAgain, onMissing });
  // The history and the login belong to the student the form shows, also while the sheet slides away.
  const shown = useLatched(student);
  const shownLogin = useLatched(student ? (login ?? '') : null) || null;
  const person = shown && form.shown && shown.studentId === form.shown.studentId ? shown : null;
  const history = person && person.history.length > 0 ? person : null;

  return (
    <BottomSheet
      visible={target !== null}
      // While the call is being saved the sheet stays open, also when the screen loses focus (it is only
      // hidden until the user returns): a refusal and the typed comment must not go away with it.
      onClose={() => {
        if (!form.isBusy()) onClose();
      }}
      onClosed={form.reset}
      closeLabel={m.common.actions.close}
      title={form.shown?.studentName}
      dismissible={!form.pending}
      footer={<RecordCallSave form={form} settling={settling} />}
      // «Не дозвонились» came to where ✕ had been, and the call was turned into another one.
      holdHeight={form.error !== null || form.dayError !== null || form.wait.waiting}
      testID="call-record-sheet"
    >
      {form.shown ? (
        <View style={styles.content}>
          {person ? <LoginLine login={shownLogin} style={styles.login} /> : null}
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
  login: { marginTop: -t.space.lg },
  content: { gap: t.space.lg, paddingTop: t.space.xs },
  // No caption: the hairline is what parts the form from the earlier calls.
  history: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
}));
