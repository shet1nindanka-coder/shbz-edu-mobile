// The app's own rules of the A4 sheet (docs/spec/101-sync-board.md §3.2, 101-sync-contract §3.3): the sheet never leaves the window, what was seen is seen
// after the tablet is turned and back, free paper for a condition and for a picture, the window of a call counted as taken.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { WHITEBOARD_PEN_COLORS, itemBounds, type Box, type TextData, type WhiteboardItem, type WhiteboardView } from "@/domain/whiteboard";
import { SHEET, clampSheetView, fitsSheet, resizeSheetView, sheetTopLine, showSheetPart, wholeSheetView, wideSheetView } from "@/domain/whiteboard-sheet";
import { boardInsets } from "@/screens/board/board-insets";
import { bringInSight, callBox, fitsAcross, newestInSight, partInSight, placeCard, placeImageOnSheet, pullOut, replaceCard } from "@/screens/board/board-places";
import { BoardViewStore, sheetFit, type BoardWindow } from "@/screens/board/board-view";

import { ManualClock } from "./board-support";

const windowOf = (width: number, height: number, safe: { top: number; bottom: number }, phone: boolean): BoardWindow => ({ width, height, below: 0, insets: boardInsets({ height, safe, phone }) });
const PHONE = windowOf(402, 874, { top: 62, bottom: 34 }, true);
const SMALL = windowOf(375, 667, { top: 20, bottom: 0 }, true);
const UPRIGHT = windowOf(820, 1180, { top: 24, bottom: 20 }, false);
const ON_SIDE = windowOf(1180, 820, { top: 24, bottom: 20 }, false);
const HALF = windowOf(405, 1180, { top: 24, bottom: 20 }, true);

const box = (minX: number, minY: number, maxX: number, maxY: number): Box => ({ minX, minY, maxX, maxY });
const line = (id: string, { minX, minY, maxX, maxY }: Box, at: number): WhiteboardItem => ({
  id,
  page: 0,
  kind: "STROKE",
  authorId: "me",
  data: { tool: "pen", color: "#1f2328", width: 2, points: [minX + 1, minY + 1, maxX - 1, maxY - 1] },
  createdAt: new Date(at).toISOString(),
});

const same = (view: WhiteboardView, other: WhiteboardView) => (["x", "y", "scale"] as const).forEach((key) => assert.ok(Math.abs(view[key] - other[key]) < 0.001, `${key}: ${view[key]} / ${other[key]}`));

