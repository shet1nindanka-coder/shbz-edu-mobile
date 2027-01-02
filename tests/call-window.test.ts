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
  besidePicture,
  firstPlace,
  floatingVideoHeight,
  floorAt,
  freeArea,
  opensCollapsed,
  parseWindowPrefs,
  placeOf,
  resizedWidth,
  sideArea,
  snapSide,
  windowFits,
  windowRect,
  windowSize,
} from "@/screens/lesson-call/window-logic";

const PHONE = { width: 390, height: 844 };
const SMALL = { width: 360, height: 640 };
const TABLET = { width: 820, height: 1180 };
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
/** A button under the whole page; a panel of a tablet has one with edges of its own. */
const footers = (height: number, left = 0, right = Infinity) => [{ height, left, right }];
const area = (patch: Partial<Parameters<typeof freeArea>[0]> = {}) => freeArea({ screen: PHONE, insets: INSETS, dock: 114, keyboardTop: null, ...patch });

describe("the free area", () => {
  it("is the safe screen with a gap, less the dock while it is shown", () => {
    assert.deepEqual(area(), { left: 8, top: 55, right: 382, bottom: 730, blocks: [] });
    assert.equal(area({ dock: 0 }).bottom, 844 - 34 - 8);
  });
  it("ends above the keyboard, but a keyboard lower than the dock changes nothing", () => {
    assert.equal(area({ keyboardTop: 508 }).bottom, 500);
    assert.equal(area({ keyboardTop: 844 }).bottom, 730);
  });
  it("on the whiteboard it is what is left between the islands: neither the pages nor the colours are ever under it", () => {
    assert.deepEqual([boardGap(360), boardGap(390), boardGap(820), boardGap(1180)], [204, 168, 136, 68]);
    // «К учителю» stands over the tools now (101 §6.4): nothing of the board is under the round buttons, and a phone has 52 points more.
    assert.deepEqual(area({ dock: 0, onBoard: true }), { left: 8, top: 47 + 8 + 52 + 8, right: 382, bottom: 844 - 34 - 168, blocks: [] });
    assert.equal(area({ screen: TABLET, dock: 0, onBoard: true }).top, 47 + 8 + 52 + 8);
  });
  describe("the notes over the tools of a whiteboard", () => {
    /** As the board tells of them: `rows` of 44 with 8 between them, over the tools (and one row of colours), in the middle. */
    const notes = (screen: { width: number; height: number }, rows: number, wide: number, over: number) => [
      { left: (screen.width - wide) / 2, right: (screen.width + wide) / 2, top: screen.height - INSETS.bottom - over - rows * 44 - (rows - 1) * 8 },
    ];
    const strip = (screen: { width: number; height: number }, notesOf: ReturnType<typeof notes> | []) => {
      const free = area({ screen, dock: 0, onBoard: true, footers: notesOf });
      return screen.height - INSETS.bottom - (windowRect({ place: null, size: capsuleSize(false), area: free, screen }).y + 44);
    };
    it("on a phone one row of them moves the strip by four points, a second one by a row; then it comes back", () => {
      assert.equal(strip(PHONE, []), 168);
      assert.equal(strip(PHONE, notes(PHONE, 1, 248, 120)), 172);
      assert.equal(strip(PHONE, notes(PHONE, 2, 374, 120)), 224);
      // On another student's sheet there are no colours: two rows end where one row over the colours does.
      assert.equal(strip(PHONE, notes(PHONE, 2, 374, 68)), 172);
      assert.equal(strip(PHONE, notes(PHONE, 1, 323, 68)), 168);
    });
    it("on a narrow tablet they reach under the window, which goes up over them; where the two do not meet it stays", () => {
      const upright = { width: 820, height: 1180 };
      assert.equal(strip(upright, []), 136);
      assert.equal(strip(upright, notes(upright, 1, 440, 124)), 176);
      assert.equal(strip(upright, notes(upright, 1, 104, 124)), 136);
      const wide = { width: 1024, height: 768 };
      assert.equal(strip(wide, notes(wide, 1, 323, 72)), 136);
    });
  });
  // Полина, round 10: a strip at the top lay on «Отмена» of a framed solution, and the finger switched the microphone off.
  it("on the whiteboard it begins under the bar that asks there, and the strip comes back to its place afterwards", () => {
    const board = (bottom: number | null, screen = PHONE) => area({ screen, dock: 0, onBoard: true, boardBar: bottom === null ? null : { left: screen.width / 2 - 105, right: screen.width / 2 + 105, bottom } });
    const at = (bottom: number | null, screen = PHONE, gap = 167) => windowRect({ place: { side: "right", edge: "top", gap }, size: capsuleSize(false), area: board(bottom, screen), screen }).y;
    assert.deepEqual([at(null), at(300)], [167, 308]);
    // A line that ends over its place moves nothing.
    assert.equal(at(150), 167);
    // A statement down to the tools: the strip stands at its lowest place, and never on them; an open window has no room there.
    assert.equal(at(700) + 44, board(700).bottom);
    assert.deepEqual([windowFits(sideArea(board(700), "right", 200)), windowFits(sideArea(board(null), "right", 200))], [false, true]);
    // On a tablet it stands aside, and the bar in the middle is in nobody's way; under a finger it goes over there, and keeps off.
    const wide = { width: 1180, height: 820 };
    assert.equal(at(200, wide, 120), 120);
    assert.equal(clampTop(120, 44, board(200, wide), 500, 200), 208);
  });
  it("stops above the button pinned under the page", () => {
    const floor = (patch: Parameters<typeof area>[0]) => sideArea(area(patch), "right", 200).bottom;
    assert.equal(floor({ footers: footers(76) }), 844 - 114 - 76 - 8);
    assert.equal(floor({ footers: footers(76), dock: 0 }), 844 - 34 - 76 - 8);
    assert.equal(floor({ footers: [] }), 730);
    assert.equal(floor({ footers: footers(76), keyboardTop: 400 }), 392);
  });
  // Игорь, round 6: the button of the right panel held the window up on the left, where there is nothing.
  it("only the button it would lie on counts: at the other side it goes down to the dock", () => {
    const wide = { width: 1180, height: 820 };
    const panels = area({ screen: wide, insets: { top: 24, right: 0, bottom: 20, left: 0 }, dock: 100, footers: footers(90, 480, 1156) });
    assert.equal(floorAt(panels, 8, 216), 720);
    assert.equal(floorAt(panels, 8, 480), 720 - 90 - 8);
    assert.equal(sideArea(panels, "left", 280).bottom, 720);
    assert.equal(sideArea(panels, "right", 280).bottom, 622);
    const size = { width: 216, height: 44 };
    const rect = (first: "left" | "right") => windowRect({ place: null, first, size, area: panels, screen: wide });
    assert.deepEqual([rect("left").x, rect("left").y + 44], [8, 720]);
    assert.deepEqual([rect("right").x, rect("right").y + 44], [1172 - 216, 622]);
    // Under a finger the floor is that of the place it is over.
    assert.equal(clampTop(900, 44, panels, 8, 216), 676);
    assert.equal(clampTop(900, 44, panels, 400, 216), 578);
  });
});

