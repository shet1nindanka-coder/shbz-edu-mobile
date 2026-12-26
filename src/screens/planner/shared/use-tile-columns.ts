import { useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { FOUR_TILES_WIDTH, THREE_TILES_WIDTH } from '@/components/numbers';
import { useTheme } from '@/theme';
import { widthForText } from '@/ui';

/**
 * How many number tiles of a set stand in a row, for the `TileGrid`s of the box that gets `onLayout`. The panel of a tablet is as wide as
 * four of them; three to a row, ten numbers took four rows, and in a lying window the statement of the picked one was under the edge. The
 * sheet of a phone keeps its three.
 */
export function useTileColumns(): { columns: 3 | 4; dense: boolean; onLayout: (event: LayoutChangeEvent) => void } {
  const { tablet } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Until it is measured: the panel of nearly every tablet has the room.
  const [width, setWidth] = useState<number | null>(null);
  const four = tablet && (width === null || width >= widthForText(FOUR_TILES_WIDTH, fontScale));
  const dense = four || (width !== null && width < widthForText(THREE_TILES_WIDTH, fontScale));
  return { columns: four ? 4 : 3, dense, onLayout: (event) => setWidth(Math.round(event.nativeEvent.layout.width)) };
}
