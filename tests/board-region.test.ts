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
  it("the grid keeps its place on the board: 32 units from the sheet's origin, whatever the frame", () => {
    const lines = gridLines({ box: { minX: 100, minY: -10, maxX: 200, maxY: 60 }, scale: 2, width: 200, height: 140 });
    // World lines 128, 160, 192 → (x − 100) × 2; 0 and 32 → (y + 10) × 2.
    assert.deepEqual(lines.x, [56, 120, 184]);
    assert.deepEqual(lines.y, [20, 84]);
  });

  it("a card grows as a whole and is black; an old free text keeps its colour and width", () => {
    const usual = textMetrics(text());
    assert.deepEqual([usual.width, usual.padding, usual.contentWidth, usual.radius], [560, 12, 536, 16]);
    const twice = textMetrics(text({ size: 32 }));
    assert.deepEqual([twice.width, twice.padding, twice.contentWidth], [1120, 24, 1072]);
    assert.equal(usual.color, "#1f2328");
    const free = textMetrics(text({ card: false, w: 300 }));
    assert.deepEqual([free.width, free.padding, free.color], [300, 0, "#d12f2f"]);
    // The label and the statement make one line, as on the sheet; a finished sentence keeps its break.
    assert.deepEqual(textBlocks(text()), ["№ 113 Решите уравнение"]);
    assert.deepEqual(textBlocks(text({ text: "№ 113\n\nДано число.\nНайдите сумму" })), ["№ 113 Дано число.", "Найдите сумму"]);
    assert.deepEqual(textBlocks(text({ card: false, text: "а\n\nб" })), ["а\n\nб"]);
  });

  it("lines break at spaces; a word breaks only when it alone is too long; the author's line breaks stay", () => {
    const measure = (value: string) => value.length;
    assert.deepEqual(wrapLines("Решите уравнение вида", 16, measure), ["Решите уравнение", "вида"]);
    assert.deepEqual(wrapLines("$\\log_2(x+1)$", 5, measure), ["$\\log", "_2(x+", "1)$"]);
    assert.deepEqual(wrapLines("а\nб в", 10, measure), ["а", "б в"]);
    assert.deepEqual(wrapLines("", 10, measure), [""]);
  });
});
