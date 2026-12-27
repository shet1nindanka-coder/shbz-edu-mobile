import { useRef, type ReactNode } from 'react';

import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { TextButton } from '@/ui';

export type SummaryLink = {
  /** «Сводка» beside the name in the title row of the sheet. */
  action: ReactNode;
  /** Of the sheet, after it has left: the page is opened only then, never under a window. */
  onClosed: () => void;
};

/** The way from the sheet of a call to «Сводка» of its student: the sheet closes first. `close` may refuse — a call is being saved. */
export function useSummaryLink(student: { id: string; name: string } | null, close: () => void): SummaryLink {
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const leads = useRef<string | null>(null);
  return {
    action: student ? (
      <TextButton
        label={dict.students.detail.tabAboutShort}
        accessibilityLabel={format(m.calls.openSummaryOf, { name: student.name })}
        onPress={() => {
          leads.current = student.id;
          close();
        }}
        testID="call-open-summary"
      />
    ) : null,
    onClosed: () => {
      const studentId = leads.current;
      leads.current = null;
      if (studentId !== null) navigation.open({ screen: 'teacher.student.about', studentId });
    },
  };
}
