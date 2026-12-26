import { useState } from 'react';
import { useSegments } from 'expo-router';

import { useScreenFocused } from './navigate';

/** The route group of a role: `(student)`, `(teacher)`, `(developer)`. Anything else of the root stack lies over it. */
const ROLE_GROUP = /^\((student|teacher|developer)\)$/;

/**
 * Whether the person is on this page, also while something lies over it that he comes back from — the bell, a file, the whiteboard: a
 * page he was on when it opened is still his. `useScreenFocused` says «no» then, and a tablet split under an open file had forgotten
 * the homework the file was opened from.
 */
export function useFrontPage(): boolean {
  const focused = useScreenFocused();
  const [group] = useSegments() as string[];
  const covered = group !== undefined && !ROLE_GROUP.test(group);
  const [front, setFront] = useState(focused);
  const next = focused || (covered && front);
  if (next !== front) setFront(next);
  return next;
}
