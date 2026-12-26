import type { RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

/**
 * Brings a part of a page to its top: a line that names something further down (or up) leads to it by a press. `underStatusBar` —
 * the page itself scrolls and runs under the clock; a tablet panel begins below it.
 */
export function useScrollTo(scrollRef: RefObject<ScrollViewInstance | null>, { underStatusBar }: { underStatusBar: boolean }): (target: ViewInstance | null) => void {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const margin = theme.space.md + (underStatusBar ? insets.top : 0);
  return (target) => {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    if (!scroll || !content || !target) return;
    target.measureLayout(content, (_x, y) => scroll.scrollTo({ y: Math.max(0, y - margin), animated: !reducedMotion }));
  };
}