describe("the store of the view", () => {
  const open = (size: BoardWindow) => {
    const store = new BoardViewStore(new ManualClock());
    store.setInsets(size.insets);
    store.setSize(size.width, size.height);
    return store;
  };

  it("sets no view past the sheet: whatever is asked for, it does not leave the window", () => {
    for (const size of [PHONE, SMALL, UPRIGHT, ON_SIDE, HALF]) {
      const store = open(size);
      for (const scale of [0.01, 0.5, 1, 3, 90]) {
        for (const x of [-9000, 0, 9000]) {
          for (const y of [-9000, 0, 9000]) {
            store.setView({ x, y, scale });
            const view = store.view;
            assert.deepEqual(view, clampSheetView({ x, y, scale }, size));
            assert.ok(view.x < size.width && view.x + SHEET.width * view.scale > 0 && view.y < size.height && view.y + SHEET.height * view.scale > 0);
          }
        }
      }
    }
  });

  it("a tablet that is turned and turned back, split and whole again, stands as it stood", () => {
    const store = open(UPRIGHT);
    store.setView({ ...wideSheetView(UPRIGHT), y: -60 });
    const before = store.view;
    store.setSize(ON_SIDE.width, ON_SIDE.height);
    assert.equal(store.view.scale, 1, "full width stays full width");
    assert.ok(Math.abs(sheetTopLine(store.view, store.size) - sheetTopLine(before, UPRIGHT)) < 0.01, "the first line stays the first");
    // Half of it: there the full width is the whole sheet, and a chain of two changes brought it back whole.
    store.setSize(HALF.width, HALF.height);
    store.setInsets(HALF.insets);
    assert.equal(sheetFit(store.view, store.size), "none");
    store.setInsets(UPRIGHT.insets);
    store.setSize(UPRIGHT.width, UPRIGHT.height);
    same(store.view, before);
    // What he does himself in the other window is what is seen from then on.
    store.setSize(ON_SIDE.width, ON_SIDE.height);
    store.setView(wholeSheetView(store.size));
    store.setSize(UPRIGHT.width, UPRIGHT.height);
    same(store.view, wholeSheetView(UPRIGHT));
  });

  it("opened in half of an iPad, where the full width is the whole sheet, it is at full width in all of it", () => {
    const store = open(HALF);
    store.setView(wideSheetView(HALF));
    store.setInsets(ON_SIDE.insets);
    store.setSize(ON_SIDE.width, ON_SIDE.height);
    same(store.view, wideSheetView(ON_SIDE));
  });

  it("while a finger is on it the sheet only keeps to the window; the islands that grow move nothing", () => {
    const store = open(ON_SIDE);
    store.setView({ x: 0, y: -300, scale: 1 });
    store.setResizeHandler(() => null);
    store.setSize(ON_SIDE.width, 700);
    assert.deepEqual(store.view, clampSheetView({ x: 0, y: -300, scale: 1 }, store.size));
    const before = store.view;
    store.setBelow(60);
    assert.equal(store.view, before);
    store.setView({ x: 0, y: -9000, scale: 1 });
    assert.equal(store.view.y + SHEET.height, 700 - ON_SIDE.insets.bottom - 60, "only it can be scrolled past them now");
  });

  it("knows what the button of the percent does: whole, full width, nothing where both are one view", () => {
    assert.equal(sheetFit(wideSheetView(UPRIGHT), UPRIGHT), "whole");
    assert.equal(sheetFit(wholeSheetView(UPRIGHT), UPRIGHT), "width");
    assert.equal(sheetFit(wideSheetView(PHONE), PHONE), "none");
    assert.equal(sheetFit({ ...wideSheetView(PHONE), scale: 1 }, PHONE), "whole");
  });

  // An iPad turned upright, two lines written at the lower end, turned back: an empty sheet — the place was that of before the first turn.
  it("what has been done since the last turn is where the sheet stands from then on", () => {
    const store = open(ON_SIDE);
    store.setView(wideSheetView(ON_SIDE));
    const written = line("written", box(60, 800, 300, 860), 1);
    const shown: WhiteboardView[] = [];
    store.setResizeHandler((seen, moved) => {
      const newest = newestInSight([written], seen, itemBounds);
      shown.push(newest ? bringInSight(moved, newest, store.size) : moved);
      return shown.at(-1)!;
    });
    store.setSize(UPRIGHT.width, UPRIGHT.height);
    const upright = store.view;
    store.see();
    store.setSize(ON_SIDE.width, ON_SIDE.height);
    const part = partInSight({ view: store.view, size: ON_SIDE });
    assert.ok(part.minY <= 800 && part.maxY >= 860, JSON.stringify(part));
    // Nothing done here: turned upright once more it stands as it stood there.
    store.setSize(UPRIGHT.width, UPRIGHT.height);
    same(store.view, upright);
  });

  it("the last lines can be scrolled out from under the notes also where the whole sheet is in sight; opened, it stands in the middle", () => {
    const store = open(PHONE);
    store.setView(wideSheetView(PHONE));
    const middle = store.view.y;
    const end = () => store.view.y + SHEET.height * store.view.scale;
    assert.ok(end() > PHONE.height - PHONE.insets.bottom - 52, "they lie under a row of notes");
    store.setBelow(52);
    assert.equal(store.view.y, middle);
    store.setView({ ...store.view, y: -900 });
    assert.equal(end(), PHONE.height - PHONE.insets.bottom - 52);
    store.setView(wideSheetView(store.size));
    assert.equal(store.view.y, middle);
    same(wholeSheetView(store.size), wholeSheetView(PHONE));
  });

  it("what stands at the top in the middle: the first lines can be pulled out from under it, and the sheet is opened as ever", () => {
    for (const size of [SMALL, PHONE, ON_SIDE]) {
      const store = open(size);
      store.setAbove(98);
      store.setView(wideSheetView(store.size));
      same(store.view, wideSheetView(size));
      store.setView({ ...store.view, y: 900 });
      assert.equal(store.view.y, Math.max(size.insets.top + 98, wideSheetView(size).y));
    }
  });

  it("does not jump against the finger when a bar or a note goes: it stays, and only goes back", () => {
    const store = open(SMALL);
    store.setAbove(90);
    store.setBelow(52);
    const top = SMALL.insets.top;
    store.setView({ ...wideSheetView(SMALL), y: 900 });
    assert.equal(store.view.y, top + 90);
    store.setAbove(0);
    assert.equal(store.view.y, top + 90);
    store.setView({ ...store.view, y: top + 120 });
    assert.equal(store.view.y, top + 90, "no further down");
    store.setView({ ...store.view, y: top + 40 });
    store.setView({ ...store.view, y: top + 80 });
    assert.equal(store.view.y, top + 40, "nor back");
    // The finger is lifted: over the first line there is no strip of the bare desk. A note that has gone moves nothing.
    assert.equal(store.settle(), true);
    assert.equal(store.view.y, top);
    assert.equal(store.settle(), false);
    const end = (below: number) => SMALL.height - SMALL.insets.bottom - below - SHEET.height * store.view.scale;
    store.setView({ ...store.view, y: -900 });
    assert.equal(store.view.y, end(52));
    store.setBelow(0);
    store.setView({ ...store.view, y: store.view.y - 30 });
    assert.equal(store.view.y, end(52));
    assert.equal(store.settle(), false);
  });

  // «К занятию» and back, or «Учитель на листе 1» and back: the note comes a moment after the sheet, and the line he had just written lay under it.
  it("a sheet left at its end, over the note, is opened where it was: the note is still to come", () => {
    const store = open(SMALL);
    store.setView(wideSheetView(SMALL));
    store.setBelow(52);
    store.setView({ ...store.view, y: -900 });
    const left = store.place;
    const again = open(SMALL);
    again.openAt(left);
    same(again.view, left.view);
    again.setBelow(52);
    again.setView({ ...again.view, y: again.view.y - 30 });
    same(again.view, left.view);
  });

  // An iPad with the question of «Сдать» over the sheet, turned, split and turned back: the bar has another height in each window, and the sheet makes room for it.
  it("what the board itself does in a window between is not what he has last seen; in his own it is", () => {
    const store = open(UPRIGHT);
    store.setView({ ...wideSheetView(UPRIGHT), y: -60 });
    const before = store.view;
    store.setSize(ON_SIDE.width, ON_SIDE.height);
    store.setAbove(60);
    store.pull({ ...store.view, y: store.view.y + 90 });
    store.setSize(UPRIGHT.width, UPRIGHT.height);
    same(store.view, before);
    store.pull({ ...store.view, y: 900 });
    const pulled = store.view;
    assert.equal(pulled.y, UPRIGHT.insets.top + 60);
    store.setSize(ON_SIDE.width, ON_SIDE.height);
    store.setSize(UPRIGHT.width, UPRIGHT.height);
    same(store.view, pulled);
  });

  it("the bar has gone and a banner is left: the sheet goes back all the way, and does not move when the banner goes", () => {
    const store = open(SMALL);
    store.setAbove(98);
    store.pull({ ...wideSheetView(SMALL), y: 900 });
    store.setAbove(40);
    assert.equal(store.settle(0), true);
    assert.equal(store.view.y, SMALL.insets.top);
    store.setAbove(0);
    assert.equal(store.settle(), false);
  });

  it("a sheet that is opened again in another window shows the lines that were seen", () => {
    const store = open(ON_SIDE);
    store.openAt({ view: { ...wideSheetView(UPRIGHT), y: -200 }, size: UPRIGHT });
    same(store.view, resizeSheetView({ ...wideSheetView(UPRIGHT), y: -200 }, UPRIGHT, ON_SIDE));
  });
});

