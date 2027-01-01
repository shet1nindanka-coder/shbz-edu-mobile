import { useState } from 'react';

import type { StudentConsentRow } from '@/api/types';
import { useAppNavigation } from '@/navigation';
import { Panel, Text } from '@/ui';

import { ConsentBody } from './consent-body';
import { ConsentFooter } from './consent-footer';
import { useShownConsent } from './use-shown-consent';

export type ConsentPanelProps = { row: StudentConsentRow; now: number; weight?: number };

/** The student picked in «Согласия родителей», in the second panel of a tablet; a phone has the same in a sheet (`ConsentSheet`). */
export function ConsentPanel({ row: listed, now, weight }: ConsentPanelProps) {
  const navigation = useAppNavigation();
  const { row, send, failure } = useShownConsent(listed);
  const [again, setAgain] = useState(false);
  return (
    <Panel
      weight={weight}
      header={
        <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2}>
          {row.name}
        </Text>
      }
      footer={<ConsentFooter row={row} send={send} onSummary={() => navigation.open({ screen: 'teacher.student.about', studentId: row.id })} />}
      testID="consent-panel"
    >
      <ConsentBody row={row} now={now} send={send} failure={failure} again={again} onAgain={() => setAgain((open) => !open)} />
    </Panel>
  );
}
