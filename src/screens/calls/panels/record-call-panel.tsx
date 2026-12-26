import { useEffect, useMemo, useRef } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import type { ParentCallStudentOverview, RecordCallResponse } from '@/api/types';
import { makeStyles } from '@/theme';
import { Panel } from '@/ui';

import { CallHistory } from '../sheets/call-history';
import { RecordCallFields, RecordCallSave } from '../sheets/record-call-form';
import { useRecordCall, type RecordCallTarget } from '../sheets/use-record-call';
import { CallPersonHeader } from './call-person-header';

export type RecordCallPanelProps = {
  /** The row selected in the list (the live overview row). */
  student: ParentCallStudentOverview;
  /** The login, when another row bears the same name. */
  login: string | null;
  weight?: number;
  /** The list is reloading after a saved call: the next record waits for the new state. */
  settling: boolean;
  /** The call is saved; the form spins until the returned promise settles (the list has the new state). */
  onSaved: (response: RecordCallResponse, target: RecordCallTarget) => Promise<void> | void;
  /** The call of a refused «Сохранить» is in the journal after all (`useRecordCall`). */
  onArrived: (target: RecordCallTarget) => void;
  /** Reads the list again: after a «Сохранить» without an answer. */
  readAgain: () => void;
  onMissing: (message: string, target: RecordCallTarget) => void;
};

/**
 * The right panel of the teacher's tablet screen: what the phone opens as a sheet — the record form of
 * the selected student and the earlier calls under it. Selecting another student shows what was typed about him, or an empty form, and
 * brings it into view (the site scrolls its inline form into view, owner 09.12.2026): the panel may have been
 * scrolled down through the previous student's history.
 */
export function RecordCallPanel({ student, login, weight, settling, onSaved, onArrived, readAgain, onMissing }: RecordCallPanelProps) {
  const styles = useStyles();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { studentId, studentName } = student;
  // One object per student: the form starts over when the target changes, not on every reload of the list.
  const target = useMemo<RecordCallTarget>(() => ({ studentId, studentName }), [studentId, studentName]);
  const form = useRecordCall({ target, student, onSaved, onArrived, readAgain, onMissing, clearOnSaved: true });
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [studentId]);

  return (
    <Panel
      weight={weight}
      header={<CallPersonHeader name={studentName} login={login} />}
      scrollRef={scrollRef}
      testID="call-record-panel"
    >
      <RecordCallFields form={form} />
      <RecordCallSave form={form} settling={settling} />
      {student.history.length > 0 ? (
        <View style={styles.history}>
          <CallHistory key={studentId} student={student} />
        </View>
      ) : null}
    </Panel>
  );
}

const useStyles = makeStyles((t) => ({
  // No caption: the hairline is what parts the form from the earlier calls.
  history: { marginTop: t.space.xs, borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
}));
