// A condition card at the size it is read at [MOBILE]: «Выбрать» on a card a student cannot move opens its text — on a phone the sheet of
// the board is small whatever its scale is.
import { useState } from 'react';

import { MathContent } from '@/components/math';
import type { TextData, WhiteboardItem } from '@/domain/whiteboard';
import { useI18n } from '@/i18n';
import { BottomSheet } from '@/ui';

/** The tap that has opened the sheet goes on as a press of the browser, a hurried one is two: neither closes it at once. */
const OPENING_TAP_MS = 400;

export function BoardCardSheet({ item, onClose }: { item: WhiteboardItem | null; onClose: () => void }) {
  const { dict, m } = useI18n();
  // The text stays while the sheet leaves the screen.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) setShown(item);
  const text = shown ? (shown.data as TextData).text : '';
  // The first line of a card is its number (`conditionCardText`).
  const [title, ...rest] = text.split('\n');
  return (
    <BottomSheet visible={item !== null} onClose={onClose} closeLabel={m.common.actions.close} title={title || dict.whiteboard.tools.condition} scrimGuardMs={OPENING_TAP_MS} scroll testID="board-card-sheet">
      <MathContent value={rest.join('\n').trim()} />
    </BottomSheet>
  );
}
