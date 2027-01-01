import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { useWindowDimensions, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { BOTTOM_FADE, useDockInset, useFloatingInset, useWindowContentTop, widthForText } from '@/ui';

import { DAY_HEAD_SHOWN, dayPanelScrollDelta, panelBand, type VisibleBand } from './logic';

/** A picked day changes the panel's height: a layout that comes this soon after the press still moves the page. */
const SETTLE_MS = 400;

export type DayPanelReveal = {
  /** For the `Screen` or, with `inPanel`, the `Panel` the calendar stands in (`scrollRef`). */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** For the `MonthCalendar`. */
  dayPanelRef: RefObject<ViewInstance | null>;
  onDayPanelLayout: () => void;
  /** Call it when a day is chosen by a tap (or by «Ближайшее — …»), next to the state change. */
  reveal: () => void;
};

/**
 * «A tap on a day brings its panel into view» (the site's `revealDayPanel`, 95-sync-student §2.6 item 5,
 * 95-sync-lessons §2.8.3). On a phone the panel lies under the grid, past the edge, and a tap looked as if nothing
 * had happened: the page scrolls by the smallest distance that shows the head of the day and its first row above the dock
 * (`DAY_HEAD_SHOWN`) — not the whole day: the month has to stay under the finger that goes from day to day (round 9). Nothing moves
 * when they are visible already, and nothing animates with «Уменьшить движение». `inPanel` — on a tablet the calendar stands in a
 * panel that scrolls itself: on an iPad on its side the month leaves the day two rows and a half, what counts there is what
 * the panel shows, not the window, and the day is shown whole (round 6).
 */
export function useDayPanelReveal({ inPanel = false }: { inPanel?: boolean } = {}): DayPanelReveal {
  const theme = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const contentTop = useWindowContentTop();
  const dockInset = useDockInset();
  const floatingInset = useFloatingInset();
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const dayPanelRef = useRef<ViewInstance>(null);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);

  const top = contentTop + insets.top;
  const bottom = window.height - (dockInset > 0 ? dockInset : insets.bottom) - floatingInset;
  const margin = theme.space.xs;
  const atMost = inPanel ? Infinity : widthForText(DAY_HEAD_SHOWN, window.fontScale);

  const scrollToPanel = useCallback(() => {
    const scroll = scrollRef.current;
    const panel = dayPanelRef.current;
    const content = scroll?.getInnerViewRef();
    if (!scroll || !panel || !content) return;
    const show = (scrollerTop: number, band: VisibleBand) =>
      panel.measureInWindow((_x, panelTop, _width, height) => {
        const delta = dayPanelScrollDelta({ top: panelTop, height: Math.min(height, atMost) }, band, margin);
        if (delta === 0) return;
        // The scroller's own offset: where the panel lies in the content against where it is seen.
        panel.measureLayout(content, (_left, y) => scroll.scrollTo({ y: scrollerTop + y - panelTop + delta, animated: !reducedMotion }));
      });
    if (inPanel) scroll.getNativeScrollRef()?.measureInWindow((_x, scrollerTop, _width, height) => show(scrollerTop, panelBand({ top: scrollerTop, height }, BOTTOM_FADE / 2)));
    else show(contentTop, { top, bottom });
  }, [inPanel, atMost, top, bottom, margin, contentTop, reducedMotion]);

  const stopWaiting = useCallback(() => {
    if (waiting.current !== null) clearTimeout(waiting.current);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    waiting.current = null;
    frame.current = null;
  }, []);
  useEffect(() => stopWaiting, [stopWaiting]);

  const schedule = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      scrollToPanel();
    });
  }, [scrollToPanel]);

  return useMemo(
    () => ({
      scrollRef,
      dayPanelRef,
      reveal: () => {
        stopWaiting();
        waiting.current = setTimeout(() => {
          waiting.current = null;
        }, SETTLE_MS);
        schedule();
      },
      onDayPanelLayout: () => {
        if (waiting.current !== null) schedule();
      },
    }),
    [schedule, stopWaiting],
  );
}
