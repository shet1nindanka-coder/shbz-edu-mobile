// Presence and following on the whiteboard (docs/spec/93-sync-whiteboard.md §3.8.5, §3.8.6, §6): nothing is
// sent before the own client is in the presence list, a stream drop stops sending until the next join, the
// pointer goes out at most every 50 ms and the view every 200 ms; the laser trail holds while the touch is held and fades
// from its start once it is let go (95-sync-whiteboard C4); on which sheet everybody is (101-sync-board §3.4). Who follows whom — `board-follow.test.ts`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { WhiteboardMember, WhiteboardPresenceUpdate } from "../src/api/types";
import { BoardPresence, LASER_HOLD_MAX_MS, LASER_MAX_POINTS, LASER_RELEASE_MS } from "../src/screens/board/board-presence";
import { ManualClock } from "./board-support";

const SELF = "cSELF1";
const me: WhiteboardMember = { clientId: SELF, userId: "me", name: "Илья", role: "student" };
const teacher: WhiteboardMember = { clientId: "cT", userId: "teacher", name: "Анна Петрова", role: "leader" };
const pupil: WhiteboardMember = { clientId: "cP", userId: "pupil", name: "Артём", role: "student" };

function setup() {
  const clock = new ManualClock();
  const sent: WhiteboardPresenceUpdate[] = [];
  const views: [string, number][] = [];
  const presence = new BoardPresence({
    clientId: SELF,
    send: async (update) => {
      sent.push(update);
    },
    onView: (member, _view, page) => views.push([member.userId, page]),
    timers: clock,
  });
  presence.start();
  return { clock, presence, sent, views };
}

const cursorEvent = (member: WhiteboardMember, extra: Partial<WhiteboardPresenceUpdate> = {}) => ({
  type: "cursor" as const,
  clientId: member.clientId,
  userId: member.userId,
  page: 0,
  x: 10,
  y: 20,
  laser: false,
  trail: [],
  view: null,
  ...extra,
});

