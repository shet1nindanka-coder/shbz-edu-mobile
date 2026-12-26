// Where the sheet of the whiteboard stands (people, round 3): a followed view a pupil can read on a phone, the place he comes back
// to, clean paper for a condition.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { screenToWorld, type WhiteboardView } from "@/domain/whiteboard";
import { conditionCardWidth, firstView, followedView, freeCardPlace, placeOfView, readableScale, viewAtPlace, type Drawn, type Focus, type SheetWindow } from "@/screens/board/board-places";

/** An iPhone: 130 under the clock and the islands, 154 over the edge for the tools. */
const PHONE: SheetWindow = { width: 402, height: 874, readable: true, room: { minX: 0, maxX: 402, minY: 130, maxY: 720 } };
const TABLET: SheetWindow = { width: 1180, height: 820, readable: false, room: { minX: 0, maxX: 1180, minY: 90, maxY: 690 } };
/** What a teacher sees on his tablet. */
const SEEN = { minX: 0, minY: 0, maxX: 1200, maxY: 800 };
const shown = (view: WhiteboardView, { width, height }: SheetWindow) => ({ from: screenToWorld(view, 0, 0), to: screenToWorld(view, width, height) });
const at = (view: WhiteboardView, x: number) => view.x + x * view.scale;

/** Page 1 of the lesson that is on: two statements with work under them, and a photo at the right that a phone cannot show beside them. */
const box = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });
const card = (minX: number, minY: number, maxX: number, maxY: number): Drawn => ({ box: box(minX, minY, maxX, maxY), card: true });
const thing = (minX: number, minY: number, maxX: number, maxY: number): Drawn => ({ box: box(minX, minY, maxX, maxY), card: false });
const CARD = card(80, 40, 640, 88);
const PHOTO = thing(720, 60, 1080, 540);
const PAGE = [CARD, thing(110, 172, 420, 304), card(80, 480, 640, 528), thing(110, 590, 320, 660), PHOTO];
const laser = (x: number, y: number): Focus => ({ x, y, writes: false });
const pen = (x: number, y: number): Focus => ({ x, y, writes: true });

describe("a followed view", () => {
  const follow = (patch: Partial<Parameters<typeof followedView>[0]> = {}) => followedView({ seen: SEEN, window: PHONE, focus: null, drawn: PAGE, now: null, ...patch });
  const whole = (view: WhiteboardView, { box: { minX, maxX } }: Drawn, width = PHONE.width) => at(view, minX) >= -0.01 && at(view, maxX) <= width + 0.01;

  it("is never too small to read on a phone: a card of 560 fills the width, on a small one too; a tablet shows all of it", () => {
    assert.equal(follow().scale, 0.7);
    for (const width of [360, 375, 390, 402, 430]) {
      assert.ok(readableScale(width) > 0.63, String(width));
      assert.ok(whole(follow({ window: { ...PHONE, width, room: { ...PHONE.room, maxX: width } } }), CARD, width), String(width));
    }
    assert.equal(Math.round(follow({ window: TABLET }).scale * 100), 98);
    // Larger already: as it was.
    assert.equal(Math.round(follow({ seen: box(0, 0, 400, 800) }).scale * 100), 100);
  });
  it("begins where the page begins, exactly as its first picture: nothing jumps when his view arrives", () => {
    const first = firstView({ drawn: PAGE, window: PHONE })!;
    assert.deepEqual([first.scale, at(first, 80), first.y + 40 * first.scale], [0.7, 8, 138]);
    assert.deepEqual(follow(), first);
    assert.deepEqual(follow({ now: first }), first);
    // Полина and Кирилл: he looks at more paper over and under the page than the phone holds, and the sheet went down by 50 points.
    assert.deepEqual(follow({ now: first, seen: box(-100, -160, 1300, 760) }), first);
    // A small page is shown whole, never above 100 %; to a teacher all of a large one; an empty one has no picture of its own.
    assert.equal(firstView({ drawn: [thing(0, 0, 200, 100)], window: PHONE })?.scale, 1);
    assert.ok(firstView({ drawn: PAGE, window: { ...PHONE, readable: false } })!.scale < 0.4);
    assert.equal(firstView({ drawn: [], window: PHONE }), null);
  });
  // Даша read the statement, the laser went to the right over empty paper, and «ему:» was left of it.
  it("the laser over empty paper, or at what is in sight already, moves nothing", () => {
    const now = follow();
    for (const focus of [laser(700, 700), laser(1190, 5), laser(620, 60), laser(300, 240)]) assert.deepEqual(follow({ now, focus }), now, `${focus.x}`);
  });
  it("the laser at a thing out of sight brings the whole of it, and back at the statement — the whole statement", () => {
    const now = follow();
    const photo = follow({ now, focus: laser(900, 300) });
    assert.ok(whole(photo, PHOTO));
    assert.equal(photo.y, now.y);
    // It stays there until he points at something else, and never goes past what is drawn.
    assert.deepEqual(follow({ now: photo, focus: null, drawn: [PHOTO] }), photo);
    assert.ok(at(photo, 1080) >= PHONE.width - 10);
    assert.ok(whole(follow({ now: photo, focus: laser(90, 60) }), CARD));
  });
  it("who writes is kept in the middle 80 % of the window, and a statement he writes beside stays whole", () => {
    const now = follow();
    assert.deepEqual(follow({ now, focus: pen(400, 700) }), now);
    const right = follow({ now, focus: pen(1000, 700) });
    assert.ok(at(right, 1000) <= PHONE.width * 0.9 + 0.01 && at(right, 1000) >= PHONE.width * 0.1);
    // At the very end of the card's own column: the card, not the air on the right.
    assert.ok(whole(follow({ now, focus: pen(630, 560) }), CARD));
  });
  it("a statement cut at the edge is put right as soon as nothing speaks against it", () => {
    const moved = { ...follow(), x: -140 };
    assert.ok(!whole(moved, CARD));
    assert.ok(whole(follow({ now: moved }), CARD));
    // … but one he does not look at any more is not brought back.
    const aside = follow({ now: moved, seen: box(600, 0, 1800, 800) });
    assert.ok(whole(aside, PHOTO));
    // Nor by the line he had written there before he moved on.
    assert.deepEqual(follow({ now: moved, seen: box(600, 0, 1800, 800), focus: pen(200, 700) }), aside);
  });
  it("on empty paper the sheet stays, and at first it stands in the middle of what he sees", () => {
    const now = follow();
    assert.deepEqual(follow({ now, drawn: [] }), now);
    assert.equal(at(follow({ drawn: [] }), 600), 201);
  });
});

