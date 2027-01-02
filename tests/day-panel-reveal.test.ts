// How far a schedule scrolls to show the picked day (95-sync-student §2.6 item 5, 95-sync-lessons §2.8.3).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { it } from "node:test";

import { DAY_HEAD_SHOWN, dayPanelScrollDelta, heldScrollOffset, panelBand } from "@/components/day-panel-reveal/logic";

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

// Игорь, round 9: a day of five lessons pushed the month away, and the press for the next day fell on a lesson.
it("a phone shows the head of the day and its first row, however long the day is: the month stays under the finger", () => {
  const tap = (top: number, height: number, screen: { top: number; bottom: number }) => dayPanelScrollDelta({ top, height: Math.min(height, DAY_HEAD_SHOWN) }, screen, 8);
  // 390 × 844: a month of five weeks ends at about 560.
  assert.equal(tap(560, 130, band), 0);
  assert.equal(tap(560, 430, band), 0);
  // 375 × 667, the dock begins at 578: day after day the page stands where it stood after the first.
  const low = { top: 20, bottom: 578 };
  assert.equal(tap(440, 430, low), 38);
  assert.equal(tap(440 - 38, 130, low), 0);
  assert.equal(tap(440 - 38, 700, low), 0);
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

// 102 · 4.10: ‹ of the day leads into a folded week, and the arrow went from under the finger.
it("‹ and › of the day keep the panel where it is: the page moves by what came or went over it", () => {
  // Scrolled by 120: the content begins 120 over the scroller's top (62), the panel stood at 380.
  const before = { scroller: 62, content: 62 - 120, panel: 380 };
  assert.equal(heldScrollOffset(before, 380), null);
  // Two weeks are unfolded over it, or a month of six rows follows one of five.
  assert.equal(heldScrollOffset({ ...before, panel: 380 + 96 }, 380), 216);
  // A month of four rows after one of five; but not past the top of the page.
  assert.equal(heldScrollOffset({ ...before, panel: 380 - 48 }, 380), 72);
  assert.equal(heldScrollOffset({ ...before, panel: 380 - 144 }, 380), 0);
  assert.equal(heldScrollOffset({ scroller: 62, content: 62, panel: 300 }, 380), null);
  // The page was pulled down by its own end meanwhile: it comes back.
  assert.equal(heldScrollOffset({ scroller: 62, content: 62 - 40, panel: 460 }, 380), 120);
  // Half a point of rounding moves nothing.
  assert.equal(heldScrollOffset({ ...before, panel: 380.4 }, 380), null);
});
