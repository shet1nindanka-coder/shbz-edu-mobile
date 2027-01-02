// How high a condition card will be before the device has laid it out: it is put on free paper at once (101-sync-board §2.3), and the
// skeleton of its formulas has this height. Pure: `tests/whiteboard-card.test.ts`.
import type { TextData } from '@/domain/whiteboard';
import { BOARD_CARD, boardCardLayout } from '@/domain/whiteboard-card';

import { buildMathDocument, estimateMathHeight } from './math-html';

/** The statement alone, without the padding of the card. */
export function estimateBoardCardContentHeight({ text, size, w }: Pick<TextData, 'text' | 'size' | 'w'>): number {
  const { scale } = boardCardLayout({ size, w });
  const { contentWidth } = boardCardLayout({ size: size / scale, w });
  return estimateMathHeight(buildMathDocument(text).blocks, contentWidth, BOARD_CARD.lineHeight, BOARD_CARD.fontSize) * scale;
}

/** The whole card, board units. */
export function estimateBoardCardHeight(card: Pick<TextData, 'text' | 'size' | 'w'>): number {
  return estimateBoardCardContentHeight(card) + boardCardLayout(card).padding * 2;
}
