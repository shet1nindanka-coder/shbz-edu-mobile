import { useI18n } from '@/i18n';
import { BottomSheet } from '@/ui';

import type { HoursRowView } from '../logic';
import { FigureRows } from './figure-rows';
import { useHeld } from './use-held';

export type HoursSheetProps = { row: HoursRowView | null; onClose: () => void };

/** The hours of one leader: group, individual and total, each with its lessons (the site's row of the table). */
export function HoursSheet({ row, onClose }: HoursSheetProps) {
  const { m } = useI18n();
  const shown = useHeld(row);
  return (
    <BottomSheet visible={row !== null} onClose={onClose} closeLabel={m.common.actions.close} title={shown?.name} testID="stats-hours-sheet">
      {shown ? (
        <FigureRows
          rows={shown.figures.map((figure) => ({ key: figure.key, label: figure.label, value: figure.hours, note: figure.lessons }))}
          testID="stats-hours-figure"
        />
      ) : null}
    </BottomSheet>
  );
}
