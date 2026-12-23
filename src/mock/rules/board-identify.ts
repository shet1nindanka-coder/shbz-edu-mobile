/**
 * «Сдать решение» on the mock: which number the framed area shows, and what the device layer draws of it
 * (docs/spec/95-sync-whiteboard.md A1.5). Pure functions — `tests/mock-board-submit.test.ts`.
 *
 * On the site the AI reads the number from the picture. Here it is found by the condition card inside the frame, so both
 * ways can be shown on purpose: a frame with the card names the number, a frame around the handwriting alone asks.
 */
import type { StrokeData, TextData, WhiteboardBox, WhiteboardImageData, WhiteboardItem } from "@/api/types";
import { WHITEBOARD_HIGHLIGHTER_OPACITY, strokePath } from "@/domain/whiteboard";
import { whiteboardRegionLayout } from "@/domain/whiteboard-region";
import { straightPath } from "@/domain/whiteboard-select";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n/format";

import type { MockBoardRegionRequest } from "./board";

/** Width of a condition card without its own one, world units (the site's `text.w ?? 560`). */
const CARD_WIDTH = 560;
/** The item size at which a card is drawn 1:1 (`zoom: size / 16`) and its padding at that size. */
const CARD_BASE_SIZE = 16;
const CARD_PADDING = 12;
/** An average glyph of the label, in font sizes — the estimate of the site's `itemBounds`. */
const GLYPH_WIDTH = 0.6;

/** The first line of a condition card, «№ 010205»: null for anything else. */
function cardLabel(item: WhiteboardItem): string | null {
  if (item.kind !== "TEXT") return null;
  const data = item.data as TextData;
  return data.card ? (data.text.split("\n", 1)[0] ?? "").trim() : null;
}

/** The middle of the label: the number is readable in the picture only when the frame holds it. */
function labelInside(item: WhiteboardItem, label: string, box: WhiteboardBox): boolean {
  const { x, y, size } = item.data as TextData;
  const padding = CARD_PADDING * (size / CARD_BASE_SIZE);
  const centreX = x + padding + (label.length * size * GLYPH_WIDTH) / 2;
  const centreY = y + padding + size * 0.75;
  return centreX >= box.minX && centreX <= box.maxX && centreY >= box.minY && centreY <= box.maxY;
}

/**
 * The number of the framed area: the ONE candidate whose condition card is in the frame (a card is put in the language of
 * the leader, so both signs count). No card or the cards of two numbers — null, the student picks the number himself.
 */
export function identifyBoardNumber(items: readonly WhiteboardItem[], box: WhiteboardBox, candidates: readonly { id: string; number: string }[]): string | null {
  const signs = [getDictionary("ru").common.numberSign, getDictionary("en").common.numberSign];
  const inside = new Set(
    items.flatMap((item) => {
      const label = cardLabel(item);
      return label !== null && labelInside(item, label, box) ? [label] : [];
    }),
  );
  const found = candidates.filter((candidate) => signs.some((sign) => inside.has(format(sign, { n: candidate.number }))));
  return found.length === 1 ? found[0]!.id : null;
}

/**
 * Everything the device layer draws of the area, in the order of the sheet: pictures, texts, lines — each by `createdAt`.
 * `imageUri` answers null for a picture that cannot be read: it is left out, as on the site.
 */
export function boardRegionRequest(items: readonly WhiteboardItem[], box: WhiteboardBox, imageUri: (itemId: string) => string | null): MockBoardRegionRequest {
  const ordered = [...items].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  return {
    ...whiteboardRegionLayout(box),
    box,
    images: ordered.flatMap((item) => {
      const uri = item.kind === "IMAGE" ? imageUri(item.id) : null;
      if (uri === null) return [];
      const { x, y, w, h } = item.data as WhiteboardImageData;
      return [{ uri, x, y, w, h }];
    }),
    texts: ordered.flatMap((item) => {
      if (item.kind !== "TEXT") return [];
      const { text, x, y, w, size, color, card } = item.data as TextData;
      return [{ text, x, y, w: w ?? CARD_WIDTH, size, color, card: card === true }];
    }),
    strokes: ordered.flatMap((item) => {
      if (item.kind !== "STROKE") return [];
      const stroke = item.data as StrokeData;
      const d = stroke.straight ? straightPath(stroke.points, stroke.arrow, stroke.width) : strokePath(stroke.points);
      return d ? [{ d, color: stroke.color, width: stroke.width, opacity: stroke.tool === "highlighter" ? WHITEBOARD_HIGHLIGHTER_OPACITY : 1 }] : [];
    }),
  };
}
