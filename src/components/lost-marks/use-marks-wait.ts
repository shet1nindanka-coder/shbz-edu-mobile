import { useSyncExternalStore } from 'react';

import { useWaitClock, type RetryWait } from '@/components/retry-wait';
import { marksWaitOf, subscribeLostMarks, type MarksKind } from '@/services/lost-marks';

/**
 * How long marks have to wait after a refusal that named a time, whichever page has sent the one that was refused, also one that is gone: all numbers of all
 * lessons have one allowance at the server, those of the homeworks another.
 */
export function useMarksWait(kind: MarksKind): Pick<RetryWait, 'seconds' | 'waiting'> {
  const read = () => marksWaitOf(kind);
  const seconds = useWaitClock(useSyncExternalStore(subscribeLostMarks, read, read));
  return { seconds, waiting: seconds > 0 };
}