describe("what has to be seen after a turn", () => {
  const seen = { view: wideSheetView(UPRIGHT), size: UPRIGHT };
  const upper = line("upper", box(60, 60, 300, 120), 1);
  const lower = line("lower", box(60, 820, 300, 900), 2);
  const below = line("below", box(60, 1000, 300, 1120), 3);

  it("the newest thing that lay wholly in sight, or the frame of «Сдать»", () => {
    assert.ok(partInSight(seen).maxY > 900 && partInSight(seen).maxY < 1120);
    assert.deepEqual(newestInSight([lower, below, upper], seen, itemBounds), itemBounds(lower));
    assert.equal(newestInSight([below], seen, itemBounds), null);
    const frame = box(40, 40, 400, 300);
    assert.equal(newestInSight([lower], seen, itemBounds, frame), frame);
    assert.deepEqual(newestInSight([lower], seen, itemBounds, box(40, 900, 400, 1180)), itemBounds(lower), "half of a frame was not seen");
  });

  it("a solution in the lower half is in sight on its side, too", () => {
    const moved = resizeSheetView(seen.view, UPRIGHT, ON_SIDE);
    assert.ok(partInSight({ view: moved, size: ON_SIDE }).maxY < 820, "it was gone");
    const shown = bringInSight(moved, itemBounds(lower), ON_SIDE);
    const part = partInSight({ view: shown, size: ON_SIDE });
    assert.ok(part.minY <= 820 && part.maxY >= 900);
    assert.equal(shown.scale, moved.scale);
  });

  it("zoomed in, the sheet goes to the side as well, and no further than it must", () => {
    const near: WhiteboardView = clampSheetView({ x: -1200, y: -100, scale: 2 }, UPRIGHT);
    const shown = bringInSight(near, box(40, 200, 300, 260), UPRIGHT);
    assert.equal(shown.x + 40 * 2, UPRIGHT.insets.side);
    assert.equal(bringInSight(near, box(620, 200, 800, 260), UPRIGHT), showSheetPart(near, box(620, 200, 800, 260), UPRIGHT), "in sight already");
  });
});

