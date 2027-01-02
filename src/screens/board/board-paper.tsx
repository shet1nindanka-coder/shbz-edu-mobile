// The A4 sheet of the whiteboard without anything on it (docs/spec/101-sync-contract.md §3.2, R2, R3): the white paper on the desk, its edge, the 5 mm grid, the
// shade of the dark theme.
// Everything is drawn in points of the window at the size of the window: at 600 % the sheet is 5040 × 7128 pt, and a view or an `Svg` so large would be
// kept as a picture of its own size.
import { memo, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { WhiteboardView } from '@/domain/whiteboard';
import { SHEET, SHEET_CELL } from '@/domain/whiteboard-sheet';
import { useTheme } from '@/theme';

import { BOARD_GRID_LINE, BOARD_SHADE, BOARD_SHEET, BOARD_SHEET_EDGE } from './board-palette';

type Rect = { left: number; top: number; width: number; height: number };
type Frame = { view: WhiteboardView; width: number; height: number };

/** The sheet in the window, cut to it with `margin` round it; out of sight — nothing of it. */
export function sheetRect({ view, width, height }: Frame, margin = 0): Rect {
  const left = Math.max(-margin, view.x);
  const top = Math.max(-margin, view.y);
  const right = Math.min(width + margin, view.x + SHEET.width * view.scale);
  const bottom = Math.min(height + margin, view.y + SHEET.height * view.scale);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** So far out of the window the edge of a cut sheet is not seen. */
const OUT_OF_SIGHT = 48;
const EDGE = 1;

/** White in both themes (the dark one has `SheetShade` over it). The edge and the shadow are for the light desk; on the dark one the edge is the paper itself. */
export function SheetPaper(frame: Frame) {
  const theme = useTheme();
  const { left, top, width, height } = sheetRect(frame, OUT_OF_SIGHT);
  if (width === 0 || height === 0) return null;
  const edge = theme.dark ? 0 : EDGE;
  // In a view of its own: on Android what casts a shadow is drawn over its neighbours, and the paper would lie on what is written on it.
  return (
    <View pointerEvents="none" collapsable={false} style={StyleSheet.absoluteFill}>
      <View
        style={[
          styles.paper,
          { left: left - edge, top: top - edge, width: width + 2 * edge, height: height + 2 * edge, borderWidth: edge },
          theme.dark ? null : theme.shadows.card,
        ]}
      />
    </View>
  );
}

/** What lies on the sheet, cut by its edge. The layers inside stay as large as the window and keep its points. */
export function SheetClip({ children, ...frame }: Frame & { children: ReactNode }) {
  const { left, top, width, height } = sheetRect(frame);
  return (
    <View pointerEvents="none" style={[styles.clip, { left, top, width, height }]}>
      <View style={[styles.inside, { left: -left, top: -top, width: frame.width, height: frame.height }]}>{children}</View>
    </View>
  );
}

/**
 * The shade of the dark theme (`BOARD_SHADE`): the last thing inside `SheetClip` that is of the sheet, so the edge of the paper cuts it and a line does not
 * change its tone when it is finished. As large as the window, never as the sheet. Only this screen has it: the others see their own theme, the PDF and
 * the picture of «Сдать» are white.
 */
export function SheetShade() {
  const { dark } = useTheme();
  return dark ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade]} testID="board-sheet-shade" /> : null;
}

/** From a cell of this size on, a line is one point; smaller, a full line would turn the whole sheet grey. */
const FULL_LINE_FROM = 12;

/** A line of this width on whole pixels: between two of them it would be pale and twice as wide. */
function onPixels(at: number, width: number): number {
  const ratio = PixelRatio.get();
  return Math.round((at - width / 2) * ratio) / ratio + width / 2;
}

/** The grid as one path, only the lines in sight; `PixelRatio` is of the device and never changes. */
export function gridPath({ view, width, height }: Frame, line: number): string {
  const step = SHEET_CELL * view.scale;
  const from = (edge: number) => Math.max(1, Math.ceil(-edge / step));
  const { left, top, width: w, height: h } = sheetRect({ view, width, height });
  const lines: string[] = [];
  for (let n = from(view.x); n * SHEET_CELL < SHEET.width && view.x + n * step <= width; n += 1) lines.push(`M${onPixels(view.x + n * step, line)} ${top}v${h}`);
  for (let n = from(view.y); n * SHEET_CELL < SHEET.height && view.y + n * step <= height; n += 1) lines.push(`M${left} ${onPixels(view.y + n * step, line)}h${w}`);
  return lines.join('');
}

export const SheetGrid = memo(function SheetGrid(frame: Frame) {
  const line = SHEET_CELL * frame.view.scale >= FULL_LINE_FROM ? 1 : 1 / PixelRatio.get();
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={gridPath(frame, line)} stroke={BOARD_GRID_LINE} strokeWidth={line} fill="none" />
    </Svg>
  );
});

const styles = StyleSheet.create({
  paper: { position: 'absolute', backgroundColor: BOARD_SHEET, borderColor: BOARD_SHEET_EDGE },
  shade: { backgroundColor: BOARD_SHADE },
  clip: { position: 'absolute', overflow: 'hidden' },
  inside: { position: 'absolute' },
});
