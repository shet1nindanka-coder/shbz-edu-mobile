// The floating window of a lesson call (docs/spec/95-sync-lesson-call.md §3.9.3, §6): its size, the area it may stand in,
// the side it goes to, what is remembered.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  boardGap,
  capsuleSize,
  clampLeft,
  clampTop,
  clampWindowWidth,
  defaultWindowWidth,
  floatingVideoHeight,
  freeArea,
  opensCollapsed,
  parseWindowPrefs,
  placeOf,
  resizedWidth,
  snapSide,
  windowFits,
  windowRect,
  windowSize,
} from "@/screens/lesson-call/window-logic";

const PHONE = { width: 390, height: 844 };
const SMALL = { width: 360, height: 640 };
const TABLET = { width: 820, height: 1180 };
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
const area = (patch: Partial<Parameters<typeof freeArea>[0]> = {}) => freeArea({ screen: PHONE, insets: INSETS, dock: 114, keyboardTop: null, ...patch });

describe("the free area", () => {
  it("is the safe screen with a gap, less the dock while it is shown", () => {
    assert.deepEqual(area(), { left: 8, top: 55, right: 382, bottom: 730 });
    assert.equal(area({ dock: 0 }).bottom, 844 - 34 - 8);
  });
  it("ends above the keyboard, but a keyboard lower than the dock changes nothing", () => {
    assert.equal(area({ keyboardTop: 508 }).bottom, 500);
    assert.equal(area({ keyboardTop: 844 }).bottom, 730);
  });
  it("on the whiteboard it is what is left between the islands: neither the pages nor the colours are ever under it", () => {
    assert.deepEqual([boardGap(360), boardGap(390), boardGap(820), boardGap(1180)], [204, 168, 136, 68]);
    // On a phone the row of «К учителю» under the round buttons is free as well (Полина, round 3): the window is too wide to pass it.
    assert.deepEqual(area({ dock: 0, onBoard: true }), { left: 8, top: 47 + 8 + 52 + 8 + 44 + 8, right: 382, bottom: 844 - 34 - 168 });
    assert.equal(area({ screen: TABLET, dock: 0, onBoard: true }).top, 47 + 8 + 52 + 8);
  });
  it("stops above the button pinned under the page", () => {
    assert.equal(area({ footer: 76 }).bottom, 844 - 114 - 76 - 8);
    assert.equal(area({ footer: 76, dock: 0 }).bottom, 844 - 34 - 76 - 8);
    assert.equal(area({ footer: 0 }).bottom, 730);
  });
});

describe("the size of the window", () => {
  it("a phone opens it at 200, a tablet at 280, the whiteboard and a large screen at 320", () => {
    assert.equal(defaultWindowWidth({ screen: PHONE, tablet: false, onBoard: true }), 200);
    assert.equal(defaultWindowWidth({ screen: TABLET, tablet: true, onBoard: false }), 280);
    assert.equal(defaultWindowWidth({ screen: TABLET, tablet: true, onBoard: true }), 320);
    assert.equal(defaultWindowWidth({ screen: { width: 1600, height: 1000 }, tablet: true, onBoard: false }), 320);
  });
  it("grows to almost the whole width of a phone and to half of a tablet", () => {
    assert.equal(clampWindowWidth(120, PHONE), 200);
    assert.equal(clampWindowWidth(900, PHONE), 374);
    assert.equal(clampWindowWidth(900, TABLET), 410);
  });
  it("depends on the width and the device, not on who is shown: 4:3 on a phone, a square on a tablet", () => {
    assert.equal(floatingVideoHeight(200, PHONE, false), 150);
    // At most a third of a phone and 60 % of a tablet.
    assert.equal(floatingVideoHeight(344, SMALL, false), 213);
    assert.equal(floatingVideoHeight(280, TABLET, true), 280);
    assert.equal(floatingVideoHeight(590, { width: 1180, height: 820 }, true), 492);
    assert.deepEqual(windowSize({ width: 200, strip: false, screen: PHONE, tablet: false, area: area() }), { width: 200, height: 250 });
    assert.deepEqual(windowSize({ width: 280, strip: true, screen: TABLET, tablet: true, area: area({ screen: TABLET }) }), { width: 280, height: 44 + 280 + 54 + 56 });
  });
  it("with the keyboard up the picture gives way, so the window stays in the area", () => {
    const low = area({ keyboardTop: 260 });
    const size = windowSize({ width: 200, strip: false, screen: PHONE, tablet: false, area: low });
    assert.equal(size.height, low.bottom - low.top);
  });
  it("where there is no room for it at all, it is not opened", () => {
    assert.equal(windowFits(area()), true);
    assert.equal(windowFits(area({ footer: 500 })), false);
  });
  it("the grip pulls it away from the side it stands at", () => {
    assert.equal(resizedWidth(200, -60, "right", PHONE), 260);
    assert.equal(resizedWidth(200, 60, "left", PHONE), 260);
    assert.equal(resizedWidth(200, 60, "right", PHONE), 200);
  });
});

