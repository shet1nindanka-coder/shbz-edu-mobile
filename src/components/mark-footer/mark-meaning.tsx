import { useState } from 'react';

import { keepDashes, keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { Text, useStatusAnnouncement } from '@/ui';

export type MarkMeaningProps = {
  /** The number is «с ошибками» now. */
  shown: boolean;
  /** See `MarkFooter`. */
  redo: string;
  /** A sheet over this place marks the same number and speaks the line itself: here it is not said a second time, nor when the sheet leaves. */
  silent?: boolean;
  testID?: string;
};

/**
 * «Засчитан: решён не с первого раза или с недочётами. Чтобы переделать — «не решено».» — a consequence, so it stays with the
 * hints off. It keeps its place while it is not shown, at any text size and width: marking a number must not move the buttons.
 */
export function MarkMeaning({ shown, redo, silent = false, testID }: MarkMeaningProps) {
  const { m } = useI18n();
  const text = keepDashes(format(m.common.marks.mistakesMean, { redo: keepTogether(redo) }));
  const [saidThere, setSaidThere] = useState(false);
  const heard = shown && (silent || saidThere);
  if (heard !== saidThere) setSaidThere(heard);
  useStatusAnnouncement(shown && !heard ? text : null);
  return (
    <Text
      variant="small"
      color="textMuted"
      aria-hidden={!shown}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={shown ? null : { opacity: 0 }}
      testID={testID}
    >
      {text}
    </Text>
  );
}
