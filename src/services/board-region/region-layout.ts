// What both drawings of a framed board area share («Сдать решение», docs/spec/95-sync-whiteboard.md A1.5): the colours of the
// site's picture (`renderWhiteboardRegionHtml`), the grid, and the layout of a condition card. Pure, no canvas:
// `tests/board-region.test.ts`. The sheet is white in both themes, so nothing here is a theme token.
import { mergeSoftWrappedLines } from '@/domain/latex-line-items';
import { boardCardLayout } from '@/domain/whiteboard-card';
import { SHEET, SHEET_CELL } from '@/domain/whiteboard-sheet';
import type { MockBoardRegionRequest } from '@/mock';

export type BoardRegionRequest = MockBoardRegionRequest;
type RegionText = BoardRegionRequest['texts'][number];

export const REGION_SHEET = '#ffffff';
/** The grid of the sheet (the site's `.wb-grid`), as on the screen. */
export const REGION_GRID_LINE = '#e3e8ef';
export const REGION_CARD_EDGE = '#dde3ea';
/** The text of a card is black ink whatever its item colour (the site's `.wb-card`). */
export const REGION_CARD_TEXT = '#1f2328';

/** A line of the old free text of a board made before 18.12.2026 (the site's `.wb-text`). */
const FREE_TEXT_LINE = 1.4;

/** Where the grid lines that meet the area stand on the sheet, board units: 5 mm from its corner, one unit wide, drawn in the world of the board. */
export function gridLines({ box }: Pick<BoardRegionRequest, 'box'>): { x: number[]; y: number[] } {
  const along = (from: number, to: number, end: number): number[] => {
    const lines: number[] = [];
    for (let at = Math.max(1, Math.ceil(from / SHEET_CELL)) * SHEET_CELL; at <= to && at < end; at += SHEET_CELL) lines.push(at);
    return lines;
  };
  return { x: along(box.minX, box.maxX, SHEET.width), y: along(box.minY, box.maxY, SHEET.height) };
}

export type RegionTextMetrics = { card: boolean; padding: number; radius: number; contentWidth: number; width: number; fontSize: number; lineHeight: number; color: string };

/** The sizes of a text on the sheet, board units. A card is set as everywhere (`whiteboard-card.ts`). */
export function textMetrics(text: RegionText): RegionTextMetrics {
  if (!text.card) {
    return { card: false, padding: 0, radius: 0, contentWidth: text.w, width: text.w, fontSize: text.size, lineHeight: text.size * FREE_TEXT_LINE, color: text.color };
  }
  const { padding, radius, contentWidth, width, fontSize, lineHeight } = boardCardLayout(text);
  return { card: true, padding, radius, contentWidth, width, fontSize, lineHeight, color: REGION_CARD_TEXT };
}

/** One paragraph line of a text and the air over it. */
export type RegionTextBlock = { text: string; gap: number };

/**
 * The lines of a text that break by themselves: a card breaks where the sheet breaks it (the statement's own rule) with the same air between, so
 * what is drawn under it stays under it.
 */
export function textBlocks(text: RegionText): RegionTextBlock[] {
  if (!text.card) return text.text.trim() ? [{ text: text.text.trim(), gap: 0 }] : [];
  const { blockGap, lineGap } = boardCardLayout(text);
  return mergeSoftWrappedLines(text.text)
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .flatMap((lines, block) => lines.map((line, index) => ({ text: line, gap: index > 0 ? lineGap : block > 0 ? blockGap : 0 })));
}

/** Breaks a block into lines no wider than `maxWidth`: at spaces, and inside a word only when it alone does not fit. */
export function wrapLines(block: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const source of block.split('\n')) {
    let line = '';
    for (const word of source.split(' ')) {
      const longer = line ? `${line} ${word}` : word;
      if (measure(longer) <= maxWidth) {
        line = longer;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const letter of word) {
        if (line && measure(line + letter) > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += letter;
      }
    }
    lines.push(line);
  }
  return lines;
}
