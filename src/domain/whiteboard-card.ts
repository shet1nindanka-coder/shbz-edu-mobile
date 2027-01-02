// [MOBILE] The one place that says how a condition card of the whiteboard is set (docs/spec/101-sync-contract.md R7). The site draws it with
// `LatexAnswerPreview` in a card of `zoom: size / 16`: text 14 / 28, 16 between paragraphs, 8 between the lines of one, padding 12, 560 wide. The app
// had 16 / 24, so a statement broke into other lines and what a pupil wrote right under it here lay ON it at the teacher's laptop and in the PDF.
// Everything that draws, measures or hits a card reads it from here, all at once: `BoardCardMath`, the estimate before a card is laid out
// (`estimateBoardCardHeight`), the picture of «Сдать» (`services/board-region`), the number of a frame (`board-hand-in`, `mock/rules/board-identify`).
import type { TextData } from "./whiteboard";

/** The item size at which a card is drawn 1:1. */
export const BOARD_CARD_BASE_SIZE = 16;

/** A card 1:1, board units. */
export const BOARD_CARD = {
  width: 560,
  padding: 12,
  radius: 16,
  fontSize: 14,
  lineHeight: 28,
  /** Between paragraphs (an empty line in the text). */
  blockGap: 16,
  /** Between the lines of a paragraph. */
  lineGap: 8,
  /** Labelled items «а) … б) …» stand in a row; each has this much air above and below. */
  itemGapX: 28,
  itemGapY: 12,
  itemPaddingY: 2,
} as const;

/** An average letter of the first line, in font sizes: nobody has measured the text where the number of a frame is looked for. */
const GLYPH_WIDTH = 0.6;

export type BoardCardLayout = {
  /** How much larger than 1:1 it is drawn. */
  scale: number;
  width: number;
  contentWidth: number;
  padding: number;
  radius: number;
  fontSize: number;
  lineHeight: number;
  blockGap: number;
  lineGap: number;
  itemPaddingY: number;
};

/** The sizes of a card on the sheet: it grows with its item size as a whole, the width included, so it always breaks into the same lines. */
export function boardCardLayout({ size, w = BOARD_CARD.width }: Pick<TextData, "size" | "w">): BoardCardLayout {
  const scale = size / BOARD_CARD_BASE_SIZE;
  const width = w * scale;
  const padding = BOARD_CARD.padding * scale;
  return {
    scale,
    width,
    contentWidth: Math.max(1, width - padding * 2),
    padding,
    radius: BOARD_CARD.radius * scale,
    fontSize: BOARD_CARD.fontSize * scale,
    lineHeight: BOARD_CARD.lineHeight * scale,
    blockGap: BOARD_CARD.blockGap * scale,
    lineGap: BOARD_CARD.lineGap * scale,
    itemPaddingY: BOARD_CARD.itemPaddingY * scale,
  };
}

/** The middle of the first line of a card, its number «№ 010205»: a frame shows the number only when it holds this point. */
export function boardCardLabelPoint(card: Pick<TextData, "x" | "y" | "size" | "w">, label: string): { x: number; y: number } {
  const { padding, fontSize, lineHeight } = boardCardLayout(card);
  return { x: card.x + padding + (label.length * fontSize * GLYPH_WIDTH) / 2, y: card.y + padding + lineHeight / 2 };
}
