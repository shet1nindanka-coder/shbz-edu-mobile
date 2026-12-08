// The optics of the liquid glass (src/ui/glass/optics.ts), ported from Glisse: the lit rim, the bevel,
// the press feel (docs/design/glass-over-paper.md §2 «Liquid glass»).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  GLASS_LIGHT_SKSL,
  RIM_WIDTH,
  bevelBend,
  bevelWidth,
  dragStretch,
  pressGlow,
  pressScale,
  rimFacing,
  rimLight,
  rimShine,
} from "../src/ui/glass/optics";

describe("the rim's light", () => {
  it("is brighter on a light page than on a dark one, as iOS draws it", () => {
    assert.equal(rimShine(false), 0.3);
    assert.equal(rimShine(true), 0.13);
  });

  it("lights the upper-left and lower-right sides, not the two corners between", () => {
    assert.equal(rimFacing(-1, 0), 1); // left side
    assert.equal(rimFacing(0, -1), 1); // top
    assert.equal(rimFacing(1, 0), 1); // right side, the echo
    const diagonal = Math.SQRT1_2;
    assert.ok(Math.abs(rimFacing(diagonal, -diagonal)) < 1e-12); // top-right corner
    assert.ok(Math.abs(rimFacing(-diagonal, diagonal)) < 1e-12); // bottom-left corner
    assert.ok(rimFacing(-diagonal, -diagonal) > 1.4); // the lit corner
  });

  it("is brightest at the very edge and gone a rim's width in", () => {
    const shine = rimShine(false);
    assert.equal(rimLight(1, 0, shine), shine);
    assert.ok(rimLight(1, RIM_WIDTH / 2, shine) < shine);
    assert.equal(rimLight(1, RIM_WIDTH, shine), 0);
    assert.equal(rimLight(1, -0.1, shine), 0);
    assert.equal(rimLight(0, 0, shine), 0);
  });

  it("runs a little further in on a lit corner", () => {
    const shine = rimShine(false);
    assert.equal(rimLight(1, RIM_WIDTH * 1.1, shine), 0);
    assert.ok(rimLight(Math.SQRT2, RIM_WIDTH * 1.1, shine) > 0);
  });
});

describe("the bevel", () => {
  it("is three tenths of the shorter side, 36 pt at most", () => {
    assert.equal(bevelWidth(44, 44), 13.2);
    assert.equal(bevelWidth(400, 64), 19.2);
    assert.equal(bevelWidth(600, 600), 36);
    assert.equal(bevelWidth(0, 10), 0);
  });

  it("bends most at the rim and not at all past the bevel", () => {
    assert.equal(bevelBend(0), 2);
    assert.equal(bevelBend(1), 0);
    assert.equal(bevelBend(2), 0);
    assert.ok(bevelBend(0.2) > bevelBend(0.5));
  });
});

describe("the press", () => {
  it("grows the longer side by 15 pt", () => {
    assert.equal(pressScale(44, 44), 1 + 15 / 44);
    assert.ok(pressScale(360, 64) < pressScale(44, 44));
  });

  it("stretches along a drag and squeezes across it, never past a rubber band", () => {
    const [sx, sy] = dragStretch(80, 0, 64);
    assert.ok(sx > 1 && sy < 1);
    const [vx, vy] = dragStretch(0, 80, 64);
    assert.ok(vx < 1 && vy > 1);
    assert.deepEqual(dragStretch(0, 0, 64), [1, 1]);
    const [far] = dragStretch(100000, 0, 64);
    assert.ok(far < 1 + 6 / 64 + 1e-9);
  });

  it("lights the glass under the finger and fades to nothing at the glow's edge", () => {
    assert.equal(pressGlow(0), 0.2);
    assert.ok(Math.abs(pressGlow(0.55 * 180) - 0.07) < 1e-12);
    assert.equal(pressGlow(180), 0);
    assert.equal(pressGlow(10, 0), 0);
  });
});

describe("the shader", () => {
  it("carries the rim's constants and every uniform the component sets", () => {
    for (const name of ["size", "radius", "shine", "edge", "bevel", "dispersion", "press", "pressAmount", "pressRadius"]) {
      assert.match(GLASS_LIGHT_SKSL, new RegExp(`uniform [a-z0-9]+ ${name};`));
    }
    assert.match(GLASS_LIGHT_SKSL, /RIM_WIDTH = 1\.22/);
  });
});
