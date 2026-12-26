import { useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { hiddenEdges, type ScrollBox } from './scroll-edges';

/**
 * Which edges of a `ScrollView` cut its content (`hiddenEdges`): spread `handlers` on it. The component renders again
 * only when an edge starts or stops cutting, never for a scroll frame in between. `endRoom` — the empty room under the last row, which
 * may be hidden and hides nothing.
 */
export function useHiddenEdges(endRoom = 0) {
  const [edges, setEdges] = useState({ above: false, below: false });
  const box = useRef<ScrollBox>({ offset: 0, viewport: 0, content: 0 });
  const shown = useRef(edges);
  const measure = (part: Partial<ScrollBox>) => {
    box.current = { ...box.current, ...part };
    const next = hiddenEdges(box.current, endRoom);
    if (next.above === shown.current.above && next.below === shown.current.below) return;
    shown.current = next;
    setEdges(next);
  };
  return {
    ...edges,
    handlers: {
      scrollEventThrottle: 32,
      onLayout: (event: LayoutChangeEvent) => measure({ viewport: event.nativeEvent.layout.height }),
      onContentSizeChange: (_width: number, height: number) => measure({ content: height }),
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => measure({ offset: event.nativeEvent.contentOffset.y }),
    },
  };
}
