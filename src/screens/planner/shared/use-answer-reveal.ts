import { useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { answerScroll } from './least-scroll';

export type AnswerReveal = {
  /** The panel of the rows. */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** Around the row that is open beside the list. */
  rowRef: RefObject<ViewInstance | null>;
  /** Around the answer, the last child of the list. */
  answerRef: RefObject<ViewInstance | null>;
  onAnswerLayout: () => void;
};

/**
 * «ДЗ выдано: Артём» under the last row of a tablet's list: no row moves when it comes and goes, and where the list is longer than its
 * panel it goes up by the least distance that shows the answer (`answerScroll`). Each answer is measured once, as it comes.
 */
export function useAnswerReveal(answer: unknown): AnswerReveal {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const rowRef = useRef<ViewInstance>(null);
  const answerRef = useRef<ViewInstance>(null);
  const shown = useRef<unknown>(null);
  const edge = theme.space.sm;

  const onAnswerLayout = () => {
    if (shown.current === answer) return;
    shown.current = answer;
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    const line = answerRef.current;
    const row = rowRef.current;
    if (!scroll || !content || !line || !row) return;
    scroll.measureInWindow((_sx, scrollTop, _sw, scrollHeight) => {
      row.measureInWindow((_rx, rowTop, _rw, rowHeight) => {
        line.measureInWindow((_x, top, _w, height) => {
          const by = answerScroll({ top: scrollTop, bottom: scrollTop + scrollHeight, rowTop, rowBottom: rowTop + rowHeight, answerEnd: top + height + edge });
          if (by < 1) return;
          line.measureLayout(content, (_left, y) => scroll.scrollTo({ y: scrollTop + y - top + by, animated: !reducedMotion }));
        });
      });
    });
  };

  return { scrollRef, rowRef, answerRef, onAnswerLayout };
}
