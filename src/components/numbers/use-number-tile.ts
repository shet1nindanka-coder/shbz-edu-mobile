import type { FocusNumber } from '@/domain/number-focus';
import { format, useI18n } from '@/i18n';
import type { NumberTileProps } from '@/ui';

import { statusLabel } from './status-labels';

/**
 * How a tile of a set shows its number: the status, the outline of one that waits for the teacher — over the red of an earlier mark as well —,
 * and both in words. In a homework such a number was grey like an untouched one, while a lesson outlined it (Вера, round 8).
 */
export function useNumberTile(waitingIds: ReadonlySet<string> | undefined): (entry: FocusNumber) => Pick<NumberTileProps, 'status' | 'waiting' | 'unseen' | 'accessibilityLabel'> {
  const { dict, m } = useI18n();
  return ({ id, number, status }) => {
    const waits = waitingIds?.has(id) === true;
    const teacher = dict.student.lessonView.verdicts.UNCERTAIN.toLocaleLowerCase();
    const said = !waits ? statusLabel(status, m.common.statuses) : status === null ? teacher : `${statusLabel(status, m.common.statuses)}, ${teacher}`;
    return { status, waiting: waits, unseen: waits && status !== null, accessibilityLabel: format(m.common.numbers.tileA11y, { number, status: said }) };
  };
}
