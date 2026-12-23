// The framed area of «Сдать решение» and the printed pages (95-sync-whiteboard §3.4, §6): the parts of the site's
// `tests/lesson-board-submit.test.ts` and `tests/whiteboard-print-html.test.ts` that are about the rules, plus the mobile
// helpers (what the frame holds, the file name). The rules that live in `lib/whiteboard.ts` are in `whiteboard.test.ts`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import type { WhiteboardItem } from "../src/domain/whiteboard";
import { whiteboardPdfFileName, whiteboardPrintPages, whiteboardRegionItems, whiteboardRegionLayout } from "../src/domain/whiteboard-region";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 18, 15, minute)).toISOString();

const stroke = (id: string, page: number, points = [10, 10, 60, 40, 90, 20]): WhiteboardItem => ({
  id,
  page,
  kind: "STROKE",
  authorId: null,
  createdAt: at(0),
  data: { tool: "pen", color: "#112233", width: 3, points },
});

const card = (id: string, page: number, x = 20, y = 30): WhiteboardItem => ({
  id,
  page,
  kind: "TEXT",
  authorId: null,
  createdAt: at(1),
  data: { x, y, text: "№ 5", color: "#1f2328", size: 16, card: true, w: 560 },
});

test("whiteboardRegionLayout: мелкое увеличивается до ×2, крупное ужимается до 1600 по длинной стороне", () => {
  assert.deepEqual(whiteboardRegionLayout({ minX: 100, minY: 50, maxX: 300, maxY: 150 }), { scale: 2, width: 400, height: 200 });
  const big = whiteboardRegionLayout({ minX: 0, minY: 0, maxX: 4000, maxY: 1000 });
  assert.equal(big.width, 1600);
  assert.equal(big.height, 400);
});

test("whiteboardPrintPages: только непустые страницы, по порядку", () => {
  assert.deepEqual(whiteboardPrintPages([stroke("a", 3), stroke("b", 0), card("c", 3)]), [0, 3]);
  assert.deepEqual(whiteboardPrintPages([]), []);
});

test("whiteboardRegionItems: what meets the frame, plus every text of the page; nothing met — empty", () => {
  const items = [stroke("in", 0), stroke("far", 0, [500, 500, 520, 520]), card("text", 0, 2000, 2000), stroke("other", 1)];
  const box = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const found = whiteboardRegionItems(items, 0, box);
  assert.ok(found !== "empty");
  assert.deepEqual(found.map((item) => item.id), ["in", "text"]);
  // A text far away does not make an empty frame full.
  assert.equal(whiteboardRegionItems(items, 0, { minX: 200, minY: 0, maxX: 300, maxY: 100 }), "empty");
  assert.equal(whiteboardRegionItems([], 0, box), "empty");
});

test("whiteboardPdfFileName: the Moscow day of the lesson", () => {
  assert.equal(whiteboardPdfFileName("2026-12-21T21:30:00.000Z"), "Доска занятия 2026-12-22.pdf");
  assert.equal(whiteboardPdfFileName(null), "Доска занятия.pdf");
});
