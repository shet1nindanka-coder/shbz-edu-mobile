// How far a schedule scrolls to show the picked day (95-sync-student §2.6 item 5, 95-sync-lessons §2.8.3).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { it } from "node:test";

import { dayPanelScrollDelta } from "@/components/day-panel-reveal/logic";

/** 390 × 844: under the status bar, above the dock. */
const band = { top: 47, bottom: 750 };

it("nothing moves while the whole panel is visible", () => {
  assert.equal(dayPanelScrollDelta({ top: 500, height: 200 }, band), 0);
  assert.equal(dayPanelScrollDelta({ top: 550, height: 200 }, band), 0);
});

it("the smallest distance that shows the panel above the dock", () => {
  assert.equal(dayPanelScrollDelta({ top: 600, height: 200 }, band), 50);
  assert.equal(dayPanelScrollDelta({ top: 600, height: 200 }, band, 8), 58);
  assert.equal(dayPanelScrollDelta({ top: 820, height: 100 }, band), 170);
});

it("a panel taller than the screen is brought up to the top of it, never past", () => {
  assert.equal(dayPanelScrollDelta({ top: 600, height: 1200 }, band), 553);
  assert.equal(dayPanelScrollDelta({ top: 47, height: 1200 }, band), 0);
  // Already above the top edge (the page was scrolled by hand): it is not dragged down.
  assert.equal(dayPanelScrollDelta({ top: 10, height: 1200 }, band), 0);
});
