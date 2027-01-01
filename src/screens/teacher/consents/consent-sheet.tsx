import { useRef, useState } from 'react';
import { View } from 'react-native';

import type { StudentConsentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { BottomSheet } from '@/ui';

import { useLatched } from '../students/use-latched';
import { ConsentBody } from './consent-body';
import { ConsentFooter } from './consent-footer';
import { ConsentSend } from './consent-send';
import { useShownConsent } from './use-shown-consent';
import { waitsForTeacher } from './words';

export type ConsentSheetProps = {
  /** The student whose row was pressed; null — closed. */
  row: StudentConsentRow | null;
  now: number;
  /** The way to «Сводка»; not when it was opened there. */
  leadsOn?: boolean;
  onClose: () => void;
};

/** What a row of «Согласия родителей» opens on a phone, and «Сообщение родителю» of «Сводка» in any window. */
export function ConsentSheet({ row, now, leadsOn = true, onClose }: ConsentSheetProps) {
  const shown = useLatched(row);
  // Another student must not have «Сообщение скопировано» of this one.
  return shown ? <ConsentWindow key={shown.id} row={shown} visible={row !== null} now={now} leadsOn={leadsOn} onClose={onClose} /> : null;
}

function ConsentWindow({ row: listed, visible, now, leadsOn, onClose }: { row: StudentConsentRow; visible: boolean; now: number; leadsOn: boolean; onClose: () => void }) {
  const navigation = useAppNavigation();
  const { m } = useI18n();
  const styles = useStyles();
  const leads = useRef(false);
  const { row, send, failure } = useShownConsent(listed);
  const [again, setAgain] = useState(false);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={() => {
        send.forget();
        setAgain(false);
        // The page is opened once the window has left, never under it.
        if (leads.current) navigation.open({ screen: 'teacher.student.about', studentId: row.id });
        leads.current = false;
      }}
      closeLabel={m.common.actions.close}
      title={row.name}
      footer={
        leadsOn ? (
          <ConsentFooter
            row={row}
            send={send}
            onSummary={() => {
              leads.current = true;
              onClose();
            }}
          />
        ) : row.parent === 'answered' ? undefined : (
          <View style={styles.footer}>
            <ConsentSend send={send} main={waitsForTeacher(row.parent)} />
          </View>
        )
      }
      testID="consent-sheet"
    >
      <ConsentBody row={row} now={now} send={send} failure={failure} again={again} onAgain={() => setAgain((open) => !open)} />
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.sm },
}));
