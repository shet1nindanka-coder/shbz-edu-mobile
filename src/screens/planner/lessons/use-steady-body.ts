import { useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/theme';
import { useWindowInsets } from '@/ui';

import { steadyBodyHeight } from './board-logic';

/** The share of the window `BottomSheet` takes at most (`maxHeightRatio`). */
const SHEET_RATIO = 0.88;
/** The grabber over the title row of a sheet: 8 + 4, and 4 under the row. */
const GRABBER = 16;

export type SteadyBody = {
  /** Of the box around the body. */
  minHeight: number;
  /** `onLayout` of the body itself, inside that box: its own height, without the added room. */
  onBody: (event: LayoutChangeEvent) => void;
  /** `onLayout` of the box around the footer. */
  onFooter: (event: LayoutChangeEvent) => void;
  /** The sheet has left the screen: the next one starts from its own height. */
  reset: () => void;
};

const heightOf = (event: LayoutChangeEvent) => event.nativeEvent.layout.height;

/**
 * Keeps the sheet of a student as high as it has been since it was opened: the teacher marks one number after another, and
 * the row of numbers stays where the finger knows it. The sheet may grow, it does not shrink (`steadyBodyHeight`).
 */
export function useSteadyBody(): SteadyBody {
  const theme = useTheme();
  const window = useWindowDimensions();
  const insets = useWindowInsets();
  const [size, setSize] = useState({ body: 0, footer: 0, tallest: 0 });

  const measured = (part: 'body' | 'footer') => (event: LayoutChangeEvent) => {
    const height = heightOf(event);
    setSize((current) => {
      // A layout of the same height may come back a fraction of a point off.
      if (Math.abs(current[part] - height) < 0.5) return current;
      const next = { ...current, [part]: height };
      return { ...next, tallest: Math.max(next.tallest, next.body + next.footer) };
    });
  };

  // What `BottomSheet` puts around the two: the title row, the body's padding, the hairline and the padding of the footer.
  const { space, sizes } = theme;
  const chrome =
    GRABBER + space.md + sizes.minTouch + space.md + (size.footer > 0 ? space.md + space.md + theme.borders.hairline : 0) + Math.max(insets.bottom, space.gutter);
  const limit = Math.round((window.height - insets.top) * SHEET_RATIO) - chrome;

  return {
    minHeight: size.tallest > 0 ? steadyBodyHeight({ tallest: size.tallest, footer: size.footer, limit }) : 0,
    onBody: measured('body'),
    onFooter: measured('footer'),
    reset: () => setSize({ body: 0, footer: 0, tallest: 0 }),
  };
}
