import { useSyncExternalStore } from 'react';

import { lostMarksOf, subscribeLostMarks, type LostMark, type LostMarkScope } from './lost-marks-store';

/** The marks of a page that the server has not taken. While there are any, other floating cards of the page wait. */
export function useLostMarks(scope: LostMarkScope): readonly LostMark[] {
  const snapshot = () => lostMarksOf(scope);
  return useSyncExternalStore(subscribeLostMarks, snapshot, snapshot);
}
