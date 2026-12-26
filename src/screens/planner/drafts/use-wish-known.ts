import { useSyncExternalStore } from 'react';

import { subscribeWishes, wishOf } from '@/services/homework-memory';

/** The app has the words this student's set was asked for with — his own request, else the wish of the form (`wishFor`). */
export function useWishKnown(participantId: string, planId: string): boolean {
  const known = () => Boolean((wishOf(participantId) ?? wishOf(planId))?.note.trim());
  return useSyncExternalStore(subscribeWishes, known, known);
}
