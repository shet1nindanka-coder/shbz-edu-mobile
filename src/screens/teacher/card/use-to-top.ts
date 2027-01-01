import type { FlashListRef } from '@shopify/flash-list';
import { useEffect, useEffectEvent, useRef } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * A press on the tab that is open already brings its list to the top, as the dock does with a section (test people, round 9: after thirty
 * homeworks the teacher scrolled back by hand). `pressed` grows with every such press (`CardChrome.toTop`).
 */
export function useToTop(pressed: number, scroll: (animated: boolean) => void): void {
  const reducedMotion = useReducedMotion();
  const handled = useRef(pressed);
  const run = useEffectEvent(() => scroll(!reducedMotion));
  useEffect(() => {
    if (handled.current === pressed) return;
    handled.current = pressed;
    run();
  }, [pressed]);
}

/**
 * The top of a list that may have been opened in its middle (`initialScrollIndex`): of the rows above it knows only a guess of their height, and a
 * plain scroll to zero ended three homeworks short of it. It goes to the first row, whose place is found on the way, then to what stands over it.
 */
export function listToTop<T>(list: FlashListRef<T> | null, animated: boolean): void {
  if (!list) return;
  void list.scrollToIndex({ index: 0, animated }).then(() => list.scrollToOffset({ offset: 0, animated }));
}
