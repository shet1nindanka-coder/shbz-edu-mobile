// Where the sheet of the whiteboard stands (people, round 3): a followed view a pupil can read on a phone, the place he comes back
// to, clean paper for a condition.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { screenToWorld, type WhiteboardView } from "@/domain/whiteboard";
import {
  conditionCardWidth,
  firstView,
  followedView,
  freeCardPlace,
  freeImagePlace,
  placeOfView,
  readableScale,
  seenPlace,
  viewAfterResize,
  viewAtPlace,
  wholeView,
  type Drawn,
  type Focus,
  type SheetWindow,
} from "@/screens/board/board-places";
import { BoardViewStore } from "@/screens/board/board-view";

import { ManualClock } from "./board-support";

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

// Игорь, Артём, Софья, Мария, round 6: turned or split, the board hung at its upper left corner.
describe("a window of another size shows what was seen", () => {
  const UPRIGHT: SheetWindow = { width: 820, height: 1180, readable: false, room: { minX: 0, maxX: 820, minY: 90, maxY: 1040 } };
  const HALF: SheetWindow = { width: 405, height: 1180, readable: false, room: { minX: 0, maxX: 405, minY: 130, maxY: 1040 } };
  const inside = (view: WhiteboardView, { box }: Drawn, { room }: SheetWindow) =>
    view.x + box.minX * view.scale >= room.minX - 0.01 &&
    view.x + box.maxX * view.scale <= room.maxX + 0.01 &&
    view.y + box.minY * view.scale >= room.minY - 0.01 &&
    view.y + box.maxY * view.scale <= room.maxY + 0.01;
  const seenIn = (view: WhiteboardView, window: SheetWindow, whole = false) => seenPlace(view, window, window.room, whole);
  const close = (a: WhiteboardView, b: WhiteboardView) => (["x", "y", "scale"] as const).every((key) => Math.abs(a[key] - b[key]) < 0.001);

  it("820 → 1180 → 820: whole in both, and the old picture at the old scale when it is turned back", () => {
    const view = { x: 20, y: 100, scale: 1 };
    const [text, photo] = [thing(40, 20, 780, 300), thing(300, 500, 760, 900)];
    const seen = seenIn(view, UPRIGHT);
    const turned = viewAfterResize({ seen, drawn: [text, photo], window: TABLET });
    assert.ok(inside(turned, text, TABLET) && inside(turned, photo, TABLET), JSON.stringify(turned));
    assert.ok(turned.scale < 1);
    assert.ok(close(viewAfterResize({ seen, drawn: [text, photo], window: UPRIGHT }), view));
  });
  it("1180 → 405: a card that was read whole is whole, no larger than it was; the middle stays where nothing is cut", () => {
    const view = { x: 100, y: 120, scale: 1 };
    const seen = seenIn(view, TABLET);
    const narrow = viewAfterResize({ seen, drawn: [CARD], window: HALF });
    assert.ok(inside(narrow, CARD, HALF), JSON.stringify(narrow));
    assert.ok(narrow.scale > 0.6 && narrow.scale < 1);
    const small = thing(480, 200, 560, 260);
    const kept = viewAfterResize({ seen, drawn: [small], window: HALF });
    assert.equal(kept.scale, 1);
    assert.ok(Math.abs((HALF.room.maxX / 2 - kept.x) / kept.scale - (seen.box!.minX + seen.box!.maxX) / 2) < 0.001);
  });
  it("a larger window never enlarges, and what was out of sight changes nothing", () => {
    const view = { x: 0, y: 130, scale: 0.6 };
    const seen = seenIn(view, HALF);
    const far = thing(4000, 4000, 4100, 4100);
    const wide = viewAfterResize({ seen, drawn: [CARD, far], window: TABLET });
    assert.equal(wide.scale, 0.6);
    assert.ok(inside(wide, CARD, TABLET));
    assert.deepEqual(wide, viewAfterResize({ seen, drawn: [CARD], window: TABLET }));
    // Nothing drawn: the middle stays the middle.
    assert.equal(viewAfterResize({ seen, drawn: [far], window: TABLET }).scale, 0.6);
  });
  it("a photo larger than the window keeps the part that was looked at; far apart, things are not smaller than 25 %", () => {
    const view = { x: -1000, y: -1000, scale: 2 };
    const huge = thing(0, 0, 3000, 3000);
    const seen = seenIn(view, UPRIGHT);
    const part = viewAfterResize({ seen, drawn: [huge], window: HALF });
    assert.ok(part.scale > 0.9 && part.scale < 2, String(part.scale));
    const wide = seenIn({ x: 0, y: 90, scale: 0.3 }, TABLET);
    const apart = [thing(0, 0, 100, 100), thing(3700, 0, 3900, 100)];
    assert.equal(viewAfterResize({ seen: wide, drawn: apart, window: HALF }).scale, 0.25);
  });
  it("a pupil on a phone reads: not under the readable scale, from the beginning of the page", () => {
    const seen = seenIn({ x: 100, y: 120, scale: 1 }, TABLET);
    const phone = viewAfterResize({ seen, drawn: PAGE, window: PHONE });
    assert.equal(phone.scale, readableScale(PHONE.width));
    assert.equal(at(phone, 80), 8);
    // He had made it smaller himself: never larger than that.
    const small = seenIn({ x: 0, y: 90, scale: 0.4 }, TABLET);
    assert.equal(viewAfterResize({ seen: small, drawn: PAGE, window: PHONE }).scale, 0.4);
  });
  it("«Показать всё» shows everything in the other window too, between the islands", () => {
    const all = wholeView(PAGE, TABLET.room)!;
    for (const entry of PAGE) assert.ok(inside(all, entry, TABLET));
    const seen = seenIn(viewAfterResize({ seen: seenIn(all, TABLET, true), drawn: PAGE, window: HALF }), HALF, true);
    assert.ok(close(viewAfterResize({ seen, drawn: PAGE, window: TABLET }), all));
    assert.equal(wholeView([], TABLET.room), null);
  });
  it("a place remembered without what was seen opens as it did", () => {
    const place = placeOfView({ x: 10, y: 20, scale: 1.5 }, TABLET);
    assert.deepEqual(viewAfterResize({ seen: place, drawn: PAGE, window: UPRIGHT }), viewAtPlace(place, UPRIGHT));
  });

  it("the store keeps what was seen through any number of turns, and forgets it with the next move of his own", () => {
    const store = new BoardViewStore(new ManualClock());
    let top = 90;
    const windowOf = () => ({ ...store.size, readable: false, room: { minX: 0, maxX: store.size.width, minY: top, maxY: store.size.height - 130 } });
    store.setInsets({ top: 90, bottom: 130 });
    store.setSize(820, 1180);
    store.setView({ x: 20, y: 100, scale: 1 });
    store.setResizeHandler((seen) => viewAfterResize({ seen, drawn: PAGE, window: windowOf() }));
    const { place } = store;
    store.setSize(405, 1180);
    assert.ok(store.view.scale < 1);
    store.setSize(1180, 820);
    store.setSize(820, 1180);
    assert.ok(close(store.view, { x: 20, y: 100, scale: 1 }));
    assert.equal(store.place, place);
    // The islands of a phone are higher, and the window tells of them after its size.
    store.setSize(405, 1180);
    const before = store.view;
    top = 400;
    store.setInsets({ top, bottom: 130 });
    assert.notDeepEqual(store.view, before);
    store.setView({ x: 0, y: 0, scale: 0.5 });
    assert.notEqual(store.place, place);
    // A finger is moving the sheet: only the size changes.
    store.setResizeHandler(() => null);
    store.setSize(820, 1180);
    assert.deepEqual(store.view, { x: 0, y: 0, scale: 0.5 });
  });
});

