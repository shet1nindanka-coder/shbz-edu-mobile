import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';

export type TileGridProps = {
  /** Three by default: a six-digit number with its mark fits a third of a phone sheet. Two for a narrower panel. */
  columns?: 2 | 3;
  children: ReactNode;
};

/**
 * The number tiles of one set. A full row ends exactly on the edge on which the statement and the buttons under it end, at
 * any width of the sheet or the panel; a tile of the last row is as wide as the others.
 */
export function TileGrid({ columns = 3, children }: TileGridProps) {
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {Children.map(children, (tile) => (
        <View style={[styles.cell, columns === 2 ? styles.half : styles.third]}>{tile}</View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // The gap is half and half in the cells, and the outer halves hang over the edge: shares of a row with a real `gap`
  // would need the measured width.
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space.xs, marginHorizontal: -t.space.xs / 2 },
  cell: { paddingHorizontal: t.space.xs / 2 },
  third: { width: '33.333%' },
  half: { width: '50%' },
}));
