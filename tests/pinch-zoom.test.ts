// The fingers on the large video of a call (docs/spec/95-sync-lesson-call.md §3.9.2: «pinch around the fingers, drag when
// zoomed») and on a photo in the viewer: the place of the notebook between the fingers goes with them, and a pinch that ends
// with one finger down goes on as a drag without a jump.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { VIEW_RESET, type VideoView } from "../src/domain/lesson-call-view";
import { FREE_HAND, VIDEO_ZOOM, dragMoved, pinchMoved, pinchView, turnedView, type Hand, type Point } from "../src/domain/pinch-zoom";

const BOX = { width: 374, height: 600 };

/** The place of the picture (from its own middle, at 1×) that is under a point of the box. */
const under = (view: VideoView, point: Point): Point => ({ x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale });
const near = (actual: Point, expected: Point, what: string) =>
  assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 0.001, `${what}: ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);

describe("the pinch", () => {
  it("keeps the point between the fingers under them, wherever the hand goes", () => {
    const from = { x: 80, y: 120 };
    for (const to of [from, { x: 110, y: 120 }, { x: 60, y: 90 }]) {
      const view = pinchView(VIEW_RESET, 1.8, from, to, BOX, VIDEO_ZOOM);
      assert.equal(view.scale, 1.8);
      near(under(view, to), under(VIEW_RESET, from), `the hand went to ${to.x}, ${to.y}`);
    }
    // The same from a picture that has already been zoomed and moved.
    const start = { scale: 2, x: -60, y: 40 };
    const to = { x: 95, y: 110 };
    near(under(pinchView(start, 1.5, from, to, BOX, VIDEO_ZOOM), to), under(start, from), "zoomed before");
  });

  it("the edge of the picture stops it, and the shift is not lost before that", () => {
    // At 1.1× there are 19 pt to the side: the hand has gone further.
    assert.deepEqual(pinchView(VIEW_RESET, 1.1, { x: 0, y: 0 }, { x: 60, y: 0 }, BOX, VIDEO_ZOOM), { scale: 1.1, x: (374 * (1.1 - 1)) / 2, y: 0 });
    // Zoomed out from the very side: the zoom alone would run into the edge, the hand keeps it off. One stop, at the end.
    const from = { x: 0, y: 0 };
    const to = { x: -100, y: 0 };
    const start = { scale: 3, x: 374, y: 0 };
    near(under(pinchView(start, 0.5, from, to, BOX, VIDEO_ZOOM), to), under(start, from), "off the edge");
    assert.deepEqual(pinchView({ scale: 2, x: 50, y: 0 }, 0.2, from, to, BOX, VIDEO_ZOOM), VIEW_RESET);
    assert.equal(pinchView(VIEW_RESET, 40, from, to, BOX, VIDEO_ZOOM).scale, 6);
  });
});

describe("two fingers and then one", () => {
  /** Both recognisers see the same fingers, in either order; `way` of the drag counts from its own start. */
  function hold(view: VideoView = VIEW_RESET) {
    let state: { hand: Hand; view: VideoView } = { hand: FREE_HAND, view };
    return {
      view: () => state.view,
      pinch: (factor: number, middle: Point, fingers = 2) => void (state = pinchMoved(state.hand, state.view, { factor, middle, fingers }, BOX, VIDEO_ZOOM)),
      drag: (x: number, y: number, fingers = 1) => void (state = dragMoved(state.hand, state.view, { way: { x, y }, fingers }, BOX)),
    };
  }

  it("the drag, told of the same two fingers, does not touch the picture", () => {
    for (const dragFirst of [true, false]) {
      const hand = hold();
      const from = { x: 80, y: 120 };
      hand.pinch(1, from);
      for (let step = 1; step <= 10; step += 1) {
        const middle = { x: 80 + step * 3, y: 120 };
        if (dragFirst) hand.drag(step * 3 - 10, 0, 2);
        hand.pinch(1 + step * 0.05, middle);
        if (!dragFirst) hand.drag(step * 3 - 10, 0, 2);
        near(under(hand.view(), middle), from, `step ${step}`);
      }
      assert.equal(hand.view().scale, 1.5);
    }
  });

  it("one finger is lifted: nothing jumps, and the other one drags on", () => {
    const hand = hold();
    hand.pinch(1, { x: 0, y: 0 });
    hand.pinch(2, { x: 10, y: 0 });
    hand.drag(12, 0, 2);
    const held = hand.view();
    // An iPhone goes on with the pinch: its middle is now the finger that has stayed.
    hand.pinch(2, { x: 70, y: 0 }, 1);
    assert.deepEqual(hand.view(), held);
    hand.drag(12, 0);
    assert.deepEqual(hand.view(), held);
    hand.pinch(2, { x: 80, y: 5 }, 1);
    hand.drag(22, 5);
    assert.deepEqual(hand.view(), { scale: 2, x: held.x + 10, y: held.y + 5 });
  });

  it("the second finger comes back: the pinch goes on from what there is", () => {
    const hand = hold();
    hand.pinch(1, { x: 0, y: 0 });
    hand.pinch(2, { x: 0, y: 0 });
    hand.drag(0, 0);
    hand.drag(30, 20);
    const held = hand.view();
    const middle = { x: 40, y: 40 };
    hand.pinch(2, middle);
    near(hand.view(), held, "taken again");
    hand.pinch(2.4, { x: 50, y: 40 });
    near(under(hand.view(), { x: 50, y: 40 }), under(held, middle), "under the fingers");
  });

  it("a trackpad pinches with no finger on the screen", () => {
    const hand = hold();
    hand.pinch(1, { x: 50, y: 0 }, 0);
    hand.pinch(2, { x: 50, y: 0 }, 0);
    assert.deepEqual(hand.view(), { scale: 2, x: -50, y: 0 });
  });
});

describe("a photo in the viewer", () => {
  const LIMITS = { min: 0.75, max: 5 };

  it("may be pinched a little past its limits, and stands in the middle while it is smaller than the screen", () => {
    assert.deepEqual(pinchView(VIEW_RESET, 0.8, { x: 40, y: 0 }, { x: 90, y: 30 }, BOX, LIMITS), { scale: 0.8, x: 0, y: 0 });
    assert.equal(pinchView(VIEW_RESET, 0.1, { x: 0, y: 0 }, { x: 0, y: 0 }, BOX, LIMITS).scale, 0.75);
    assert.equal(pinchView(VIEW_RESET, 9, { x: 0, y: 0 }, { x: 0, y: 0 }, BOX, LIMITS).scale, 5);
  });
});

describe("a window turned under a zoomed photo (Полина, round 6)", () => {
  const PAGE = { width: 1200, height: 1600 };
  const UPRIGHT = { width: 820, height: 1000 };
  const ASIDE = { width: 1180, height: 640 };
  const LIMITS = { min: 1, max: 4 };
  const fit = (box: typeof UPRIGHT) => Math.min(box.width / PAGE.width, box.height / PAGE.height);
  /** The point of the photo itself, in its own pixels from its middle, that is in the middle of the window. */
  const middleOf = (view: VideoView, box: typeof UPRIGHT): Point => ({ x: -view.x / (view.scale * fit(box)), y: -view.y / (view.scale * fit(box)) });

  it("the line in the middle stays there, as large as it was; back again, it is the same picture", () => {
    const view = { scale: 2.5, x: 180, y: -420 };
    const turned = turnedView(view, PAGE, UPRIGHT, ASIDE, LIMITS);
    near(middleOf(turned, ASIDE), middleOf(view, UPRIGHT), "the line");
    assert.ok(Math.abs(turned.scale * fit(ASIDE) - view.scale * fit(UPRIGHT)) < 1e-9, "a centimetre of the sheet");
    const back = turnedView(turned, PAGE, ASIDE, UPRIGHT, LIMITS);
    near(middleOf(back, UPRIGHT), middleOf(view, UPRIGHT), "turned back");
  });

  it("the limits hold the size, and the line is in the middle all the same", () => {
    const view = { scale: 3.6, x: 200, y: 300 };
    const turned = turnedView(view, PAGE, UPRIGHT, ASIDE, LIMITS);
    assert.equal(turned.scale, 4);
    near(middleOf(turned, ASIDE), middleOf(view, UPRIGHT), "the line");
    // Into a larger window a photo that was hardly zoomed fits whole.
    assert.deepEqual(turnedView({ scale: 1.2, x: 20, y: 10 }, PAGE, ASIDE, UPRIGHT, LIMITS), { scale: 1, x: 0, y: 0 });
  });

  it("before the size of the photo is known the box stands for it, and an unmeasured window changes nothing", () => {
    const view = { scale: 2, x: 50, y: 50 };
    assert.deepEqual(turnedView(view, null, { width: 0, height: 0 }, ASIDE, LIMITS), view);
    assert.ok(turnedView(view, null, UPRIGHT, ASIDE, LIMITS).scale >= 1);
  });
});
