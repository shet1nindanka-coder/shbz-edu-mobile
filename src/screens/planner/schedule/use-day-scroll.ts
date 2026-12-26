import type { RefObject } from 'react';
import { useWindowDimensions, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DayPanelReveal } from '@/components/day-panel-reveal';
import { dayPanelScrollDelta } from '@/components/day-panel-reveal/logic';
import { useTheme } from '@/theme';
import { useDockInset, useFloatingInset, useWindowContentTop } from '@/ui';

export type DayScroll = {
  /** «Пт, 1 янв. — выше, под календарём»: the page goes back up until the day stands under the clock. */
  toDay: () => void;
  /** A link names the day, and the page may have been left anywhere: up to it as well as down. */
  showDay: () => void;
  /** The rows of a fold have come at the end of the day: down by as much as is missing, the pressed line stays in sight. */
  showRest: (from: ViewInstance | null) => void;
};

/**
 * The ways of a phone's page to the picked day that `useDayPanelReveal` does not know: it answers a tap in the month, which stands over
 * the day, and only ever goes down.
 */
export function useDayScroll({ scrollRef, dayPanelRef, reveal }: Pick<DayPanelReveal, 'scrollRef' | 'dayPanelRef' | 'reveal'>): DayScroll {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const contentTop = useWindowContentTop();
  const dockInset = useDockInset();
  const floatingInset = useFloatingInset();
  const reducedMotion = useReducedMotion();
  const top = contentTop + insets.top;
  const bottom = window.height - (dockInset > 0 ? dockInset : insets.bottom) - floatingInset;

  const toDay = () => {
    const place = placeOf(scrollRef, dayPanelRef);
    if (!place) return;
    place.panel.measureLayout(place.content, (_x, y) => place.scroll.scrollTo({ y: Math.max(0, y - insets.top - theme.space.md), animated: !reducedMotion }));
  };
  return {
    toDay,
    showDay: () => {
      const place = placeOf(scrollRef, dayPanelRef);
      if (!place) return;
      place.panel.measureInWindow((_x, y) => (y < top ? toDay() : reveal()));
    },
    showRest: (from) => {
      const place = placeOf(scrollRef, dayPanelRef);
      if (!place || !from) return;
      place.panel.measureInWindow((_x, panelTop, _width, height) =>
        from.measureInWindow((_left, fromTop) => {
          const delta = dayPanelScrollDelta({ top: fromTop, height: panelTop + height - fromTop }, { top, bottom }, theme.space.xs);
          if (delta === 0) return;
          place.panel.measureLayout(place.content, (_offset, y) => place.scroll.scrollTo({ y: contentTop + y - panelTop + delta, animated: !reducedMotion }));
        }),
      );
    },
  };
}

function placeOf(scrollRef: RefObject<ScrollViewInstance | null>, dayPanelRef: RefObject<ViewInstance | null>) {
  const scroll = scrollRef.current;
  const content = scroll?.getInnerViewRef();
  const panel = dayPanelRef.current;
  return scroll && content && panel ? { scroll, content, panel } : null;
}
