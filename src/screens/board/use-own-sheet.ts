// The student's own sheet as the board opens: read from the disk beside the board itself, and the board waits for both — opened at the teacher's sheet
// first, it would turn under the eye.
import { useEffect, useState } from 'react';

import { boardOwnSheet } from '@/services/board-outbox';

/** A storage that does not answer must not keep him from the board. */
const LONGEST_WAIT_MS = 1_000;

/** undefined — not read yet; null — he has none on this board. */
export function useOwnSheet(of: { lessonId: string; userId: string }): number | null | undefined {
  const { lessonId, userId } = of;
  const [own, setOwn] = useState<number | null>();
  useEffect(() => {
    let isHere = true;
    const found = (page: number | null) => {
      if (isHere) setOwn((known) => (known === undefined ? page : known));
    };
    const timer = setTimeout(() => found(null), LONGEST_WAIT_MS);
    void boardOwnSheet.read({ lessonId, userId }).then(found, () => found(null));
    return () => {
      isHere = false;
      clearTimeout(timer);
    };
  }, [lessonId, userId]);
  return own;
}
