import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { useDockInset } from '@/ui';

/** The rows are laid out in the new window before the page is moved to one of them. */
const LAID_OUT_MS = 60;

export type ChosenRow = {
  /** The row that keeps its fill on a narrow page; null — none. */
  markedId: string | null;
  /** The row `rowRef` is for: the chosen one, once the window has changed. */
  rowId: string | null;
  rowRef: RefObject<ViewInstance | null>;
  /** The next press: the fill goes. */
  unmark: () => void;
};

/**
 * A list beside its panel became a list alone, or the other way round (an iPad split in halves). Whose panel stood there is still told by
 * the fill of his row, and the row is brought into sight in both; one that is in sight moves nothing. `pickedId` — the row the person has
 * opened himself; for one that a tablet has opened by itself nothing is done. `pageRef` scrolls the narrow page, `panelRef` the list of the
 * wide one: they are two trees, and the new one always begins at its top. May be the same ref.
 */
export function useChosenRow(pickedId: string | null, pageRef: RefObject<ScrollViewInstance | null>, panelRef: RefObject<ScrollViewInstance | null>): ChosenRow {
  const { tablet } = useTheme();
  const insets = useSafeAreaInsets();
  const dockInset = useDockInset();
  const rowRef = useRef<ViewInstance>(null);
  // Counts the changes of the window since the last press; 0 — none.
  const [changes, setChanges] = useState(0);
  const [wasTablet, setWasTablet] = useState(tablet);
  if (tablet !== wasTablet) {
    setWasTablet(tablet);
    if (pickedId !== null) setChanges((current) => current + 1);
  }

  /** What of the page lies under the dock and under the status bar; a panel ends above the one and begins under the other. */
  const covered = tablet ? 0 : dockInset;
  const above = tablet ? 0 : insets.top;
  useEffect(() => {
    if (changes === 0) return;
    const timer = setTimeout(() => {
      const scroll = (tablet ? panelRef : pageRef).current;
      const content = scroll?.getInnerViewRef();
      const row = rowRef.current;
      if (!scroll || !content || !row) return;
      scroll.measureInWindow((_sx, _sy, _sw, height) =>
        row.measureLayout(content, (_left, top, _width, rowHeight) => {
          if (top + rowHeight <= height - covered) return;
          // Its neighbours stand around it: it reads as a place in the list, not as its beginning.
          scroll.scrollTo({ y: Math.max(0, top - above - (height - covered) / 3), animated: false });
        }),
      );
    }, LAID_OUT_MS);
    return () => clearTimeout(timer);
  }, [changes, tablet, pageRef, panelRef, covered, above]);

  const unmark = useCallback(() => setChanges(0), []);
  const rowId = changes > 0 ? pickedId : null;
  return { markedId: tablet ? null : rowId, rowId, rowRef, unmark };
}
