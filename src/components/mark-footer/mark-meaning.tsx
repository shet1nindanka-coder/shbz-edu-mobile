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
 * hints off. It stands OVER the marks and takes no room while it is not shown: the foot it stands in lies on the bottom edge and
 * grows upwards, so no button moves under the finger when the line comes or goes.
 */
export function MarkMeaning({ shown, redo, silent = false, testID }: MarkMeaningProps) {
  const { m } = useI18n();
  const text = keepDashes(format(m.common.marks.mistakesMean, { redo: keepTogether(redo) }));
  const [saidThere, setSaidThere] = useState(false);
  const heard = shown && (silent || saidThere);
  if (heard !== saidThere) setSaidThere(heard);
  useStatusAnnouncement(shown && !heard ? text : null);
  if (!shown) return null;
  return (
    <Text variant="small" color="textMuted" testID={testID}>
      {text}
    </Text>
  );
}
