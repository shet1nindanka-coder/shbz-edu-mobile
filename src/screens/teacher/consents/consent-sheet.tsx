import { useRef } from 'react';

import type { StudentConsentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { BottomSheet } from '@/ui';

import { useLatched } from '../students/use-latched';
import { ConsentBody } from './consent-body';
import { ConsentFooter } from './consent-footer';
import { useShownConsent } from './use-shown-consent';

export type ConsentSheetProps = {
  /** The student whose row was pressed; null — closed. */
  row: StudentConsentRow | null;
  now: number;
  onClose: () => void;
};

/** What a row of «Согласия родителей» opens on a phone. */
export function ConsentSheet({ row, now, onClose }: ConsentSheetProps) {
  const shown = useLatched(row);
  // Another student must not have «Сообщение скопировано» of this one.
  return shown ? <ConsentWindow key={shown.id} row={shown} visible={row !== null} now={now} onClose={onClose} /> : null;
}

function ConsentWindow({ row: listed, visible, now, onClose }: { row: StudentConsentRow; visible: boolean; now: number; onClose: () => void }) {
  const navigation = useAppNavigation();
  const { m } = useI18n();
  const leads = useRef(false);
  const { row, send, failure } = useShownConsent(listed);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => {
        send.forget();
        // The page is opened once the window has left, never under it.
        if (leads.current) navigation.open({ screen: 'teacher.student.about', studentId: row.id });
        leads.current = false;
      }}
      closeLabel={m.common.actions.close}
      title={row.name}
      footer={
        <ConsentFooter
          row={row}
          send={send}
          onSummary={() => {
            leads.current = true;
            onClose();
          }}
        />
      }
      testID="consent-sheet"
    >
      <ConsentBody row={row} now={now} message={send.message} failure={failure} />
    </BottomSheet>
  );
}
