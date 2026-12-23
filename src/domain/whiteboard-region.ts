// A framed area of the lesson whiteboard («Сдать решение») and its printed pages: the pure half of the site's
// `lib/whiteboard-print-html.ts` and `lib/whiteboard-archive.ts` (docs/spec/95-sync-whiteboard.md §3.4). The site draws the
// picture and the PDF from HTML in its own Chromium; here only the rules are ported: the size of the picture, what gets
// into it, which pages are printed and how the file is called.
import { mskDayKey } from "./moscow-time";
import { itemBounds, type Box, type WhiteboardItem } from "./whiteboard";
import { boxesIntersect } from "./whiteboard-select";

/** The long side of the picture never exceeds this (the site's constant). */
export const WHITEBOARD_REGION_MAX_SIDE = 1600;
const REGION_MAX_SCALE = 2;

/** Size of the picture of an area: small ones are enlarged up to ×2, large ones shrink to 1600 on the long side. */
export function whiteboardRegionLayout(box: Box) {
  const width = Math.max(1, box.maxX - box.minX);
  const height = Math.max(1, box.maxY - box.minY);
  const scale = Math.min(REGION_MAX_SCALE, WHITEBOARD_REGION_MAX_SIDE / Math.max(width, height));

  return { scale, width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Pages with something on them, in order. Empty pages do not get into the PDF. */
export function whiteboardPrintPages(items: readonly WhiteboardItem[]): number[] {
  return Array.from(new Set(items.map((item) => item.page))).sort((a, b) => a - b);
}

/**
 * [MOBILE] The filter of the site's `renderRegion`: the items of the page the frame touches. The real size of a text is not
 * known without a layout, so every text of the page goes along and the frame cuts the rest off; `"empty"` when nothing
 * meets the frame.
 */
export function whiteboardRegionItems(items: readonly WhiteboardItem[], page: number, box: Box): WhiteboardItem[] | "empty" {
  const onPage = items.filter((item) => item.page === page);

  if (!onPage.some((item) => boxesIntersect(itemBounds(item), box))) {
    return "empty";
  }

  return onPage.filter((item) => item.kind === "TEXT" || boxesIntersect(itemBounds(item), box));
}

/** [MOBILE] The site's file name of the PDF: the Moscow day of the lesson, «Доска занятия 2026-12-21.pdf» (Russian only). */
export function whiteboardPdfFileName(startsAt: string | null): string {
  return startsAt ? `Доска занятия ${mskDayKey(startsAt)}.pdf` : "Доска занятия.pdf";
}
