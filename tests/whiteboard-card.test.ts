// How a condition card of the whiteboard is set (docs/spec/101-sync-contract.md R7): 14 / 28 as on the site, in the estimate, on the screen and in the
// picture of «Сдать» alike — otherwise what is written under a statement on one device lies on it on another.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { estimateBoardCardHeight } from "../src/components/math/board-card-height";
import { MATH_BLOCK_GAP, MATH_ITEM_GAP_X, MATH_ITEM_GAP_Y, MATH_ITEM_PADDING_Y, MATH_NODE_GAP } from "../src/components/math/math-metrics";
import { BOARD_CARD, boardCardLabelPoint, boardCardLayout } from "@/domain/whiteboard-card";
import { itemBounds, type TextData } from "@/domain/whiteboard";
import { buildFixtures } from "../src/mock/fixtures";
import { TEST_T0 } from "../src/mock/testing";
import { textBlocks, textMetrics, type BoardRegionRequest } from "../src/services/board-region/region-layout";

const card = (text: string, size = 16) => ({ text, size, w: 560 });
const drawn = (text: string, size = 16): BoardRegionRequest["texts"][number] => ({ text, x: 0, y: 0, w: 560, size, color: "#1f2328", card: true });
/** The height of the card in the picture when no line of it breaks. */
const inPicture = (text: string, size = 16) => {
  const { padding, lineHeight } = textMetrics(drawn(text, size));
  return textBlocks(drawn(text, size)).reduce((sum, { gap }) => sum + gap + lineHeight, padding * 2);
};

test("a card is 560 wide, its text 14 / 28, 16 between paragraphs, 12 around — times its size", () => {
  assert.deepEqual(boardCardLayout({ size: 16, w: undefined }), {
    scale: 1, width: 560, contentWidth: 536, padding: 12, radius: 16, fontSize: 14, lineHeight: 28, blockGap: 16, lineGap: 8, itemPaddingY: 2
  });
  const twice = boardCardLayout({ size: 32, w: 560 });
  assert.deepEqual([twice.width, twice.contentWidth, twice.fontSize, twice.lineHeight], [1120, 1072, 28, 56]);
});

test("the gaps of the statements are the same numbers: the card takes their renderer", () => {
  assert.deepEqual(
    [BOARD_CARD.blockGap, BOARD_CARD.lineGap, BOARD_CARD.itemGapX, BOARD_CARD.itemGapY, BOARD_CARD.itemPaddingY],
    [MATH_BLOCK_GAP, MATH_NODE_GAP, MATH_ITEM_GAP_X, MATH_ITEM_GAP_Y, MATH_ITEM_PADDING_Y]
  );
});

test("one line, two lines, a formula: the estimate and the picture agree", () => {
  // The number and the statement are one line, as on the site.
  assert.equal(estimateBoardCardHeight(card("№ 113\n\nРешите уравнение")), 12 + 28 + 12);
  assert.equal(inPicture("№ 113\n\nРешите уравнение"), 52);

  const two = "№ 113\n\nДано число.\nНайдите сумму его цифр.";
  assert.equal(estimateBoardCardHeight(card(two)), 12 + 28 + 8 + 28 + 12);
  assert.equal(inPicture(two), 88);

  const blocks = "Дано число.\n\nНайдите сумму его цифр.";
  assert.equal(estimateBoardCardHeight(card(blocks)), 12 + 28 + 16 + 28 + 12);
  assert.equal(inPicture(blocks), 96);

  const formula = "№ 113\n\nРешите уравнение $x^2 = 4$.";
  assert.equal(estimateBoardCardHeight(card(formula)), 52);
  assert.equal(inPicture(formula), 52);
});

test("a resized card keeps its lines: everything grows alike", () => {
  const long = `№ 113\n\n${"Найдите сумму корней уравнения. ".repeat(6)}`;
  assert.ok(estimateBoardCardHeight(card(long)) > 52);
  assert.equal(estimateBoardCardHeight(card(long, 24)), estimateBoardCardHeight(card(long)) * 1.5);
});

test("the number of a frame is looked for in the middle of the first line", () => {
  const { x, y } = boardCardLabelPoint({ x: 40, y: 20, size: 16, w: 560 }, "№ 010205");
  assert.deepEqual([Math.round(x), y], [86, 46]);
});

test("on the sheets of the demo nothing lies on a card: what is written under it starts below its last line", () => {
  const items = buildFixtures(Date.parse(TEST_T0)).tables.boardItems;
  const cards = items.filter((row) => row.kind === "TEXT");
  assert.equal(cards.length, 3);
  for (const row of cards) {
    const data = row.data as TextData;
    const bottom = data.y + estimateBoardCardHeight(data);
    for (const other of items.filter((entry) => entry.page === row.page && entry.id !== row.id)) {
      assert.ok(itemBounds(other).minY > bottom, `${other.id} under ${row.id}`);
    }
  }
});

test("the screen takes these sizes and none of its own", () => {
  const math = readFileSync(new URL("../src/components/math/board-card-math.tsx", import.meta.url), "utf8");
  const canvas = readFileSync(new URL("../src/screens/board/board-canvas.tsx", import.meta.url), "utf8");
  assert.match(math, /const \{ scale, fontSize, lineHeight \} = boardCardLayout\(/);
  assert.match(math, /'--mc-font-size': `\$\{fontSize\}px`/);
  assert.match(math, /'--mc-line-height': String\(lineHeight \/ fontSize\)/);
  assert.match(canvas, /const \{ width, radius, padding \} = boardCardLayout\(text\)/);
});
