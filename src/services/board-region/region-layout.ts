// What both drawings of a framed board area share («Сдать решение», docs/spec/95-sync-whiteboard.md A1.5): the colours of the
// site's picture (`renderWhiteboardRegionHtml`), the grid, and the layout of a condition card. Pure, no canvas:
// `tests/board-region.test.ts`. The sheet is white in both themes, so nothing here is a theme token.
import { mergeSoftWrappedLines } from '@/domain/latex-line-items';
import type { MockBoardRegionRequest } from '@/mock';

export type BoardRegionRequest = MockBoardRegionRequest;
type RegionText = BoardRegionRequest['texts'][number];

export const REGION_SHEET = '#ffffff';
/** The site's `.wb-region` grid: a little paler than the grid of the sheet on screen. */
export const REGION_GRID_LINE = '#eef1f5';
export const REGION_CARD_EDGE = '#dde3ea';
/** The text of a card is black ink whatever its item colour (the site's `.wb-card`). */
export const REGION_CARD_TEXT = '#1f2328';

const GRID_STEP = 32;
/** The item size at which a card is drawn 1:1 (`zoom: size / 16`). */
const CARD_BASE_SIZE = 16;

/** Where the grid lines of the area stand in the picture, pixels (the site's `background-position`). */
export function gridLines(request: Pick<BoardRegionRequest, 'box' | 'scale' | 'width' | 'height'>): { x: number[]; y: number[] } {
  const step = GRID_STEP * request.scale;
  const along = (origin: number, length: number): number[] => {
    const first = (((-origin * request.scale) % step) + step) % step;
    const lines: number[] = [];
    for (let at = first; at < length; at += step) lines.push(at);
    return lines;
  };
  return { x: along(request.box.minX, request.width), y: along(request.box.minY, request.height) };
}

/** The sizes of a text on the sheet, world units: the card grows with its size as a whole. */
export function textMetrics(text: RegionText): { card: boolean; padding: number; radius: number; contentWidth: number; width: number; lineHeight: number; gap: number; color: string } {
  const k = text.size / CARD_BASE_SIZE;
  if (!text.card) return { card: false, padding: 0, radius: 0, contentWidth: text.w, width: text.w, lineHeight: 1.4, gap: 0, color: text.color };
  const width = text.w * k;
  const padding = 12 * k;
  return { card: true, padding, radius: 16 * k, contentWidth: Math.max(1, width - padding * 2), width, lineHeight: 1.5, gap: 8 * k, color: REGION_CARD_TEXT };
}

/** The paragraphs of a text: a card breaks where the sheet breaks it (the statement's own rule), so what is drawn under it stays under it. */
export function textBlocks(text: RegionText): string[] {
  const blocks = text.card ? mergeSoftWrappedLines(text.text).split(/\n+/) : [text.text];
  return blocks.map((block) => block.trim()).filter((block) => block.length > 0);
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