// Игорь, round 6: a photo from the gallery came to lie on his drawing.
describe("a picture on the whiteboard", () => {
  const view = { x: 0, y: 0, scale: 1 };
  const place = (taken: Drawn[], size = { w: 300, h: 300 }) => freeImagePlace({ view, window: TABLET, room: TABLET.room, taken: taken.map((entry) => entry.box), size });
  const clear = (spot: { x: number; y: number }, taken: Drawn[], size = { w: 300, h: 300 }) =>
    taken.every(({ box: other }) => spot.x >= other.maxX || spot.x + size.w <= other.minX || spot.y >= other.maxY || spot.y + size.h <= other.minY);

  it("stands in the middle of the view while nothing is drawn there", () => {
    assert.deepEqual(place([]), { x: 440, y: 260, view: null });
    assert.deepEqual(place([thing(0, 100, 300, 600)]), { x: 440, y: 260, view: null });
  });
  it("beside what is drawn, else on the first free band, else under everything — and the sheet goes there at the same scale", () => {
    const left = [thing(100, 200, 700, 500)];
    const beside = place(left);
    assert.deepEqual([beside.x, beside.view], [716, null]);
    const above = [thing(100, 100, 1100, 260)];
    const under = place(above);
    assert.ok(under.y >= 260 && under.view === null && clear(under, above));
    const full = [thing(0, 100, 1180, 640)];
    const below = place(full);
    assert.ok(below.y >= 640 && clear(below, full));
    assert.equal(below.view?.scale, 1);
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

  // Игорь, round 10: with a call folded over the tools the statement went under its strip; Полина had the strip at the top.
  it("keeps off the window of a call: over one that lies low, under one that lies high, and not at all when that stands aside", () => {
    const strip = (top: number, left = 200) => ({ minX: left, minY: top, maxX: left + 194, maxY: top + 44 });
    const tall = { w: 370, h: 300 };
    const drawn = { minX: 0, minY: 140, maxX: 300, maxY: 420 };
    const put = (over: ReturnType<typeof strip> | null, taken = [drawn]) => freeCardPlace({ view: at100, room: PHONE.room, taken, card: tall, over });
    assert.equal(put(null, []).y, 138);
    // Without the strip there was room down to 728: then it would end under it.
    assert.deepEqual(freeCardPlace({ view: at100, room: PHONE.room, taken: [drawn], card: { w: 370, h: 285 } }), { x: 16, y: 428, view: null });
    const moved = put(strip(660));
    assert.equal(moved.y, 428);
    assert.ok((moved.view?.y ?? 0) + moved.y + tall.h <= 660 - 8);
    assert.equal(put(strip(140), []).y, 140 + 44 + 8 + 8);
    // The bar of the selection comes with the card and sends a strip at the very top down under itself.
    assert.equal(put(strip(119), []).y, 130 + 44 + 8 + 8);
    assert.equal(put(strip(660, 420), []).y, 138);
  });
});

describe("a picture beside the window of a call", () => {
  const view: WhiteboardView = { x: 0, y: 0, scale: 1 };
  const put = (over: { minX: number; minY: number; maxX: number; maxY: number } | null, taken: { minX: number; minY: number; maxX: number; maxY: number }[] = []) =>
    freeImagePlace({ view, window: PHONE, room: PHONE.room, taken, size: { w: 240, h: 400 }, over });
  it("stands in the middle of what that leaves", () => {
    assert.equal(put(null).y, 237);
    const low = put({ minX: 200, minY: 600, maxX: 394, maxY: 720 });
    assert.deepEqual([low.x, low.view], [81, null]);
    assert.ok(low.y >= 130 && low.y + 400 <= 592);
    // At the side of a tablet it is in nobody's way.
    assert.equal(put({ minX: 360, minY: 600, maxX: 394, maxY: 720 }).y, 237);
  });
});
