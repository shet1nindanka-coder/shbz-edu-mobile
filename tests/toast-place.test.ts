// Where the floating card stands: beside the window of a call (Анна, the check of round 5: it crossed the middle of the class), over a
// pinned button and in the left half of a tablet (Игорь, round 6: it lay on «Открыть» of the other panel).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toastPlace } from "@/components/undo-toast/place";

const PHONE = { width: 402, height: 874 };
const place = (window: Parameters<typeof toastPlace>[0]["window"], screen = PHONE) => toastPlace({ window, screen, bottom: 110, gutter: 16, gap: 8 });

describe("the place of the floating card", () => {
  it("over the dock from edge to edge; a window at the top of the page changes nothing", () => {
    const whole = { left: 16, right: 16, bottom: 110, narrow: false };
    assert.deepEqual(place(null), whole);
    assert.deepEqual(place({ top: 70, bottom: 330, left: 194, right: 394 }), whole);
  });

  it("beside an open window, on the side that has the room", () => {
    assert.deepEqual(place({ top: 510, bottom: 768, left: 194, right: 394 }), { left: 16, right: 216, bottom: 110, narrow: true });
    assert.deepEqual(place({ top: 510, bottom: 768, left: 8, right: 208 }), { left: 216, right: 16, bottom: 110, narrow: true });
  });

  it("over a folded window, and over one that leaves no room at its side", () => {
    assert.deepEqual(place({ top: 712, bottom: 764, left: 220, right: 394 }), { left: 16, right: 16, bottom: 170, narrow: false });
    assert.equal(place({ top: 480, bottom: 768, left: 110, right: 394 }).bottom, 402);
  });
});

const FULL = { left: 0, right: Infinity };

describe("a pinned button", () => {
  it("of a phone's page: the card stands right over it, with the same gap as over the dock", () => {
    const over = (footers: Parameters<typeof toastPlace>[0]["footers"], window: Parameters<typeof toastPlace>[0]["window"] = null) =>
      toastPlace({ window, screen: PHONE, bottom: 110, gutter: 16, gap: 8, footers });
    assert.deepEqual(over([{ height: 76, ...FULL }]), { left: 16, right: 16, bottom: 186, narrow: false });
    assert.deepEqual(over([]), { left: 16, right: 16, bottom: 110, narrow: false });
    // The window of a call stands over the button too, and the card over a folded one.
    assert.equal(over([{ height: 76, ...FULL }], { top: 636, bottom: 688, left: 220, right: 394 }).bottom, 246);
  });
});

describe("a tablet", () => {
  const WIDE = { width: 1180, height: 820 };
  const UPRIGHT = { width: 820, height: 1180 };
  const at = (screen: typeof WIDE, footers: Parameters<typeof toastPlace>[0]["footers"] = [], window: Parameters<typeof toastPlace>[0]["window"] = null) =>
    toastPlace({ window, screen, bottom: 92, gutter: 24, gap: 8, footers, tablet: true });

  it("from the left gutter, no further than the middle of the window", () => {
    assert.deepEqual(at(WIDE), { left: 24, right: 590, bottom: 92, narrow: false });
    assert.deepEqual(at(UPRIGHT), { left: 24, right: 410, bottom: 92, narrow: false });
  });

  it("the button of the other panel changes nothing, one under the card lifts it", () => {
    // «Ученики»: the list has three parts of five, «Открыть» stands in the panel at the right.
    assert.equal(at(WIDE, [{ height: 80, left: 710, right: 1155 }]).bottom, 92);
    assert.equal(at(WIDE, [{ height: 80, left: 25, right: 581 }]).bottom, 172);
    assert.equal(at(WIDE, [{ height: 80, left: 710, right: 1155 }, { height: 60, left: 25, right: 581 }]).bottom, 152);
  });

  it("the window of a call at the right leaves it alone, one at the left has it beside or under it", () => {
    assert.deepEqual(at(UPRIGHT, [], { top: 700, bottom: 1070, left: 492, right: 812 }), { left: 24, right: 410, bottom: 92, narrow: false });
    assert.deepEqual(at(WIDE, [], { top: 676, bottom: 720, left: 900, right: 1172 }), { left: 24, right: 590, bottom: 92, narrow: false });
    assert.deepEqual(at(WIDE, [], { top: 676, bottom: 720, left: 8, right: 280 }).bottom, 152);
    assert.equal(at(WIDE, [], { top: 400, bottom: 720, left: 8, right: 328 }).left, 336);
  });
});
