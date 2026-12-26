// Where everything of a lesson call stands (docs/spec/95-sync-lesson-call.md §3.9, §6): the check before the call, the
// stage and the window on the phones and tablets of the spec, with one to twelve people.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BAR_HEIGHT, barWidth, callLayout, cornerSize, fitInside, type CallLayout, type CallLayoutInput, type Rect } from "@/screens/lesson-call/layout";

const DEVICES = [
  { name: "390 × 844", width: 390, height: 844, tablet: false, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { name: "360 × 640", width: 360, height: 640, tablet: false, insets: { top: 24, right: 0, bottom: 0, left: 0 } },
  { name: "820 × 1180", width: 820, height: 1180, tablet: true, insets: { top: 24, right: 0, bottom: 20, left: 0 } },
  { name: "1180 × 820", width: 1180, height: 820, tablet: true, insets: { top: 24, right: 0, bottom: 20, left: 0 } },
];
const PEOPLE = [1, 2, 5, 12];

const stage = (device: (typeof DEVICES)[number], tiles: number, patch: Partial<CallLayoutInput> = {}): CallLayout =>
  callLayout({ mode: "stage", ...device, grid: false, tiles, mainIsSelf: tiles === 1, ownAspect: 3 / 4, ownCameraOn: true, ...patch });

const inside = (inner: Rect, outer: Rect, what: string) => {
  assert.ok(inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5, `${what} starts inside`);
  assert.ok(inner.x + inner.width <= outer.x + outer.width + 0.5, `${what} is not wider`);
  assert.ok(inner.y + inner.height <= outer.y + outer.height + 0.5, `${what} is not lower`);
};
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
const safe = ({ width, height, insets }: (typeof DEVICES)[number]): Rect => ({ x: 0, y: insets.top, width, height: height - insets.top - insets.bottom });

describe("callLayout, the stage", () => {
  for (const device of DEVICES) {
    for (const tiles of PEOPLE) {
      for (const grid of tiles > 2 ? [false, true] : [false]) {
        it(`${device.name}, ${tiles} people${grid ? ", grid" : ""}: everything is on the screen and above the bar`, () => {
          for (const mainIsSelf of grid || tiles === 1 ? [tiles === 1] : [false, true]) {
            const layout = stage(device, tiles, { grid, mainIsSelf });
            const boxes = [layout.own, ...(layout.main ? [layout.main] : []), ...(layout.cells ?? [])];
            for (const box of boxes) {
              inside(box, safe(device), "a tile");
              assert.ok(box.width > 0 && box.height > 0);
              assert.ok(!overlap(box, layout.bar), "nothing lies under the bar");
            }
            inside(layout.bar, safe(device), "the bar");
            inside(layout.topRow, safe(device), "the top row");
            assert.equal(layout.bar.height, BAR_HEIGHT);
            if (layout.strip) {
              assert.ok(!overlap(layout.strip.rect, layout.bar));
              assert.ok(layout.main && !overlap(layout.strip.rect, layout.main), "the strip is next to the large one");
              if (layout.ownAt === "strip") assert.ok(!overlap(layout.own, layout.strip.rect), "the own tile does not scroll away");
            }
            if (layout.ownAt === "strip") assert.ok(layout.main && !overlap(layout.own, layout.main));
          }
        });
      }
    }
    it(`${device.name}: the grid has a cell for everybody, the own one is the last, and it starts under the top row`, () => {
      for (const tiles of [3, 5, 12]) {
        const layout = stage(device, tiles, { grid: true });
        assert.equal(layout.cells?.length, tiles);
        assert.deepEqual(layout.own, layout.cells?.at(-1));
        assert.equal(layout.main, null);
        for (const [index, cell] of layout.cells!.entries()) {
          assert.ok(cell.y >= layout.topRow.y + layout.topRow.height);
          assert.ok(layout.cells!.every((other, at) => at === index || !overlap(cell, other)));
        }
      }
    });
  }

  it("the cells of the spec: 5 → 2 × 3, 12 → 3 × 4, on a lying tablet 4 × 3", () => {
    const size = (index: number, tiles: number) => {
      const cell = stage(DEVICES[index], tiles, { grid: true }).cells![0];
      return [Math.round(cell.width), Math.round(cell.height)];
    };
    assert.deepEqual(size(0, 5), [183, 204]);
    assert.deepEqual(size(0, 12), [119, 151]);
    assert.deepEqual(size(1, 12), [109, 111]);
    const rows = (index: number, tiles: number) => new Set(stage(DEVICES[index], tiles, { grid: true }).cells!.map((cell) => Math.round(cell.y))).size;
    assert.equal(rows(2, 5), 3);
    assert.equal(rows(2, 12), 4);
    assert.equal(rows(3, 12), 3);
  });

  it("an incomplete last row stands in the middle", () => {
    const { cells, body } = stage(DEVICES[0], 5, { grid: true });
    const last = cells!.at(-1)!;
    assert.equal(Math.round(last.x + last.width / 2), Math.round(body.x + body.width / 2));
  });

  it("one to one the own tile is in the corner, its area does not depend on how the phone is held", () => {
    const upright = stage(DEVICES[0], 2);
    assert.equal(upright.ownAt, "corner");
    assert.deepEqual([upright.own.width, upright.own.height], [108, 144]);
    assert.deepEqual([stage(DEVICES[1], 2).own.width, stage(DEVICES[1], 2).own.height], [96, 128]);
    assert.deepEqual([stage(DEVICES[2], 2).own.width, stage(DEVICES[2], 2).own.height], [132, 176]);
    assert.deepEqual(cornerSize(96, 4 / 3, true), { width: 128, height: 96 });
    assert.deepEqual(cornerSize(96, 3 / 4, false), { width: 96, height: 72 });
    inside(upright.own, upright.main!, "the corner");
  });

  it("alone the own tile is the large one", () => {
    const layout = stage(DEVICES[0], 1);
    assert.equal(layout.ownAt, "main");
    assert.deepEqual(layout.own, layout.main);
    assert.equal(layout.strip, null);
  });

  it("in a group the own tile is the first of a phone's strip and the last of a lying tablet's column", () => {
    const phone = stage(DEVICES[0], 5);
    assert.ok(phone.strip && !phone.strip.vertical && phone.own.x < phone.strip.rect.x);
    assert.deepEqual([phone.own.width, phone.own.height], [112, 84]);
    assert.equal(stage(DEVICES[1], 5).own.height, 63);
    const tablet = stage(DEVICES[3], 4);
    assert.ok(tablet.strip?.vertical && tablet.own.y > tablet.strip.rect.y);
    // Twelve do not fit into the column: the others scroll, the own tile stays.
    const full = stage(DEVICES[3], 12);
    assert.ok(full.own.y + full.own.height <= full.bar.y);
    assert.ok(full.strip!.rect.y + full.strip!.rect.height <= full.own.y);
  });

  // Артём, Софья, round 6: held upright, the column took 172 points of 820 from the notebook.
  it("a tablet held upright gives the large picture the whole width and has the others in a row over the bar", () => {
    const upright = stage({ ...DEVICES[2], width: 820, height: 1180 }, 3);
    assert.equal(upright.main!.width, 820 - 32);
    assert.deepEqual([upright.own.width, upright.own.height, upright.ownAt], [172, 97, "strip"]);
    assert.ok(upright.strip && !upright.strip.vertical && upright.own.x < upright.strip.rect.x);
    assert.ok(upright.main!.y + upright.main!.height < upright.own.y && upright.own.y + upright.own.height < upright.bar.y);
    const lying = stage({ ...DEVICES[2], width: 1180, height: 820 }, 3);
    assert.ok(lying.strip?.vertical && lying.main!.width < 1180 - 32 - 172);
  });

  it("the bar of five buttons fits a phone of 360", () => {
    assert.equal(barWidth(5), 308);
    assert.ok(barWidth(5) <= 360 - 32);
  });
});

describe("callLayout, the check before the call", () => {
  const setup = (index: number, footer = 102) =>
    callLayout({ mode: "setup", ...DEVICES[index], grid: false, tiles: 1, mainIsSelf: true, ownAspect: 3 / 4, ownCameraOn: true, footer });

  it("a phone: the frame takes everything between the title and the texts, 8 at the sides — nothing black is left around it", () => {
    for (const index of [0, 1]) {
      const layout = setup(index);
      inside(layout.own, safe(DEVICES[index]), "the preview");
      inside(layout.footer!, safe(DEVICES[index]), "the button");
      assert.deepEqual(layout.own, layout.body);
      assert.equal(layout.own.width, DEVICES[index].width - 16);
      assert.equal(layout.own.y, layout.topRow.y + layout.topRow.height + 8);
      assert.equal(layout.own.y + layout.own.height, layout.footer!.y - 12);
      // The camera does not move it, nor its buttons.
      assert.deepEqual(callLayout({ mode: "setup", ...DEVICES[index], grid: false, tiles: 1, mainIsSelf: true, ownAspect: 16 / 9, ownCameraOn: false, footer: 102 }), layout);
      assert.ok(!overlap(layout.own, layout.footer!) && !overlap(layout.own, layout.topRow));
      inside(layout.bar, layout.own, "the buttons over the preview");
    }
  });

  it("the button does not move when something else appears above it", () => {
    assert.equal(setup(1).footer!.y + setup(1).footer!.height, setup(1, 190).footer!.y + setup(1, 190).footer!.height);
  });

  it("a window too low for the frame leaves it nothing, never less than nothing", () => {
    for (const height of [56, 200]) {
      const low = callLayout({ mode: "setup", ...DEVICES[1], height, grid: false, tiles: 1, mainIsSelf: true, ownAspect: 3 / 4, ownCameraOn: true, footer: 104 });
      assert.equal(low.own.height, 0);
    }
  });

  it("a tablet: the preview by the window's shape, a column of 320 next to it, the whole in the middle", () => {
    const tall = setup(2);
    assert.ok(tall.own.height > tall.own.width);
    const wide = setup(3);
    assert.deepEqual([wide.own.width, wide.own.height], [640, 480]);
    for (const [index, layout] of [[2, tall], [3, wide]] as const) {
      assert.equal(layout.footer!.width, 320);
      inside(layout.footer!, safe(DEVICES[index]), "the column");
      const left = layout.own.x;
      const right = DEVICES[index].width - layout.footer!.x - layout.footer!.width;
      assert.ok(Math.abs(left - right) <= 1);
    }
  });
});

describe("callLayout, the window", () => {
  const window = (width: number, height: number, tiles: number, patch: Partial<CallLayoutInput> = {}) =>
    callLayout({ mode: "window", width, height, insets: { top: 47, right: 0, bottom: 34, left: 0 }, tablet: false, grid: false, tiles, mainIsSelf: tiles === 1, ownAspect: 3 / 4, ownCameraOn: true, ...patch });

  it("a narrow one shows the large picture and the own tile in the outer corner", () => {
    const right = window(200, 363, 5);
    assert.equal(right.strip, null);
    assert.equal(right.ownAt, "corner");
    assert.ok(right.own.x > 100);
    assert.ok(window(200, 363, 5, { side: "left" }).own.x < 20);
    inside(right.own, right.main!, "the own tile");
  });

  it("from 280 the others are a strip, one to one it stays a corner", () => {
    const wide = window(280, 420, 5);
    assert.ok(wide.strip);
    assert.equal(wide.ownAt, "strip");
    assert.ok(!overlap(wide.own, wide.main!) && !overlap(wide.own, wide.bar) && !overlap(wide.strip!.rect, wide.own));
    assert.equal(window(280, 420, 2).ownAt, "corner");
  });

  it("on a tablet the small tiles have their row in a call of two and more, however small it is: nothing lies on the picture", () => {
    for (const tiles of [2, 3, 6]) {
      const small = window(200, 304, tiles, { tablet: true });
      assert.equal(small.ownAt, "strip", String(tiles));
      assert.ok(!overlap(small.own, small.main!) && !overlap(small.own, small.bar));
      // The own one and one more fit the least width.
      if (tiles > 2) assert.ok(small.strip!.rect.x + small.strip!.tile.width <= 200);
    }
    assert.equal(window(200, 304, 1, { tablet: true }).ownAt, "main");
  });

  it("header, picture and bar follow each other without a gap", () => {
    for (const [width, tiles] of [[200, 5], [280, 1], [400, 2]]) {
      const layout = window(width, 380, tiles);
      assert.equal(layout.main!.y, layout.topRow.height);
      assert.equal(layout.main!.y + layout.main!.height, layout.bar.y);
      assert.equal(layout.bar.y + layout.bar.height, 380);
    }
  });
});

describe("fitInside", () => {
  it("shows a picture whole whichever side is short", () => {
    assert.deepEqual(fitInside({ width: 374, height: 600 }, 16 / 9), { width: 374, height: 374 * (9 / 16) });
    assert.deepEqual(fitInside({ width: 374, height: 300 }, 3 / 4), { width: 225, height: 300 });
  });

  it("is nothing, never less, when there is no room", () => {
    assert.deepEqual(fitInside({ width: 374, height: -138 }, 3 / 4), { width: 0, height: 0 });
  });
});
