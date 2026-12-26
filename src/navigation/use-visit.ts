import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useScreenFocused } from './navigate';

/** So long away from the app the person looks at the page anew; a glance at a message, or the control centre, is not leaving it. */
const AWAY_MS = 60_000;

/**
 * Which visit to the page this is: a number that grows with every return to it — from another page, or to the app after more than a
 * minute away. What a page keeps «while it is looked at» (`useStableGroups`) is kept for one visit. The focus of the navigator alone does
 * not tell: a phone locked on «Занятия» in the morning still showed the morning's order in the afternoon.
 */
export function useVisit(): number {
  const focused = useScreenFocused();
  const [visit, setVisit] = useState({ focused, n: 0 });
  // Set during render: the first frame back already belongs to the new visit.
  if (visit.focused !== focused) setVisit({ focused, n: focused ? visit.n + 1 : visit.n });
  useEffect(() => {
    let leftAt: number | null = null;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        leftAt ??= Date.now();
        return;
      }
      const away = leftAt === null ? 0 : Date.now() - leftAt;
      leftAt = null;
      if (away >= AWAY_MS) setVisit((current) => ({ ...current, n: current.n + 1 }));
    });
    return () => subscription.remove();
  }, []);
  return visit.n;
}
