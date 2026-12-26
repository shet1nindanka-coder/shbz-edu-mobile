import { useCallback, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';

import { createPicturePlace, placeAt, placeOffset, type PicturePlaceStore } from './picture-place';

/** A scroll event of these sizes is of the window as it is now, not the clamp of one that is being drawn anew. */
const SAME_SIZE = 1;

/**
 * Where a tall picture stands while its window changes: the pane becomes wider or narrower, or — a tablet split in two — is another one
 * altogether. What was in the middle is in the middle again (a sheet of theory went back to its beginning, Илья, Кирилл). `kept` belongs
 * to the page; without it a turn alone is survived.
 */
export function usePicturePlace(fileId: string, kept?: PicturePlaceStore) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [own] = useState(createPicturePlace);
  const store = kept ?? own;
  const size = useRef({ pane: 0, content: 0 });
  /** Where the picture was put by this hook: that is not a place he has gone to. At an end of the picture it is not even the one that is kept. */
  const put = useRef<number | null>(null);

  const restore = useCallback(() => {
    const { pane, content } = size.current;
    const place = store.read();
    if (pane === 0 || content === 0 || place?.fileId !== fileId) return;
    put.current = placeOffset(place, { pane, content });
    scrollRef.current?.scrollTo({ y: put.current, animated: false });
  }, [fileId, store]);

  return {
    scrollRef,
    onLayout: (event: LayoutChangeEvent) => {
      size.current = { ...size.current, pane: event.nativeEvent.layout.height };
      restore();
    },
    onContentSizeChange: (_width: number, content: number) => {
      size.current = { ...size.current, content };
      restore();
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const { pane, content } = size.current;
      if (Math.abs(contentSize.height - content) > SAME_SIZE || Math.abs(layoutMeasurement.height - pane) > SAME_SIZE) return;
      if (put.current !== null && Math.abs(contentOffset.y - put.current) <= SAME_SIZE) return;
      put.current = null;
      store.write(placeAt(fileId, contentOffset.y, { pane, content }));
    },
  };
}
