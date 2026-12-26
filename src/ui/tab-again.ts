import { useCallback, useEffect, useRef, type Ref } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useNavigationFocused } from './internal/close-on-blur';

/**
 * «The section in front was asked for again»: a press on the item of the dock that is lit already brings the page to its top — people
 * at the end of a long list looked there for a way up, and nothing answered. The navigation says it (`navigateTo`), the page in
 * front hears it: `Screen` and every `Panel` scroll by themselves, a page that owns its list through `useListTop` (`@/components/list-page`), and a page that
 * has something of its own to go back to (a calendar — to today) with `useTabAgain`.
 */
const listeners = new Set<() => void>();

/** The section that stands in front, on its first page, was asked for once more. */
export function announceTabAgain(): void {
  for (const listener of [...listeners]) listener();
}

/** `onAgain` runs when the section of this screen is pressed again while the screen is in front. */
export function useTabAgain(onAgain: () => void): void {
  const inFront = useNavigationFocused();
  const latest = useRef(onAgain);
  useEffect(() => {
    latest.current = onAgain;
  });
  useEffect(() => {
    if (!inFront) return;
    const listener = () => latest.current();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [inFront]);
}

/** The ref of a `ScrollView` that comes to its top on a second press; `outer` — the ref its owner wants as well. */
export function useScrollViewTop(outer: Ref<ScrollViewInstance> | undefined): (node: ScrollViewInstance | null) => (() => void) | void {
  const own = useRef<ScrollViewInstance>(null);
  const reducedMotion = useReducedMotion();
  useTabAgain(() => own.current?.scrollTo({ y: 0, animated: !reducedMotion }));
  return useCallback(
    (node) => {
      own.current = node;
      const release = setRef(outer, node);
      return () => {
        own.current = null;
        release();
      };
    },
    [outer],
  );
}

function setRef<T>(ref: Ref<T> | undefined, node: T | null): () => void {
  if (typeof ref === 'function') {
    const cleanup = ref(node);
    return typeof cleanup === 'function' ? cleanup : () => void ref(null);
  }
  if (!ref) return () => undefined;
  ref.current = node;
  return () => {
    ref.current = null;
  };
}
