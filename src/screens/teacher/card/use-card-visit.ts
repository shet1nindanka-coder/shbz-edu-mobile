import { useCallback, useState } from 'react';

import { useScreenFocused } from '@/navigation';

import { nextCardVisit, type CardVisit } from './review-logic';

export type CardVisitState = {
  /** Grows when the teacher comes back to the card from another screen, unless he left it for a moment. */
  n: number;
  /** Call right before the card opens a page he comes back from: the file viewer (a photo, a homework PDF, the report), a lesson. */
  leavingForMoment: () => void;
};

/**
 * The visit of the student card (93 §3.7.1): a return to the card starts a new one — the site's new page
 * load — except a return from the file viewer, which on the site is a new tab or a download (`nextCardVisit`), and [MOBILE] from a lesson
 * opened on «Занятия»: the past lessons were folded behind him, and he had to look for the next one again (Анна).
 */
export function useCardVisit(): CardVisitState {
  const focused = useScreenFocused();
  const [leaving, setLeaving] = useState(false);
  const [visit, setVisit] = useState<CardVisit>(() => ({ focused, n: 0, toViewer: false }));
  const next = nextCardVisit(visit, focused, leaving);
  // State derived from focus, set during render: the first frame after a return already has the new visit.
  if (next !== visit) {
    setVisit(next);
    // A request is spent on the blur that follows it; one made while the card is away is void.
    if (leaving) setLeaving(false);
  }
  const leavingForMoment = useCallback(() => setLeaving(true), []);
  return { n: next.n, leavingForMoment };
}
