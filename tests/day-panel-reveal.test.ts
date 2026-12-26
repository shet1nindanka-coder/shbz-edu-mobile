// How far a schedule scrolls to show the picked day (95-sync-student §2.6 item 5, 95-sync-lessons §2.8.3).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { it } from "node:test";

import { dayPanelScrollDelta, panelBand } from "@/components/day-panel-reveal/logic";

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

it("in a panel of a tablet the band is the panel's own: from its top edge to the haze over its lower one", () => {
  // An iPad on its side, 1180 × 820: the month takes most of a panel that is seen from 112 to 704.
  const panel = panelBand({ top: 112, height: 592 }, 28);
  assert.deepEqual(panel, { top: 112, bottom: 676 });
  // Two rows and a half of the day were seen, and against the window nothing moved.
  assert.equal(dayPanelScrollDelta({ top: 440, height: 380 }, { top: 24, bottom: 820 }), 0);
  assert.equal(dayPanelScrollDelta({ top: 440, height: 380 }, panel), 144);
  // A long day: at most until its head stands at the top of the panel.
  assert.equal(dayPanelScrollDelta({ top: 440, height: 900 }, panel, 8), 320);
});
