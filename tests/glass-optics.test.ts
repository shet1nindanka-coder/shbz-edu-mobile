// The optics of the liquid glass (src/ui/glass/optics.ts), ported from Glisse: the lit rim, the bevel,
// the press feel (docs/design/glass-over-paper.md §2 «Liquid glass»).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/module.d.ts" />
/// <reference path="../node_modules/@types/node/path.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";

import {
  GLASS_LENS_SKSL,
  GLASS_LIGHT_SKSL,
  LENS_BLUR,
  LENS_BLUR_LEVELS,
  RIM_WIDTH,
  bevelBend,
  bevelWidth,
  dragStretch,
  lensBlur,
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

describe("the lens carried over icons and labels", () => {
  it("leaves them sharp while it lies still", () => {
    assert.equal(lensBlur(0, 1, 0), 0);
    assert.equal(lensBlur(1, 0, 0), 0);
  });

  it("blurs more towards its rim and more the faster it moves", () => {
    assert.ok(lensBlur(0, 0, 1) > lensBlur(0.5, 0, 1));
    assert.ok(lensBlur(0.5, 0, 1) > lensBlur(1, 0, 1));
    assert.ok(lensBlur(1, 1, 1) > lensBlur(1, 0.2, 1));
    // The middle of a slow lens can still be read.
    assert.ok(lensBlur(1, 0, 1) < 0.5);
  });

  it("never asks for more blur than it can mix without a visible step", () => {
    const most = lensBlur(0, 1, 1);
    assert.equal(most, LENS_BLUR.middle + LENS_BLUR.rim + LENS_BLUR.speed);
    assert.ok(most < LENS_BLUR_LEVELS[1] * 1.4);
    assert.ok(LENS_BLUR_LEVELS[0] < LENS_BLUR_LEVELS[1]);
  });
});

// The shaders are strings: a typo in them would only show on a phone, as glass without light and a lens that does
// nothing. CanvasKit (it comes with react-native-skia) compiles the same language here.
describe("the glass's shaders", () => {
  type CanvasKit = { RuntimeEffect: { Make(sksl: string, onError?: (message: string) => void): unknown } };
  const load = async (): Promise<CanvasKit> => {
    const require = createRequire(import.meta.url);
    const bin = dirname(require.resolve("canvaskit-wasm/bin/canvaskit.js"));
    const init = require("canvaskit-wasm/bin/canvaskit.js") as (options: { locateFile: (file: string) => string }) => Promise<CanvasKit>;
    return init({ locateFile: (file) => join(bin, file) });
  };
  for (const [name, source] of [["the light", GLASS_LIGHT_SKSL], ["the lens", GLASS_LENS_SKSL]] as const) {
    it(`${name} compiles`, async () => {
      const errors: string[] = [];
      const effect = (await load()).RuntimeEffect.Make(source, (message) => errors.push(message));
      assert.deepEqual(errors, []);
      assert.ok(effect);
    });
  }
});