describe("the place one comes back to", () => {
  it("is the same middle and scale, also in a window of another size", () => {
    const view = { x: -130, y: 40, scale: 0.73 };
    const place = placeOfView(view, PHONE);
    const back = viewAtPlace(place, PHONE);
    for (const key of ["x", "y", "scale"] as const) assert.ok(Math.abs(back[key] - view[key]) < 0.001, key);
    const wide = shown(viewAtPlace(place, TABLET), TABLET);
    assert.ok(Math.abs((wide.from.x + wide.to.x) / 2 - place.x) < 0.001);
  });
});

describe("a condition on the whiteboard", () => {
  const at100: WhiteboardView = { x: 0, y: 0, scale: 1 };
  const card = { w: 370, h: 90 };

  it("is as wide as the window shows, 280 at the least and 560 at the most", () => {
    assert.equal(conditionCardWidth(at100, 402, 560), 370);
    assert.equal(conditionCardWidth(at100, 1180, 560), 560);
    assert.equal(conditionCardWidth({ ...at100, scale: 3 }, 402, 560), 280);
    assert.equal(conditionCardWidth({ ...at100, scale: 0.5 }, 402, 560), 560);
  });
  it("stands at the left edge on the first free band under the islands", () => {
    assert.deepEqual(freeCardPlace({ view: at100, room: PHONE.room, taken: [], card }), { x: 16, y: 138, view: null });
    const drawn = { minX: 0, minY: 140, maxX: 300, maxY: 260 };
    const aside = { minX: 600, minY: 268, maxX: 700, maxY: 300 };
    assert.deepEqual(freeCardPlace({ view: at100, room: PHONE.room, taken: [drawn, aside], card }), { x: 16, y: 268, view: null });
    // A gap that is too low for it is no place.
    const below = { minX: 0, minY: 320, maxX: 300, maxY: 400 };
    assert.equal(freeCardPlace({ view: at100, room: PHONE.room, taken: [drawn, below], card }).y, 408);
  });
  it("nothing in sight is free: right under everything, and the sheet goes there without a change of the scale", () => {
    const full = { minX: 0, minY: 0, maxX: 400, maxY: 900 };
    const place = freeCardPlace({ view: at100, room: PHONE.room, taken: [full], card });
    assert.equal(place.y, 908);
    assert.equal(place.view?.scale, 1);
    assert.equal(place.view!.y + place.y, 138);
  });
});
