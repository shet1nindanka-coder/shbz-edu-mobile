import { Children, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { DenseTiles } from '@/ui';

export type TileGridProps = {
  /**
   * Three by default: a six-digit number with its mark fits a third of a phone sheet. Two for a narrower panel; four where the grid
   * is at least `widthForText(FOUR_TILES_WIDTH, fontScale)` wide, or the numbers are shorter.
   */
  columns?: 2 | 3 | 4;
  /** Three in a grid narrower than `THREE_TILES_WIDTH`: no air inside the tiles, or a six-digit number beside its mark is cut («✓ 010…»). */
  dense?: boolean;
  children: ReactNode;
};

/** Four six-digit numbers with their marks, whole, need this much: a card of a phone of 390, a bare page of one of 360. */
export const FOUR_TILES_WIDTH = 318;
/** … and three of them with the usual air inside. The preview beside a list of an upright iPad has 254. */
export const THREE_TILES_WIDTH = 286;

/**
 * The number tiles of one set. A full row ends exactly on the edge on which the statement and the buttons under it end, at
 * any width of the sheet or the panel; a tile of the last row is as wide as the others.
 */
export function TileGrid({ columns = 3, dense = columns === 4, children }: TileGridProps) {
  const styles = useStyles();
  const grid = (
    <View style={styles.grid}>
      {Children.map(children, (tile) => (
        <View style={[styles.cell, columns === 2 ? styles.half : columns === 4 ? styles.quarter : styles.third]}>{tile}</View>
      ))}
    </View>
  );
  return dense ? <DenseTiles>{grid}</DenseTiles> : grid;
}

/** How many cells of at least `least` stand in a row `width` wide, and how wide each of them is then. Pure. */
export function fittedCells(width: number, least: number, gap: number): { columns: number; cell: number } {
  const columns = Math.max(1, Math.floor((width + gap) / (least + gap)));
  // Rounded down: a hundredth too much would send the last one to the next row.
  return { columns, cell: Math.floor(((width - gap * (columns - 1)) / columns) * 100) / 100 };
}

/**
 * … and as many as fit in a row, each at least `least` wide: the map of a homework in a panel of a tablet, up to ten to a row. Tiles that grew to fill their
 * own row stood wider in the last one than in the others, and a lonely one looked like a button (Даша, round 9).
 */
export function FittedGrid({ least, children }: { least: number; children: ReactNode }) {
  const styles = useStyles();
  const theme = useTheme();
  const gap = theme.space.sm;
  const [width, setWidth] = useState(0);
  const { cell } = fittedCells(width, least, gap);
  return (
    <View style={styles.fitted} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      {Children.map(children, (tile) => (
        <View style={{ width: width > 0 ? cell : least }}>{tile}</View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fitted: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // The gap is half and half in the cells, and the outer halves hang over the edge: shares of a row with a real `gap`
  // would need the measured width.
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space.xs, marginHorizontal: -t.space.xs / 2 },
  cell: { paddingHorizontal: t.space.xs / 2 },
  third: { width: '33.333%' },
  half: { width: '50%' },
  quarter: { width: '25%' },
}));