describe("a bar over what it asks about", () => {
  const wide = wideSheetView(SMALL);
  const bar = { ...SMALL, above: 98 };
  const topOf = (view: WhiteboardView, part: Box) => view.y + part.minY * view.scale;

  it("the sheet goes down until that is seen, no further; what is seen already moves nothing", () => {
    const first = box(40, 60, 400, 120);
    const view = pullOut(wide, first, bar);
    assert.ok(Math.abs(topOf(view, first) - (SMALL.insets.top + 98)) < 0.01);
    assert.equal(pullOut(wide, box(40, 500, 400, 560), bar), wide);
    assert.equal(pullOut(wide, first, SMALL), wide, "no bar");
  });

  it("a frame as long as the window does not lose its end for its beginning", () => {
    const end = partInSight({ view: wide, size: SMALL }).maxY;
    assert.equal(pullOut(wide, box(40, 0, 800, end), bar), wide);
    const long = box(40, 0, 800, end - 50);
    const view = pullOut(wide, long, bar);
    assert.ok(Math.abs(partInSight({ view, size: SMALL }).maxY - long.maxY) < 0.01);
  });

  it("what comes into sight comes under it", () => {
    const view = bringInSight({ ...wide, y: -60 }, box(40, 0, 300, 60), bar);
    assert.ok(topOf(view, box(0, 0, 1, 1)) >= SMALL.insets.top + 98 - 0.01);
  });
});

