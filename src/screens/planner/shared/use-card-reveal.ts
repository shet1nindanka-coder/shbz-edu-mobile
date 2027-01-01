import { useEffect, useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '@/theme';

import { leastScroll } from './least-scroll';

export type CardReveal = {
  /** A number is shown: a tile is pressed (`now`), or the sheet opens on it — then it is measured once the sheet stands. */
  ask: (when: 'now' | 'opening') => void;
  cardRef: RefObject<ViewInstance | null>;
  /** What of the card has to be seen with its number: the statement — of a number that is opened for its solution, that (`BoardItemCard`). */
  shownRef: RefObject<ViewInstance | null>;
  /** `onLayout` of it: a new card has a new one, and a formula gives it its height later. */
  onShownLayout: () => void;
};

/** A formula that comes later than this no longer moves the page. */
const SETTLES_MS = 1000;
/** Over the time a sheet slides in: on its way every measure of the window is another one. */
const STANDS_MARGIN_MS = 60;
/** A layout may come back a fraction of a point off. */
const NEAR = 2;

/**
 * Nine numbers of six digits left forty points of a small phone for the card: «Решите уравнение», and then the marks. The tiles keep their
 * place and their order; the body comes up by the least distance that shows the number with its whole statement (`leastScroll`), and once
 * more when the statement grows within the first second and the teacher has not scrolled by himself meanwhile. Of a number that waits for a mark
 * only the solution has to be seen: it stands over the statement, and to show both the sheet of a phone had opened with «была · в классе с 16:08»
 * and the first tiles under its head (Анна, round 10).
 */
export function useCardReveal({ scrollRef, coveredTop, coveredBottom }: { scrollRef: RefObject<ScrollViewInstance | null>; coveredTop: number; coveredBottom: number }): CardReveal {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const cardRef = useRef<ViewInstance>(null);
  const shownRef = useRef<ViewInstance>(null);
  /** `from`…`to` — where the body stood and where it has been sent: anywhere else it was the teacher's own hand. */
  const asked = useRef<{ stands: number; until: number | null; from: number | null; to: number | null } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const edge = theme.space.sm;

  const look = () => {
    const wanted = asked.current;
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef();
    const card = cardRef.current;
    const shown = shownRef.current;
    if (!wanted || !scroll || !content || !card || !shown) return;
    scroll.measureInWindow((_sx, scrollY, _sw, scrollHeight) => {
      card.measureInWindow((_cx, cardY) => {
        shown.measureInWindow((_x, y, _w, height) => {
          card.measureLayout(content, (_left, inContent) => {
            if (asked.current !== wanted) return;
            const at = scrollY - (cardY - inContent);
            const [from, to] = [wanted.from ?? at, wanted.to ?? at];
            if (at < Math.min(from, to) - NEAR || at > Math.max(from, to) + NEAR) {
              asked.current = null;
              return;
            }
            const by = leastScroll({ top: scrollY + coveredTop + edge, bottom: scrollY + scrollHeight - coveredBottom - edge, cardTop: cardY, shownEnd: y + height });
            if (Math.abs(by) < 1) return;
            asked.current = { ...wanted, from: at, to: Math.max(0, at + by) };
            scroll.scrollTo({ y: Math.max(0, at + by), animated: !reducedMotion });
          });
        });
      });
    });
  };

  const onShownLayout = () => {
    const wanted = asked.current;
    if (!wanted) return;
    const now = Date.now();
    wanted.until ??= Math.max(now, wanted.stands) + SETTLES_MS;
    if (now > wanted.until) {
      asked.current = null;
      return;
    }
    clearTimeout(timer.current);
    if (now >= wanted.stands) look();
    else timer.current = setTimeout(look, wanted.stands - now);
  };

  return {
    ask: (when) => {
      clearTimeout(timer.current);
      asked.current = { stands: Date.now() + (when === 'opening' ? theme.motion.duration.sheetIn + STANDS_MARGIN_MS : 0), until: null, from: null, to: null };
    },
    cardRef,
    shownRef,
    onShownLayout,
  };
}
