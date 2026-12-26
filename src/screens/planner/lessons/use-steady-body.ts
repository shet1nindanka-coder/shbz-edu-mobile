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
  /** Least height of the box around the body: over a footer, or alone in the sheet. */
  minHeight: (withFooter: boolean) => number;
  /** `onLayout` of the box around the footer. */
  onFooter: (event: LayoutChangeEvent) => void;
};

/**
 * The sheet of one student, on a lesson and in a homework draft, has one height from its first frame, the greatest a sheet may
 * have: the ✕, the row of numbers and the marks stand where the finger knows them, for every student, while the AI selects and
 * whatever statement comes (`steadyBodyHeight`).
 */
export function useSteadyBody(): SteadyBody {
  const theme = useTheme();
  const window = useWindowDimensions();
  const insets = useWindowInsets();
  const [footer, setFooter] = useState(0);

  // What `BottomSheet` puts around the two: the title row, the body's padding, the hairline and the padding of the footer.
  const { space, sizes } = theme;
  const bottom = Math.max(insets.bottom, space.gutter);
  const sheet = Math.round((window.height - insets.top) * SHEET_RATIO) - (GRABBER + space.md + sizes.minTouch + space.md + bottom);

  return {
    minHeight: (withFooter) =>
      withFooter ? steadyBodyHeight({ footer, limit: sheet - 2 * space.md - theme.borders.hairline }) : steadyBodyHeight({ footer: 0, limit: sheet }),
    onFooter: (event) => {
      const { height } = event.nativeEvent.layout;
      // A layout of the same height may come back a fraction of a point off.
      setFooter((current) => (Math.abs(current - height) < 0.5 ? current : height));
    },
  };
}