describe("a condition on free paper", () => {
  const card: TextData = { x: 40, y: 20, text: "№ 5\n\nРешите уравнение", color: WHITEBOARD_PEN_COLORS[0], size: 16, card: true, w: 560 };
  const size = { w: 560, h: 96 };

  it("stands at the top of the sheet, else under what is there; from the first line in sight down, then from the top", () => {
    assert.deepEqual([placeCard({ card, size, taken: [], topLine: 0 }).card.y], [20]);
    const under = placeCard({ card, size, taken: [box(40, 20, 600, 116)], topLine: 0 });
    assert.equal(under.card.y, 140);
    assert.deepEqual(under.box, box(40, 140, 600, 236));
    assert.equal(placeCard({ card, size, taken: [], topLine: 410 }).card.y, 420);
    assert.equal(placeCard({ card, size, taken: [box(0, 400, 840, 1188)], topLine: 410 }).card.y, 20, "nothing is free there: from the top");
  });

  it("keeps off the window of a call", () => {
    const view = wideSheetView(PHONE);
    const strip = callBox(box(178, 130, 394, 174), view);
    assert.ok(strip && strip.minY < 60);
    const { box: placed } = placeCard({ card, size, taken: [strip], topLine: 0 });
    assert.ok(placed.minY > strip.maxY);
    assert.equal(callBox(null, view), null);
  });

  it("measured, it stays where it is free, and makes room where it is not", () => {
    const placed = placeCard({ card, size: { w: 560, h: 40 }, taken: [box(40, 100, 600, 200)], topLine: 0 });
    assert.equal(placed.card.y, 20);
    assert.equal(replaceCard({ card: placed.card, size: { w: 560, h: 60 }, taken: [box(40, 100, 600, 200)], topLine: 0 }), null);
    assert.equal(replaceCard({ card: placed.card, size: { w: 560, h: 96 }, taken: [box(40, 100, 600, 200)], topLine: 0 })?.card.y, 220);
    const long = replaceCard({ card: placed.card, size: { w: 560, h: 1400 }, taken: [], topLine: 0 });
    assert.ok(long && long.card.size < 16 && fitsSheet(long.box), "a statement longer than the sheet is made smaller");
  });

  it("zoomed in so far that it does not fit across, the sheet goes to its full width first", () => {
    for (const [window, scale, fits] of [[PHONE, 0.46, true], [PHONE, 0.7, false], [UPRIGHT, 0.95, true], [UPRIGHT, 1.4, false]] as const) assert.equal(fitsAcross({ x: 0, y: 0, scale }, window, 600), fits);
  });
});

describe("a picture on free paper", () => {
  const part = box(0, 0, 840, 600);
  const size = { w: 300, h: 200 };

  it("in the middle of what is seen; something is drawn there — on the first free band; nowhere — in the middle after all", () => {
    assert.deepEqual(placeImageOnSheet({ size, part, taken: [], topLine: 0 }), { x: 270, y: 200, w: 300, h: 200 });
    const taken = [box(200, 150, 500, 320)];
    const beside = placeImageOnSheet({ size, part, taken, topLine: 0 });
    assert.deepEqual(beside, { x: 40, y: 340, w: 300, h: 200 });
    assert.deepEqual(placeImageOnSheet({ size, part, taken: [box(0, 0, 840, 1188)], topLine: 0 }), { x: 270, y: 200, w: 300, h: 200 });
  });

  it("no band is free for the whole of it — smaller, beside what is drawn: a photo on a phone takes most of the sheet", () => {
    const whole = box(0, 0, 840, 1188);
    const line = box(110, 340, 420, 410);
    assert.deepEqual(placeImageOnSheet({ size: { w: 600, h: 800 }, part: whole, taken: [line], topLine: 0 }), { x: 40, y: 420, w: 450, h: 600 });
    const working = [line, box(40, 640, 800, 700)];
    assert.deepEqual(placeImageOnSheet({ size: { w: 600, h: 800 }, part: whole, taken: working, topLine: 0 }), { x: 40, y: 720, w: 300, h: 400 });
  });

  it("never over the edge of the sheet, however large it is or how far down he looks", () => {
    for (const given of [{ w: 300, h: 200 }, { w: 2000, h: 300 }, { w: 300, h: 4000 }]) {
      for (const seen of [part, box(500, 900, 840, 1188)]) assert.ok(fitsSheet(itemBounds({ kind: "IMAGE", data: placeImageOnSheet({ size: given, part: seen, taken: [], topLine: seen.minY }) })));
    }
  });
});

describe("the first frame of the board", () => {
  it("has the sheet on the desk already, at full width, before anything has been laid out", () => {
    const store = new BoardViewStore(new ManualClock(), UPRIGHT);
    assert.equal(store.sized, true);
    assert.deepEqual(store.getSnapshot(), { view: wideSheetView(UPRIGHT), width: 820, height: 1180, fit: "whole" });
    assert.equal(new BoardViewStore(new ManualClock()).sized, false);
  });
});
