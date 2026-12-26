import { useEffect, useRef, type RefObject } from 'react';
import { Dimensions, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { useTheme } from '@/theme';

import { schedulePlaceOf, type SchedulePart, type SchedulePlace, type ScheduleScroller } from './kept-place';

export type KeptPlaceInput = {
  /** What scrolls now, in the order it is asked (`schedulePlaceOf`), with the parts that lie in it. */
  scrollers: readonly { scrollRef: RefObject<ScrollViewInstance | null>; parts: Partial<Record<SchedulePart, RefObject<ViewInstance | null>>> }[];
  /** A day has been picked, or something unfolded in it. */
  dayTouched: boolean;
  /** The other layout has been drawn: leads there once. Not called for the top: it stands there already. */
  onRestore: (part: SchedulePart) => void;
};

/**
 * A tablet that is split in two draws «Расписание» anew, as one page or as two panels, and it began from its top (Саша, Илья): where he was
 * is read while the old one still stands — `Dimensions` tells its listeners before React draws — and the new one is led to it.
 */
export function useKeptPlace(input: KeptPlaceInput): void {
  const { tablet } = useTheme();
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  const place = useRef<SchedulePlace>('top');
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', () => {
      const { scrollers, dayTouched } = latest.current;
      place.current = schedulePlaceOf(scrollers.flatMap(({ scrollRef, parts }) => readScroller(scrollRef.current, parts)), dayTouched);
    });
    return () => subscription.remove();
  }, []);
  const drawn = useRef(tablet);
  useEffect(() => {
    if (drawn.current === tablet) return;
    drawn.current = tablet;
    const part = place.current;
    if (part === 'top') return;
    // The new layout is measured in the frame after it.
    const frame = requestAnimationFrame(() => latest.current.onRestore(part));
    return () => cancelAnimationFrame(frame);
  }, [tablet]);
}

/** Read at once, not through a callback: the next moment this layout is gone. A test renderer has nodes without a size. */
function readScroller(scroll: ScrollViewInstance | null, parts: KeptPlaceInput['scrollers'][number]['parts']): ScheduleScroller[] {
  const box = rectOf(scroll);
  const content = rectOf(scroll?.getInnerViewRef() ?? null);
  if (!box || !content) return [];
  return [
    {
      top: box.top,
      height: box.height,
      scrolled: box.top - content.top,
      parts: (Object.keys(parts) as SchedulePart[]).flatMap((part) => {
        const rect = rectOf(parts[part]?.current ?? null);
        return rect ? [{ part, top: rect.top }] : [];
      }),
    },
  ];
}

function rectOf(node: ViewInstance | ScrollViewInstance | null): { top: number; height: number } | null {
  return node?.getBoundingClientRect?.() ?? null;
}
