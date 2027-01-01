import { useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import type { CoveredBy } from './logic';

/**
 * Brings a part of a page to its top: a line that names something further down (or up) leads to it by a press; `top` — the whole
 * page back to its beginning. `underStatusBar` — the page itself scrolls and runs under the clock; a tablet panel begins below it.
 */
export function useScrollTo(scrollRef: RefObject<ScrollViewInstance | null>, { underStatusBar }: { underStatusBar: boolean }): (target: ViewInstance | 'top' | null) => void {
  const margin = useTopMargin(underStatusBar);
  const reducedMotion = useReducedMotion();
  return (target) => {
    if (target === 'top') {
      scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
      return;
    }
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    if (!scroll || !content || !target) return;
    target.measureLayout(content, (_x, y) => scroll.scrollTo({ y: Math.max(0, y - margin), animated: !reducedMotion }));
  };
}

/** Where a part brought to the top of the page stands: under the clock on a phone. */
function useTopMargin(underStatusBar: boolean): number {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return theme.space.md + (underStatusBar ? insets.top : 0);
}

/**
 * For a press that changes something lower on the page: when `part` ends below the edge of what is seen, `over` — the control
 * that was pressed, with its card — goes to the top of the page, and both are in sight. The page only ever goes further down, and
 * once `over` is at the top it stays: the control does not move under the finger a second time. `covered` — how much of the
 * scroller's lower end lies under the dock.
 */
export function useShowUnder(
  scrollRef: RefObject<ScrollViewInstance | null>,
  { underStatusBar }: { underStatusBar: boolean },
): (part: ViewInstance | null, over: ViewInstance | null, covered: number) => void {
  const margin = useTopMargin(underStatusBar);
  const scrollTo = useScrollTo(scrollRef, { underStatusBar });
  return (part, over, covered) => {
    const scroll = scrollRef.current;
    if (!scroll || !part || !over) return;
    part.measureInWindow((_px, partY, _pw, partHeight) =>
      scroll.measureInWindow((_sx, pageY, _sw, pageHeight) => {
        if (partHeight === 0 || partY + partHeight <= pageY + pageHeight - covered) return;
        over.measureInWindow((_ox, overY) => {
          if (overY > pageY + margin + 1) scrollTo(over);
        });
      }),
    );
  };
}

/**
 * For a press on a line that is about something higher on the page: when the beginning of `part` has gone over the upper edge, `over` — the card that
 * leads to it — comes to the top of the page. In sight already, nothing moves.
 */
export function useBackIntoSight(
  scrollRef: RefObject<ScrollViewInstance | null>,
  { underStatusBar }: { underStatusBar: boolean },
): (part: ViewInstance | null, over: ViewInstance | null) => void {
  const margin = useTopMargin(underStatusBar);
  const scrollTo = useScrollTo(scrollRef, { underStatusBar });
  return (part, over) => {
    const scroll = scrollRef.current;
    if (!scroll || !part || !over) return;
    part.measureInWindow((_px, partY, _pw, partHeight) =>
      scroll.measureInWindow((_sx, pageY) => {
        if (partHeight > 0 && partY < pageY + margin) scrollTo(over);
      }),
    );
  };
}

/**
 * For a page that opens on something in particular: when `part` ends below the edge of what is seen, the page goes down by as much as
 * is missing, and by `gap` more — never past `over`, the card that leads to it. What stands above scrolls away first: it is read first.
 * `covered` may ask where `part` stands: a window of a call covers the page from its own upper edge on, if it lies on the part at all.
 * `onMove` hears from where to where the page has gone (`usePutBack`).
 */
export function useBringIntoSight(
  scrollRef: RefObject<ScrollViewInstance | null>,
  { underStatusBar }: { underStatusBar: boolean },
): (part: ViewInstance | null, over: ViewInstance | null, covered: number | CoveredBy, onMove?: (from: number, to: number) => void) => void {
  const theme = useTheme();
  const margin = useTopMargin(underStatusBar);
  const reducedMotion = useReducedMotion();
  const gap = theme.space.md;
  return (part, over, covered, onMove) => {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    if (!scroll || !content || !part || !over) return;
    // The places inside the page do not change while it scrolls: two of these at once — the card and then its formula — would each add
    // the same way to where the other has just brought the page.
    part.measureLayout(content, (_px, partTop, _pw, partHeight) =>
      over.measureLayout(content, (_ox, overTop) =>
        scroll.measureInWindow((_sx, pageY, _sw, pageHeight) =>
          content.measureInWindow((_cx, contentY) => {
            const at = pageY - contentY;
            const partEnd = partTop + partHeight;
            const hidden = typeof covered === 'number' ? covered : covered({ top: contentY + partTop, bottom: contentY + partEnd }, pageY + pageHeight);
            const room = pageHeight - hidden;
            if (partHeight === 0 || partEnd <= at + room) return;
            const to = Math.max(0, Math.min(partEnd - room + gap, overTop - margin));
            if (to <= at) return;
            onMove?.(at, to);
            scroll.scrollTo({ y: to, animated: !reducedMotion });
          }),
        ),
      ),
    );
  };
}

/** The place is told in whole points here and there: closer than this it is the same one. */
const SAME_PLACE = 2;

/**
 * For a page that went up by itself to free a button from the window of a call: once the window has gone, the page goes back to where it
 * was — it stayed with its header cut in half (Даша, round 8). `moved` — it has just gone from here to there; `putBack` — nothing covers it
 * any more. Whoever has scrolled it since keeps it where he has brought it.
 */
export function usePutBack(scrollRef: RefObject<ScrollViewInstance | null>): { moved: (from: number, to: number) => void; putBack: () => void } {
  const reducedMotion = useReducedMotion();
  const lifted = useRef<{ from: number; to: number } | null>(null);
  return {
    moved: (from, to) => {
      const before = lifted.current;
      lifted.current = { from: before && Math.abs(before.to - from) <= SAME_PLACE ? before.from : from, to };
    },
    putBack: () => {
      const known = lifted.current;
      const scroll = scrollRef.current;
      const content = scroll?.getInnerViewRef();
      if (!known || !scroll || !content) return;
      scroll.measureInWindow((_sx, pageY, _sw, pageHeight) =>
        content.measureInWindow((_cx, contentY, _cw, contentHeight) => {
          if (pageHeight === 0) return;
          lifted.current = null;
          const at = pageY - contentY;
          // The room the page kept for the window has gone with it, and a page scrolled to its end has come back by itself.
          const end = Math.max(0, contentHeight - pageHeight);
          if (Math.abs(at - known.to) <= SAME_PLACE || (end < known.to && Math.abs(at - end) <= SAME_PLACE)) scroll.scrollTo({ y: known.from, animated: !reducedMotion });
        }),
      );
    },
  };
}

/**
 * For a part that comes in over what the student is busy with: the page moves on by its height at once, and the field he is typing
 * in stays under his eye, above the keyboard. `gap` — between the parts of the page.
 */
export function stayUnder(scroll: ScrollViewInstance | null, added: ViewInstance | null, gap: number): void {
  const content = scroll?.getInnerViewRef();
  if (!scroll || !content || !added) return;
  scroll.measureInWindow((_sx, pageY) =>
    content.measureInWindow((_cx, contentY) =>
      added.measureInWindow((_ax, _ay, _aw, height) => scroll.scrollTo({ y: pageY - contentY + height + gap, animated: false })),
    ),
  );
}
