// The floating window of a lesson call (docs/spec/95-sync-lesson-call.md §3.9.3, §6): its size, the area it may stand in,
// the side it goes to, what is remembered.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  boardGap,
  clampLeft,
  clampTop,
  clampWindowWidth,
  defaultWindowWidth,
  floatingVideoHeight,
  freeArea,
  parseWindowPrefs,
  resizedWidth,
  snapSide,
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
  it("a notebook held upright keeps its shape within a third of a phone's height", () => {
    assert.equal(floatingVideoHeight(200, 3 / 4, PHONE, false), 267);
    assert.equal(floatingVideoHeight(200, 3 / 4, SMALL, false), 213);
    assert.equal(floatingVideoHeight(200, 16 / 9, PHONE, false), 113);
    // Nothing narrower than 3:4 and nothing flatter than 16:9; an avatar is 4:3.
    assert.equal(floatingVideoHeight(200, 0.4, PHONE, false), 267);
    assert.equal(floatingVideoHeight(200, 4, PHONE, false), 113);
    assert.equal(floatingVideoHeight(200, null, PHONE, false), 150);
    assert.equal(floatingVideoHeight(410, 3 / 4, TABLET, true), 547);
  });
  it("with the keyboard up the picture gives way, so the window stays in the area", () => {
    const low = area({ keyboardTop: 340 });
    const size = windowSize({ width: 200, aspect: 3 / 4, tiles: 5, screen: PHONE, tablet: false, area: low });
    assert.ok(size.height <= low.bottom - low.top);
  });
  it("the grip pulls it away from the side it stands at", () => {
    assert.equal(resizedWidth(200, -60, "right", PHONE), 260);
    assert.equal(resizedWidth(200, 60, "left", PHONE), 260);
    assert.equal(resizedWidth(200, 60, "right", PHONE), 200);
  });
});

describe("the place of the window", () => {
  const size = { width: 200, height: 367 };
  const at = (patch: Partial<Parameters<typeof windowRect>[0]> = {}) => windowRect({ place: null, size, area: area(), screen: PHONE, onBoard: false, bottomInset: 34, ...patch });

  it("until it has been moved it keeps to the bottom right corner", () => {
    assert.deepEqual(at(), { x: 182, y: 363, width: 200, height: 367 });
    // Another height: the bottom edge stays where it was.
    const low = at({ size: { width: 200, height: 213 } });
    assert.equal(low.y + low.height, 730);
  });
  it("on the whiteboard it stands above the tools", () => {
    assert.deepEqual([boardGap(360), boardGap(390), boardGap(820), boardGap(1180)], [204, 168, 136, 68]);
    const board = at({ onBoard: true, area: area({ dock: 0 }) });
    assert.equal(board.y + board.height, 844 - 34 - 168);
  });
  it("a remembered place holds the side and the bottom edge, also after a rotation", () => {
    const place = { side: "left" as const, bottom: 400 };
    assert.deepEqual(at({ place }), { x: 8, y: 77, width: 200, height: 367 });
    const turned = { width: 1180, height: 820 };
    const rect = at({ place, screen: turned, area: freeArea({ screen: turned, insets: { top: 24, right: 0, bottom: 20, left: 0 }, dock: 0, keyboardTop: null }) });
    assert.equal(rect.x, 8);
    assert.equal(rect.y + rect.height, 420);
  });
  it("never leaves the area: under the clock, behind the dock", () => {
    assert.equal(at({ place: { side: "right", bottom: 800 } }).y, 55);
    assert.equal(at({ place: { side: "right", bottom: 0 } }).y, 363);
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
  it("reads the side, the height on the screen and the width", () => {
    assert.deepEqual(parseWindowPrefs('{"place":{"side":"left","bottom":320},"width":260}'), { place: { side: "left", bottom: 320 }, width: 260 });
    assert.deepEqual(parseWindowPrefs('{"place":null,"width":260}'), { place: null, width: 260 });
  });
  it("an unreadable or a foreign record is no record", () => {
    for (const raw of [null, "", "{", "7", '{"place":{"side":"top","bottom":1},"width":"wide"}', '{"place":{"side":"left"}}']) {
      assert.deepEqual(parseWindowPrefs(raw), { place: null, width: null }, String(raw));
    }
  });
});
