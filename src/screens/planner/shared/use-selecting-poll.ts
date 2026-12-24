import { useEffect } from 'react';

import { useScreenLive } from '@/navigation';

/** As the drafts on the student's card (`useStudentDrafts`): every 3 s, for three and a half minutes at most. */
const SELECTING_POLL_MS = 3000;
const SELECTING_MAX_READS = 70;

/**
 * A list row with the spinner of an AI pick asks again until the pick is over: the board that polls the plan status is closed by
 * then, and the pick publishes no event. The reads are counted from the moment these very rows were first seen selecting, and
 * anew on every return to the list: a tab root stays mounted for hours, and a lost pick must not be asked about for ever.
 */
export function useSelectingPoll(selectingIds: readonly string[], refetch: (options: { cancelRefetch: boolean }) => unknown): void {
  const live = useScreenLive();
  const key = selectingIds.join(' ');
  useEffect(() => {
    if (!live || key === '') return;
    let reads = 0;
    const timer = setInterval(() => {
      reads += 1;
      if (reads >= SELECTING_MAX_READS) clearInterval(timer);
      // A read that takes longer than the interval is waited for, not started anew.
      void refetch({ cancelRefetch: false });
    }, SELECTING_POLL_MS);
    return () => clearInterval(timer);
  }, [live, key, refetch]);
}
