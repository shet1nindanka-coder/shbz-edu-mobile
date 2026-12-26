// A tall picture in a pane that changes its width: what was in the middle stays there (Илья, Кирилл, round 6).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { placeAt, placeOffset } from "@/components/files/picture-place";

/** The same sheet, 1 : 2, in the panel of an iPad on its side and of one held upright. */
const wide = { pane: 600, content: 1300 };
const upright = { pane: 960, content: 900 };
const half = { pane: 900, content: 1150 };

describe("the place of a picture", () => {
  it("is the same line in the middle of another pane", () => {
    const place = placeAt("f", 400, wide);
    assert.equal(placeOffset(place, wide), 400);
    const offset = placeOffset(place, half);
    assert.ok(Math.abs((offset + half.pane / 2) / half.content - (400 + 300) / 1300) < 0.001);
  });
  it("read from its beginning it stays there, and one that fits has nowhere to go", () => {
    assert.equal(placeOffset(placeAt("f", 0, wide), half), 0);
    assert.equal(placeOffset(placeAt("f", 700, wide), upright), 0);
  });
  it("its end is its end: the window is never past the picture", () => {
    assert.equal(placeOffset(placeAt("f", 700, wide), half), 250);
  });
});
