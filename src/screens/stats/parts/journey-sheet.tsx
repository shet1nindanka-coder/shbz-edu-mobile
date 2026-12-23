import type { StatsStudentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { BottomSheet } from '@/ui';

import type { StatsTextContext } from '../logic';
import { JourneyBody, JourneyCardLink } from './journey-body';
import { useHeld } from './use-held';

export type JourneySheetProps = {
  student: StatsStudentRow | null;
  context: StatsTextContext | null;
  onClose: () => void;
  onOpenCard: (studentId: string) => void;
};

/** A student's way through the topics over the list (a phone; on a tablet the list has it in the next panel). */
export function JourneySheet({ student, context, onClose, onOpenCard }: JourneySheetProps) {
  const { m } = useI18n();
  const shown = useHeld(student);
  return (
    <BottomSheet
      visible={student !== null}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={shown?.name}
      footer={shown ? <JourneyCardLink onPress={() => onOpenCard(shown.id)} /> : undefined}
      testID="stats-journey-sheet"
    >
      {shown && context ? <JourneyBody student={shown} context={context} /> : null}
    </BottomSheet>
  );
}
