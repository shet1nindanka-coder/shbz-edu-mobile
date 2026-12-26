import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayPanelScrollDelta } from '@/components/day-panel-reveal/logic';
import { useTheme } from '@/theme';
import { useFloatingInset, useWindowContentTop } from '@/ui';

/** The notice may come after the press: the schedule it is counted from is read once a time is there. */
const WAIT_MS = 1500;

export type NoticeReveal = {
  /** Around the notice (`BusyNotice`). */
  noticeRef: RefObject<ViewInstance | null>;
  onNoticeLayout: () => void;
  /** The time has just been picked: what is said about it is brought into sight. */
  reveal: () => void;
  /** Something else is being done now: a notice that changes because of it moves nothing. */
  settle: () => void;
};

/**
 * What the form says about the picked time — «В это время у вас: …» with «Свободно с 21:45» — whole and above the pinned button: on a
 * small phone the way out was under it. The page goes up by the smallest distance that shows it, at once with «Уменьшить движение», and
 * not at all when it is in sight. `scroller` — what the fields scroll in: the page, a tablet's panel or the list of the numbers.
 */
export function useNoticeReveal(scroller: () => ScrollViewInstance | null): NoticeReveal {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const contentTop = useWindowContentTop();
  const floating = useFloatingInset();
  const reducedMotion = useReducedMotion();
  const noticeRef = useRef<ViewInstance>(null);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);
  const find = useRef(scroller);
  useEffect(() => {
    find.current = scroller;
  });

  const top = contentTop + insets.top;
  const covered = theme.tablet ? 0 : floating;
  const margin = theme.space.md;

  const show = useCallback(() => {
    const scroll = find.current();
    const content = scroll?.getInnerViewRef();
    const notice = noticeRef.current;
    if (!scroll || !content || !notice) return;
    scroll.measureInWindow((_x, scrollTop, _width, scrollHeight) => {
      notice.measureInWindow((_left, noticeTop, _noticeWidth, height) => {
        const band = { top: Math.max(top, scrollTop), bottom: scrollTop + scrollHeight - covered };
        const delta = dayPanelScrollDelta({ top: noticeTop, height }, band, margin);
        if (delta === 0) return;
        notice.measureLayout(content, (_offsetLeft, y) => scroll.scrollTo({ y: scrollTop + y - noticeTop + delta, animated: !reducedMotion }));
      });
    });
  }, [top, covered, margin, reducedMotion]);

  const settle = useCallback(() => {
    if (waiting.current !== null) clearTimeout(waiting.current);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    waiting.current = null;
    frame.current = null;
  }, []);
  useEffect(() => settle, [settle]);

  const schedule = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      show();
    });
  }, [show]);

  return useMemo(
    () => ({
      noticeRef,
      onNoticeLayout: () => {
        if (waiting.current !== null) schedule();
      },
      reveal: () => {
        settle();
        waiting.current = setTimeout(() => {
          waiting.current = null;
        }, WAIT_MS);
        schedule();
      },
      settle,
    }),
    [schedule, settle],
  );
}