describe("board presence", () => {
  it("sends nothing until the own client is in the presence list", async () => {
    const { clock, presence, sent } = setup();
    presence.sendPointer(0, { x: 1, y: 1 });
    await clock.advance(200);
    assert.equal(sent.length, 0);
    presence.handle({ type: "presence", members: [me, teacher] });
    await clock.advance(60);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].x, 1);
  });

  it("stops sending after a stream drop until the next join", async () => {
    const { clock, presence, sent } = setup();
    presence.handle({ type: "presence", members: [me] });
    presence.disconnected();
    presence.sendPointer(0, { x: 5, y: 5 });
    await clock.advance(200);
    assert.equal(sent.length, 0);
    presence.handle({ type: "presence", members: [me] });
    await clock.advance(60);
    assert.equal(sent.length, 1);
  });

  it("sends only the latest pointer, at most every 50 ms", async () => {
    const { clock, presence, sent } = setup();
    presence.handle({ type: "presence", members: [me] });
    for (let index = 0; index < 10; index += 1) {
      presence.sendPointer(0, { x: index, y: index });
      await clock.advance(5);
    }
    await clock.advance(100);
    assert.ok(sent.length <= 3, `sent ${sent.length}`);
    assert.equal(sent[sent.length - 1].x, 9);
  });

  it("keeps the laser touches apart in the trail it sends", async () => {
    const { clock, presence, sent } = setup();
    presence.handle({ type: "presence", members: [me] });
    presence.sendPointer(0, { x: 1, y: 1 }, 1);
    presence.sendPointer(0, { x: 2, y: 2 }, 1);
    presence.sendPointer(0, { x: 3, y: 3 }, 2);
    await clock.advance(60);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].laser, true);
    assert.deepEqual(sent[0].trail, [
      { s: 1, p: [1, 1, 2, 2] },
      { s: 2, p: [3, 3] },
    ]);
  });

  it("places the others' cursors and holds their laser trail until the pointer comes without the laser", async () => {
    const { clock, presence } = setup();
    presence.handle({ type: "presence", members: [me, teacher] });
    presence.handle(cursorEvent(teacher, { laser: true, trail: [{ s: 1, p: [0, 0, 5, 5] }] }));
    assert.equal(presence.cursors.get("cT")?.name, "Анна Петрова");
    await clock.advance(5000);
    assert.equal(presence.trails.get("cT")?.points.length, 2, "held: nothing fades");
    presence.handle(cursorEvent(teacher));
    await clock.advance(LASER_RELEASE_MS + 100);
    assert.equal(presence.trails.has("cT"), false);
  });

  it("the own trail fades from its start once the touch is let go, and the others get the pointer without the laser", async () => {
    const { clock, presence, sent } = setup();
    presence.handle({ type: "presence", members: [me] });
    for (let index = 0; index < 10; index += 1) {
      presence.sendPointer(0, { x: index, y: 0 }, 1);
      await clock.advance(20);
    }
    const held = presence.getOverlay();
    await clock.advance(2000);
    const trail = presence.trails.get(`self:${SELF}`);
    assert.equal(trail?.points.length, 10);
    assert.equal(presence.getOverlay(), held, "a trail that stands still is not drawn again");
    assert.equal(held.trails[0].points.length, 10);
    presence.releaseLaser(0);
    await clock.advance(LASER_RELEASE_MS / 2 + 16);
    // The overlay draws from this object alone: a new one with fewer points, the previous one as it was.
    assert.notEqual(presence.getOverlay(), held);
    assert.equal(presence.getOverlay().trails[0].points.length, trail?.points.length);
    assert.equal(held.trails[0].points.length, 10);
    const left = trail?.points.map((point) => point.x) ?? [];
    assert.ok(left.length > 0 && left.length < 7, `left ${left.length}`);
    assert.equal(left[left.length - 1], 9, "the end goes last");
    await clock.advance(LASER_RELEASE_MS);
    assert.equal(presence.trails.has(`self:${SELF}`), false);
    assert.deepEqual(presence.getOverlay().trails, []);
    assert.equal(sent[sent.length - 1].laser, false);
    // Every point of the touch had gone out before it.
    assert.deepEqual(sent.flatMap((update) => update.trail.flatMap((segment) => segment.p.filter((_, index) => index % 2 === 0))), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("keeps the points and the view that have not gone out yet when the touch ends", async () => {
    const { clock, presence, sent } = setup();
    presence.handle({ type: "presence", members: [me] });
    presence.sendView(0, { minX: 0, minY: 0, maxX: 10, maxY: 10 });
    presence.sendPointer(0, { x: 1, y: 1 }, 1);
    presence.releaseLaser(0);
    await clock.advance(60);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].laser, false);
    assert.deepEqual(sent[0].trail, [{ s: 1, p: [1, 1] }]);
    assert.deepEqual(sent[0].view, { minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });

  // Site 66ab6fd8: a page was turned and the view moved at once; the view went out with the number of the page before and took the followers back there.
  it("a view chosen right after a page was turned goes with its own page, and leaves the trail of the page before", async () => {
    const { clock, presence, sent } = setup();
    presence.handle({ type: "presence", members: [me] });
    const near = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    const wide = { minX: 0, minY: 0, maxX: 90, maxY: 90 };
    presence.sendPointer(0, { x: 1, y: 1 }, 1);
    presence.sendView(0, near);
    presence.sendView(1, wide);
    await clock.advance(400);
    assert.deepEqual(sent.map(({ page, view, trail }) => ({ page, view, trail })), [{ page: 1, view: wide, trail: [] }]);
    // On one page a newer view takes the place of the one that waits, as before.
    presence.sendView(1, near);
    presence.sendView(1, wide);
    await clock.advance(400);
    assert.deepEqual(sent.slice(1).map(({ page, view }) => ({ page, view })), [{ page: 1, view: wide }]);
  });

  it("a member lost in the middle of a touch: the trail goes after 15 s without points", async () => {
    const { clock, presence } = setup();
    presence.handle({ type: "presence", members: [me, teacher] });
    presence.handle(cursorEvent(teacher, { laser: true, trail: [{ s: 1, p: [0, 0, 5, 5] }] }));
    await clock.advance(LASER_HOLD_MAX_MS - 100);
    assert.equal(presence.trails.get("cT")?.points.length, 2);
    await clock.advance(200 + LASER_RELEASE_MS);
    assert.equal(presence.trails.has("cT"), false);
  });

  it("a new touch lets the previous one go; more than 600 points — the oldest go, the first left starts a piece", async () => {
    const { clock, presence } = setup();
    presence.handle({ type: "presence", members: [me, teacher] });
    presence.handle(cursorEvent(teacher, { laser: true, trail: [{ s: 1, p: [0, 0, 5, 5] }] }));
    presence.handle(cursorEvent(teacher, { laser: true, trail: [{ s: 2, p: [50, 50] }] }));
    await clock.advance(LASER_RELEASE_MS + 32);
    assert.deepEqual(presence.trails.get("cT")?.points.map((point) => point.x), [50]);
    const long = Array.from({ length: 700 * 2 }, (_, index) => index);
    presence.handle(cursorEvent(teacher, { laser: true, trail: [{ s: 2, p: long }] }));
    const points = presence.trails.get("cT")?.points ?? [];
    assert.equal(points.length, LASER_MAX_POINTS);
    assert.equal(points[0].brk, true);
    assert.equal(points[points.length - 1].x, 1398);
  });

  it("a hung send does not stop the pointer: the next one goes after 5 s", async () => {
    const clock = new ManualClock();
    let calls = 0;
    const presence = new BoardPresence({
      clientId: SELF,
      send: () => {
        calls += 1;
        return new Promise(() => undefined);
      },
      onView: () => undefined,
      timers: clock,
    });
    presence.start();
    presence.handle({ type: "presence", members: [me] });
    presence.sendPointer(0, { x: 1, y: 1 });
    await clock.advance(100);
    presence.sendPointer(0, { x: 2, y: 2 });
    await clock.advance(4000);
    assert.equal(calls, 1);
    await clock.advance(1100);
    assert.equal(calls, 2);
  });

  it("never draws the own echo as a cursor and reports the others' views", () => {
    const { presence, views } = setup();
    presence.handle({ type: "presence", members: [me, teacher] });
    presence.handle(cursorEvent(me));
    assert.equal(presence.cursors.has(SELF), false);
    presence.handle(cursorEvent(teacher, { page: 1, view: { minX: 0, minY: 0, maxX: 100, maxY: 100 } }));
    assert.deepEqual(views, [["teacher", 1]]);
  });

  it("knows on which sheet everybody is: from the list, then from the first pointer that comes from another one", async () => {
    const { clock, presence } = setup();
    let lists = 0;
    presence.subscribeMembers(() => (lists += 1));
    presence.handle({ type: "presence", members: [me, teacher, { ...pupil, page: 2 }] });
    const sheets = () => presence.getMembers().map((member) => member.page);
    assert.deepEqual([sheets(), lists], [[undefined, undefined, 2], 1]);
    await clock.advance(1000);
    presence.handle(cursorEvent(teacher, { page: 1 }));
    presence.handle(cursorEvent(teacher, { page: 1, x: 90 }));
    assert.deepEqual([sheets(), lists], [[undefined, 1, 2], 2], "a pointer on the same sheet draws no list anew");
    const turnedAt = presence.getMembers()[1].pageAt;
    assert.equal(turnedAt, clock.now());
    // Somebody comes: who has turned when is still known.
    await clock.advance(1000);
    presence.handle({ type: "presence", members: [me, { ...teacher, page: 1 }, { ...pupil, page: 2 }] });
    assert.equal(presence.getMembers()[1].pageAt, turnedAt);
    presence.handle(cursorEvent(pupil, { page: 0, x: null, y: null }));
    assert.deepEqual(sheets(), [undefined, 1, 0], "also from one whose pointer has left the sheet");
  });

  it("says when the server has taken this device into its list again: it knows nothing of its sheet by then", () => {
    const { presence } = setup();
    let joined = 0;
    presence.onJoined(() => (joined += 1));
    presence.handle({ type: "presence", members: [me] });
    presence.handle({ type: "presence", members: [me, teacher] });
    assert.equal(joined, 1);
    presence.disconnected();
    presence.handle({ type: "presence", members: [me, teacher] });
    assert.equal(joined, 2);
  });
});