describe("the size of the window", () => {
  it("a phone opens it at 200, a tablet at 280, a teacher's whiteboard and a large screen at 320", () => {
    assert.equal(defaultWindowWidth({ screen: PHONE, tablet: false, onBoard: true, leader: true }), 200);
    assert.equal(defaultWindowWidth({ screen: TABLET, tablet: true, onBoard: false, leader: true }), 280);
    assert.equal(defaultWindowWidth({ screen: TABLET, tablet: true, onBoard: true, leader: true }), 320);
    // Артём, round 6: on a pupil's whiteboard it lay on the photo he was reading.
    assert.equal(defaultWindowWidth({ screen: TABLET, tablet: true, onBoard: true, leader: false }), 280);
    assert.equal(defaultWindowWidth({ screen: { width: 1600, height: 1000 }, tablet: true, onBoard: false, leader: false }), 320);
  });
  it("grows to almost the whole width of a phone and to half of a tablet", () => {
    assert.equal(clampWindowWidth(120, PHONE), 200);
    assert.equal(clampWindowWidth(900, PHONE), 374);
    assert.equal(clampWindowWidth(900, TABLET), 410);
  });
  it("depends on the width and the device, not on who is shown: 4:3 on a phone and for a pupil, a square on a leader's tablet", () => {
    assert.equal(floatingVideoHeight(200, PHONE, false, true), 150);
    // At most a third of a phone and 60 % of a tablet.
    assert.equal(floatingVideoHeight(344, SMALL, false, false), 213);
    assert.equal(floatingVideoHeight(280, TABLET, true, true), 280);
    assert.equal(floatingVideoHeight(280, TABLET, true, false), 210);
    assert.equal(floatingVideoHeight(590, { width: 1180, height: 820 }, true, true), 492);
    assert.deepEqual(windowSize({ width: 200, strip: false, screen: PHONE, tablet: false, leader: false, area: area() }), { width: 200, height: 250 });
    const tablet = { width: 280, strip: true, screen: TABLET, tablet: true, area: area({ screen: TABLET }) };
    assert.deepEqual(windowSize({ ...tablet, leader: true }), { width: 280, height: 44 + 280 + 54 + 56 });
    assert.deepEqual(windowSize({ ...tablet, leader: false }), { width: 280, height: 364 });
  });
  it("with the keyboard up the picture gives way, so the window stays in the area", () => {
    const low = area({ keyboardTop: 260 });
    const size = windowSize({ width: 200, strip: false, screen: PHONE, tablet: false, leader: false, area: low });
    assert.equal(size.height, low.bottom - low.top);
  });
  it("where there is no room for it at all, it is not opened", () => {
    assert.equal(windowFits(area()), true);
    assert.equal(windowFits(sideArea(area({ footers: footers(500) }), "right", 200)), false);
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

  it("until it has been moved it keeps to a bottom corner: on a leader's upright tablet the left one, under the class", () => {
    const upright = { width: 820, height: 1180 };
    const free = area({ screen: upright });
    const leader = { leader: true, tablet: true, onBoard: false, screen: upright };
    assert.deepEqual(firstPlace(free, leader), { side: "left", area: free });
    for (const other of [{ leader: false }, { tablet: false }, { onBoard: true }]) assert.deepEqual(firstPlace(free, { ...leader, ...other }), { side: "right", area: free });
    assert.deepEqual(at({ first: "left" }), { x: 8, y: 480, width: 200, height: 250 });
    // Moved, it stands where it was put.
    assert.equal(at({ first: "left", place: { side: "right", edge: "bottom", gap: 200 } }).x, 182);
  });
  // Игорь, round 6: opened on a tablet that lies on its side it covered the names of two pupils out of three.
  it("on a tablet that lies on its side a leader's keeps to the inner edge of the class: over the scales, not over the names", () => {
    const wide = { width: 1180, height: 820 };
    const free = area({ screen: wide, insets: { top: 24, right: 0, bottom: 20, left: 0 }, dock: 100 });
    const first = firstPlace(free, { leader: true, tablet: true, onBoard: false, screen: wide });
    const open = windowRect({ place: null, first: first.side, size: { width: 280, height: 434 }, area: first.area, screen: wide });
    assert.deepEqual([open.x, open.x + open.width, open.y + open.height], [302, 582, 720]);
    // Folded and opened, it holds on to the same corner; a wide one never leaves the screen.
    const folded = windowRect({ place: null, first: first.side, size: capsuleSize(false), area: first.area, screen: wide });
    assert.equal(folded.x + folded.width, 582);
    assert.equal(windowRect({ place: null, first: first.side, size: { width: 590, height: 434 }, area: first.area, screen: wide }).x, 8);
  });
  it("what a whole picture leaves empty is beside it or under it", () => {
    const box = { width: 280, height: 210 };
    assert.deepEqual(besidePicture(box, 4 / 3, false), { x: 0, y: 0 });
    assert.deepEqual(besidePicture(box, 3 / 4, false), { x: (280 - 157.5) / 2, y: 0 });
    assert.deepEqual(besidePicture(box, 4 / 3, true), { x: (280 - 157.5) / 2, y: 0 });
    assert.deepEqual(besidePicture({ width: 280, height: 280 }, 4 / 3, false), { x: 0, y: 35 });
  });
  it("without a side of its own it is the right one", () => {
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
    assert.equal(at({ place, area: area({ footers: footers(76) }) }).y + size.height, 844 - 114 - 76 - 8);
    assert.equal(at({ place }).y + size.height, 844 - 130);
  });
});

describe("a drag", () => {
  it("goes no further than the edges", () => {
    assert.equal(clampLeft(-50, 200, area()), 8);
    assert.equal(clampLeft(500, 200, area()), 182);
    assert.equal(clampTop(0, 367, area(), 8, 200), 55);
    assert.equal(clampTop(700, 367, area(), 8, 200), 363);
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
