// Places of the dock's items and the lens between them (src/navigation/dock-slots.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lensAt, slotUnder, slotsReady, type DockSlot } from "@/navigation/dock-slots";

const SLOTS: DockSlot[] = [
  { x: 0, width: 60 },
  { x: 60, width: 50 },
  { x: 110, width: 90 },
];

describe("the dock's slots", () => {
  it("are ready when every item has reported itself", () => {
    assert.equal(slotsReady([], 3), false);
    assert.equal(slotsReady([SLOTS[0], undefined, SLOTS[2]], 3), false);
    assert.equal(slotsReady([SLOTS[0], { x: 60, width: 0 }, SLOTS[2]], 3), false);
    assert.equal(slotsReady(SLOTS, 3), true);
    // «ещё» has gone: what it left behind does not count.
    assert.equal(slotsReady(SLOTS, 2), true);
    assert.equal(slotsReady([], 0), false);
  });

  it("find the item under the finger by its own edges", () => {
    assert.deepEqual([-20, 0, 59, 60, 109, 110, 199, 400].map((x) => slotUnder(SLOTS, x)), [0, 0, 0, 1, 1, 2, 2, 2]);
  });

  it("carry the lens under the finger and give it the width between the two items", () => {
    assert.deepEqual(lensAt(SLOTS, 30), SLOTS[0]);
    assert.deepEqual(lensAt(SLOTS, 85), SLOTS[1]);
    assert.deepEqual(lensAt(SLOTS, 155), SLOTS[2]);
    // Half way from 85 to 155.
    assert.deepEqual(lensAt(SLOTS, 120), { x: 85, width: 70 });
    // Never past the outer items.
    assert.deepEqual(lensAt(SLOTS, -50), SLOTS[0]);
    assert.deepEqual(lensAt(SLOTS, 500), SLOTS[2]);
    assert.deepEqual(lensAt([], 10), { x: 0, width: 0 });
    assert.deepEqual(lensAt([SLOTS[1]!], 10), SLOTS[1]);
  });
});