describe("folded", () => {
  const folded = (patch: Partial<Parameters<typeof opensCollapsed>[0]> = {}) => opensCollapsed({ chosen: null, onBoard: false, tablet: false, leader: false, screen: PHONE, ...patch });
  it("at first over the colours of a phone's whiteboard, on a low phone, and over the marks of a leader's tablet", () => {
    assert.equal(folded(), false);
    assert.equal(folded({ onBoard: true }), true);
    assert.equal(folded({ screen: { width: 375, height: 667 } }), true);
    assert.equal(folded({ tablet: true, screen: TABLET }), false);
    assert.equal(folded({ tablet: true, screen: TABLET, leader: true }), true);
    // There he reads the notebooks in it.
    assert.equal(folded({ tablet: true, screen: TABLET, leader: true, onBoard: true }), false);
  });
  it("what the viewer has chosen himself holds", () => {
    assert.equal(folded({ chosen: true }), true);
    assert.equal(folded({ chosen: false, onBoard: true }), false);
  });
  it("its width depends on the button of the camera only, and both forms fit the narrowest phone", () => {
    assert.deepEqual(capsuleSize(false), { width: 216, height: 44 });
    assert.deepEqual(capsuleSize(true), { width: 260, height: 44 });
    const narrow = area({ screen: SMALL });
    assert.ok(capsuleSize(true).width <= narrow.right - narrow.left);
    assert.ok(windowRect({ place: { side: "right", edge: "bottom", gap: 0 }, size: capsuleSize(true), area: narrow, screen: SMALL }).x >= narrow.left);
  });
});

describe("the place of the window", () => {
  const size = { width: 200, height: 250 };
  const at = (patch: Partial<Parameters<typeof windowRect>[0]> = {}) => windowRect({ place: null, size, area: area(), screen: PHONE, ...patch });

  it("until it has been moved it keeps to the bottom right corner", () => {
    assert.deepEqual(at(), { x: 182, y: 480, width: 200, height: 250 });
    // Another height: the bottom edge stays where it was.
    const low = at({ size: { width: 200, height: 213 } });
    assert.equal(low.y + low.height, 730);
  });
  it("on the whiteboard it stands above the tools and under the pages, wherever it was put", () => {
    const board = area({ dock: 0, onBoard: true });
    assert.equal(at({ area: board }).y + size.height, 844 - 34 - 168);
    for (const place of [{ side: "right", edge: "bottom", gap: 0 }, { side: "left", edge: "top", gap: 0 }] as const) {
      const rect = at({ place, area: board });
      assert.ok(rect.y >= board.top && rect.y + rect.height <= board.bottom);
    }
  });
  it("a remembered place holds the side and its edge, also after a rotation", () => {
    const place = { side: "left", edge: "bottom", gap: 400 } as const;
    assert.deepEqual(at({ place }), { x: 8, y: 194, width: 200, height: 250 });
    const turned = { width: 1180, height: 820 };
    const rect = at({ place, screen: turned, area: freeArea({ screen: turned, insets: { top: 24, right: 0, bottom: 20, left: 0 }, dock: 0, keyboardTop: null }) });
    assert.equal(rect.x, 8);
    assert.equal(rect.y + rect.height, 420);
  });
  it("put in the upper half it folds at the top, in the lower half at the bottom", () => {
    const upper = placeOf({ side: "left", top: 100, height: 250, area: area(), screen: PHONE });
    assert.deepEqual(upper, { side: "left", edge: "top", gap: 100 });
    assert.equal(at({ place: upper, size: capsuleSize(false) }).y, 100);
    const lower = placeOf({ side: "right", top: 400, height: 250, area: area(), screen: PHONE });
    assert.deepEqual(lower, { side: "right", edge: "bottom", gap: 844 - 650 });
    const capsule = at({ place: lower, size: capsuleSize(false) });
    assert.equal(capsule.y + capsule.height, 650);
  });
  it("never leaves the area: under the clock, behind the dock", () => {
    assert.equal(at({ place: { side: "right", edge: "bottom", gap: 800 } }).y, 55);
    assert.equal(at({ place: { side: "right", edge: "bottom", gap: 0 } }).y, 480);
    assert.equal(at({ place: { side: "right", edge: "top", gap: 800 } }).y, 480);
  });
  it("goes up over a pinned button and comes back when the page is left", () => {
    const place = { side: "right", edge: "bottom", gap: 130 } as const;
    assert.equal(at({ place, area: area({ footer: 76 }) }).y + size.height, 844 - 114 - 76 - 8);
    assert.equal(at({ place }).y + size.height, 844 - 130);
  });
});

describe("a drag", () => {
  it("goes no further than the edges", () => {
    assert.equal(clampLeft(-50, 200, area()), 8);
    assert.equal(clampLeft(500, 200, area()), 182);
    assert.equal(clampTop(0, 367, area()), 55);
    assert.equal(clampTop(700, 367, area()), 363);
  });
  it("lets go to the nearer side, or to the one it was thrown to", () => {
    assert.equal(snapSide(60, 200, 0, area()), "left");
    assert.equal(snapSide(120, 200, 0, area()), "right");
    assert.equal(snapSide(120, 200, -900, area()), "left");
    assert.equal(snapSide(60, 200, 900, area()), "right");
  });
});

describe("what is remembered", () => {
  const nothing = { page: null, board: null, width: null, collapsed: { page: null, board: null } };
  it("reads a place on a page and one on the whiteboard, the width, and what was folded", () => {
    const prefs = {
      page: { side: "left", edge: "top", gap: 80 },
      board: { side: "right", edge: "bottom", gap: 320 },
      width: 260,
      collapsed: { page: false, board: true },
    };
    assert.deepEqual(parseWindowPrefs(JSON.stringify(prefs)), prefs);
  });
  it("one place for all screens, as it was stored before, is the place on a page", () => {
    assert.deepEqual(parseWindowPrefs('{"place":{"side":"left","bottom":320},"width":260}'), { ...nothing, page: { side: "left", edge: "bottom", gap: 320 }, width: 260 });
    assert.deepEqual(parseWindowPrefs('{"place":null,"width":260}'), { ...nothing, width: 260 });
  });
  it("an unreadable or a foreign record is no record", () => {
    for (const raw of [null, "", "{", "7", '{"place":{"side":"top","bottom":1},"width":"wide"}', '{"page":{"side":"left"},"board":7,"collapsed":"yes"}']) {
      assert.deepEqual(parseWindowPrefs(raw), nothing, String(raw));
    }
  });
});
