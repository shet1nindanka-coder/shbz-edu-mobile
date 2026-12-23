import { useEffect, useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

import type { ParentCallStudentOverview } from '@/api/types';
import { useI18n } from '@/i18n';
import { EmptyState, Panel } from '@/ui';

import { CallHistory } from '../sheets/call-history';
import { CallPersonHeader } from './call-person-header';

export type CallHistoryPanelProps = {
  /** The row selected in the list (the live overview row). */
  student: ParentCallStudentOverview;
  /** The login, when another row bears the same name. */
  login: string | null;
  weight?: number;
};

/**
 * The right panel of the read-only tablet screen (the developer): the calls of the student selected in the list, the
 * same history a phone opens as a sheet (95-sync-teacher-students §2.1 item 7). It is not a journal of everybody's
 * calls: the list comes in portions, and the most urgent students are exactly those nobody has called lately.
 */
export function CallHistoryPanel({ student, login, weight }: CallHistoryPanelProps) {
  const { m } = useI18n();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { studentId, studentName } = student;
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [studentId]);

  return (
    <Panel weight={weight} header={<CallPersonHeader name={studentName} login={login} />} scrollRef={scrollRef} testID="call-history-panel">
      {student.history.length > 0 ? (
        <CallHistory key={studentId} student={student} />
      ) : (
        <EmptyState variant="plain" title={m.calls.history.empty} testID="call-history-empty" />
      )}
    </Panel>
  );
}
