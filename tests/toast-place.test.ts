// Where the floating card stands beside the window of a call (Анна, the check of round 5: it crossed the middle of the class).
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
    // A tablet has the room for the whole card.
    assert.equal(place({ top: 700, bottom: 1070, left: 492, right: 812 }, { width: 820, height: 1180 }).narrow, false);
  });

  it("over a folded window, and over one that leaves no room at its side", () => {
    assert.deepEqual(place({ top: 712, bottom: 764, left: 220, right: 394 }), { left: 16, right: 16, bottom: 170, narrow: false });
    assert.equal(place({ top: 480, bottom: 768, left: 110, right: 394 }).bottom, 402);
  });
});
