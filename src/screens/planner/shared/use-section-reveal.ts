import { useEffect, useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { useWindowContentTop } from '@/ui';

export type SectionReveal = {
  /** Around the part of the form that is brought to the top («Задания»). */
  sectionRef: RefObject<ViewInstance | null>;
  /** The next tree of the page opens on the section and not at its own top. */
  carry: () => void;
  /** Brings the section to the top of the page as it is. */
  show: () => void;
};

/** A list has no height for the place before its first rows are drawn: so many frames it is asked again. */
const FRAMES = 12;

/**
 * On a phone a form by hand is another tree than the same form for the AI — the list of the numbers with the fields as its header —, and
 * with a press on «Выбрать вручную» it was mounted at its top: the switch left the screen, and the numbers were a screen and a half below.
 * `tree` — which of them is drawn: after `carry` the new one stands with the section at its top as soon as it is laid out. A form that opens
 * by hand from the start opens at its top.
 */
export function useSectionReveal(scroller: () => ScrollViewInstance | null, tree: string): SectionReveal {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const covered = useWindowContentTop() + insets.top;
  const sectionRef = useRef<ViewInstance>(null);
  const carried = useRef(false);
  const frame = useRef<number | null>(null);
  const margin = theme.space.md;
  /** So close to its place it stays: the first section of a tablet's panel would only twitch. */
  const near = theme.space.lg;

  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  /** How far the section is from its place; it has been sent there. */
  const bring = (arrived: (distance: number) => void) => {
    const scroll = scroller();
    const content = scroll?.getInnerViewRef();
    const section = sectionRef.current;
    if (!scroll || !content || !section) return;
    scroll.measureInWindow((_x, scrollTop) => {
      section.measureInWindow((_left, top) => {
        // The page itself runs under the clock, a list and a panel of a tablet begin below their header.
        const distance = top - Math.max(covered, scrollTop) - margin;
        if (Math.abs(distance) > near) {
          section.measureLayout(content, (_offset, y) => scroll.scrollTo({ y: Math.max(0, scrollTop + y - top + distance), animated: false }));
        }
        arrived(distance);
      });
    });
  };

  // Never on the way: the rows a list draws anew as it goes up get their heights then, and its own correction stopped the glide half-way.
  const settle = (left: number) => {
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      bring((distance) => {
        if (Math.abs(distance) > near && left > 1) settle(left - 1);
      });
    });
  };

  useEffect(() => {
    if (!carried.current) return;
    carried.current = false;
    settle(FRAMES);
    return stop;
    // Only the change of the tree: the measures are taken when it is there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree]);

  return {
    sectionRef,
    carry: () => {
      carried.current = true;
    },
    show: () => {
      stop();
      settle(FRAMES);
    },
  };
}
