// The layout both drawings of a framed board area share (`src/services/board-region`, 95-sync-whiteboard A1.5): the grid of
// the picture, the size of a condition card and the wrapping of its text. The drawing itself is looked at on the web export.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { gridLines, textBlocks, textMetrics, wrapLines, type BoardRegionRequest } from "../src/services/board-region/region-layout";

const text = (extra: Partial<BoardRegionRequest["texts"][number]> = {}): BoardRegionRequest["texts"][number] => ({
  text: "№ 113\n\nРешите уравнение",
  x: 0,
  y: 0,
  w: 560,
  size: 16,
  color: "#d12f2f",
  card: true,
  ...extra,
});

describe("the picture of a framed area", () => {
  it("the grid is that of the sheet: 5 mm from its corner, whatever the frame, and no line on the edge of the paper", () => {
    assert.deepEqual(gridLines({ box: { minX: 90, minY: 0, maxX: 150, maxY: 60 } }), { x: [100, 120, 140], y: [20, 40, 60] });
    assert.deepEqual(gridLines({ box: { minX: 785, minY: 1140, maxX: 840, maxY: 1188 } }), { x: [800, 820], y: [1140, 1160, 1180] });
  });

  it("a card grows as a whole and is black; an old free text keeps its colour and width", () => {
    const usual = textMetrics(text());
    assert.deepEqual([usual.width, usual.padding, usual.contentWidth, usual.radius, usual.fontSize, usual.lineHeight], [560, 12, 536, 16, 14, 28]);
    const twice = textMetrics(text({ size: 32 }));
    assert.deepEqual([twice.width, twice.padding, twice.contentWidth, twice.fontSize], [1120, 24, 1072, 28]);
    assert.equal(usual.color, "#1f2328");
    const free = textMetrics(text({ card: false, w: 300 }));
    assert.deepEqual([free.width, free.padding, free.fontSize, free.color], [300, 0, 16, "#d12f2f"]);
    // The label and the statement make one line, as on the sheet; a finished sentence keeps its break.
    assert.deepEqual(textBlocks(text()), [{ text: "№ 113 Решите уравнение", gap: 0 }]);
    assert.deepEqual(textBlocks(text({ text: "№ 113\n\nДано число.\nНайдите сумму.\n\nОтвет запишите" })), [
      { text: "№ 113 Дано число.", gap: 0 },
      { text: "Найдите сумму.", gap: 8 },
      { text: "Ответ запишите", gap: 16 },
    ]);
    assert.deepEqual(textBlocks(text({ card: false, text: "а\n\nб" })), [{ text: "а\n\nб", gap: 0 }]);
  });

  it("lines break at spaces; a word breaks only when it alone is too long; the author's line breaks stay", () => {
    const measure = (value: string) => value.length;
    assert.deepEqual(wrapLines("Решите уравнение вида", 16, measure), ["Решите уравнение", "вида"]);
    assert.deepEqual(wrapLines("$\\log_2(x+1)$", 5, measure), ["$\\log", "_2(x+", "1)$"]);
    assert.deepEqual(wrapLines("а\nб в", 10, measure), ["а", "б в"]);
    assert.deepEqual(wrapLines("", 10, measure), [""]);
  });
});
