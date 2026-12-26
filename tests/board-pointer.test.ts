// The touches of the whiteboard that 95-sync-whiteboard changed: the selection rectangle outlines what it takes (C3), the
// laser is let go with the touch (C4), the frame of «Сдать» (A1.4) — with a second finger, a palm and a stylus around.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { WhiteboardPresenceUpdate } from "../src/api/types";
import { itemBounds, type Box, type StrokeData, type WhiteboardItem } from "../src/domain/whiteboard";
import { BoardEngine } from "../src/screens/board/board-engine";
import { BoardPointer, afterHandIn, toolInForce, type BoardPointerUi, type BoardTool } from "../src/screens/board/board-pointer";
import { BoardPresence } from "../src/screens/board/board-presence";
import { BoardViewStore } from "../src/screens/board/board-view";
import { BOARD_STATE, FakeBoardApi, ManualClock } from "./board-support";

const line = (id: string, x: number, y: number, authorId = "me"): WhiteboardItem => {
  const data: StrokeData = { tool: "pen", color: "#1f2328", width: 4, points: [x, y, x + 40, y] };
  return { id, page: 0, kind: "STROKE", authorId, data, createdAt: "2026-12-21T09:00:00.000Z" };
};

function setup(ui: Partial<BoardPointerUi> = {}, role: "leader" | "student" = "student", locked = false) {
  const clock = new ManualClock();
  const sent: WhiteboardPresenceUpdate[] = [];
  const engine = new BoardEngine({
    api: new FakeBoardApi(),
    userId: "me",
    role,
    clientId: "cSELF1",
    initial: { state: { ...BOARD_STATE, studentsLocked: locked }, items: [line("mine", 100, 100), line("far", 300, 300), line("theirs", 100, 130, "teacher")] },
    timers: clock,
  });
  const presence = new BoardPresence({ clientId: "cSELF1", send: async (update) => void sent.push(update), onView: () => undefined, timers: clock });
  presence.start();
  presence.handle({ type: "presence", members: [{ clientId: "cSELF1", userId: "me", name: "Я", role }] });
  const view = new BoardViewStore(clock);
  view.setSize(400, 700);
  view.setView({ x: 0, y: 0, scale: 1 });
  const base: BoardPointerUi = {
    tool: "pen",
    shapeKind: "rect",
    penColor: "#1f2328",
    penWidth: 4,
    highlighterColor: "#ffd43b",
    highlighterWidth: 24,
    page: 0,
    selectedIds: [],
    selectionBox: null,
    submitBusy: false,
    ...ui,
  };
  const pointer = new BoardPointer(engine, presence, view, base, clock);
  const selected: string[][] = [];
  const areas: ({ page: number; box: Box } | null)[] = [];
  const told: string[] = [];
  pointer.setHost({
    setSelectedIds: (ids) => selected.push(ids),
    stopFollowing: () => told.push("stopFollowing"),
    viewChanged: () => undefined,
    boundsOf: itemBounds,
    setSubmitArea: (area) => areas.push(area),
    erasedNothing: () => told.push("erasedNothing"),
    tappedForeign: (item) => told.push(item.id),
  });
  return { clock, engine, presence, view, pointer, sent, selected, areas, told };
}

describe("the tool that is lit", () => {
  it("is the hand on a board that may not be drawn on: a finger moves the sheet there, whatever was chosen", () => {
    const locked = { submit: true, draw: false };
    for (const chosen of ["pen", "highlighter", "eraser", "shape"] as const) {
      assert.equal(toolInForce(chosen, locked), "hand");
      assert.equal(toolInForce(chosen, { submit: true, draw: true }), chosen, "and it comes back with the drawing");
      // What the finger does there: the sheet goes with it, nothing is drawn.
      const { engine, pointer, view } = setup({ tool: chosen }, "student", true);
      const before = view.view.x;
      pointer.down(1, 100, 100, "touch");
      pointer.move(1, 140, 100, "touch");
      assert.equal(view.view.x - before, 40);
      pointer.end(1, false);
      assert.equal(engine.items.size, 3);
    }
    for (const chosen of ["select", "hand", "laser", "submit"] as const) assert.equal(toolInForce(chosen, locked), chosen);
    // An accepted hand-in puts the pen into the hand — not in the place of a tool he has taken while it was on its way.
    assert.deepEqual((["submit", "eraser", "select"] as const).map(afterHandIn), ["pen", "eraser", "select"]);
  });

  it("is the pen again when the lesson has stopped taking solutions", () => {
    const over = (draw: boolean): BoardTool => toolInForce("submit", { submit: false, draw });
    assert.equal(over(true), "pen");
    assert.equal(over(false), "hand");
  });
});

describe("the selection rectangle", () => {
  it("outlines what it takes at most once per frame and selects exactly that on release", async () => {
    const { clock, engine, pointer, selected } = setup({ tool: "select" });
    pointer.down(1, 80, 80, "touch");
    pointer.move(1, 90, 90, "touch");
    pointer.move(1, 160, 150, "touch");
    assert.deepEqual(engine.marqueeHits, [], "counted with the next frame");
    await clock.advance(16);
    // Someone else's line is not for a student to take.
    assert.deepEqual(engine.marqueeHits, ["mine"]);
    pointer.move(1, 360, 320, "touch");
    await clock.advance(16);
    assert.deepEqual(engine.marqueeHits, ["mine", "far"]);
    pointer.end(1, false);
    assert.deepEqual(selected.at(-1), ["mine", "far"]);
    assert.deepEqual(engine.marqueeHits, []);
    assert.equal(engine.marquee, null);
  });

  it("a second finger drops it with its outlines, the frame that was on its way included", async () => {
    const { clock, engine, pointer, selected } = setup({ tool: "select" });
    pointer.down(1, 80, 80, "touch");
    pointer.move(1, 160, 150, "touch");
    pointer.down(2, 200, 200, "touch");
    await clock.advance(50);
    assert.deepEqual(engine.marqueeHits, []);
    assert.equal(engine.marquee, null);
    assert.deepEqual(selected, [[]], "nothing was selected after the empty start");
  });
});

describe("the laser", () => {
  it("is let go with the touch, and when a second finger or the pen takes over", async () => {
    for (const leave of ["end", "pinch", "palm"] as const) {
      const { clock, presence, pointer, sent } = setup({ tool: "laser" });
      pointer.down(1, 10, 10, "touch");
      pointer.move(1, 20, 20, "touch");
      await clock.advance(3000);
      assert.equal(presence.trails.size, 1, leave);
      if (leave === "end") pointer.end(1, false);
      else if (leave === "pinch") pointer.down(2, 100, 100, "touch");
      else {
        pointer.down(2, 100, 100, "pen");
        pointer.end(2, false);
      }
      await clock.advance(1000);
      assert.equal(presence.trails.size, 0, leave);
      assert.equal(sent.at(-1)?.laser, false, leave);
    }
  });
});

describe("the hand of a student (Полина, Артём, Мария)", () => {
  it("whatever he does on the sheet, it no longer follows the teacher; the laser only points at what is shown", () => {
    for (const tool of ["pen", "highlighter", "eraser", "shape", "select", "submit", "hand"] as const) {
      const { pointer, told } = setup({ tool });
      pointer.down(1, 200, 400, "touch");
      assert.deepEqual(told, ["stopFollowing"], tool);
    }
    const laser = setup({ tool: "laser" });
    laser.pointer.down(1, 200, 400, "touch");
    assert.deepEqual(laser.told, []);
    // A teacher goes on seeing what the pupil sees while he marks it, as on the site.
    const leader = setup({ tool: "pen" }, "leader");
    leader.pointer.down(1, 200, 400, "touch");
    assert.deepEqual(leader.told, []);
  });

  it("the eraser over somebody else's line says so once per touch, and is silent when it has rubbed out his own", () => {
    const foreign = setup({ tool: "eraser" });
    foreign.pointer.down(1, 105, 130, "touch");
    foreign.pointer.move(1, 120, 130, "touch");
    foreign.pointer.move(1, 130, 130, "touch");
    assert.deepEqual(foreign.told, ["stopFollowing"], "not in the middle of the touch");
    foreign.pointer.end(1, false);
    assert.deepEqual(foreign.told, ["stopFollowing", "erasedNothing"]);
    assert.ok(foreign.engine.items.has("theirs"));

    const both = setup({ tool: "eraser" });
    both.pointer.down(1, 105, 130, "touch");
    both.pointer.move(1, 105, 100, "touch");
    both.pointer.end(1, false);
    assert.equal(both.engine.items.has("mine"), false);
    assert.deepEqual(both.told, ["stopFollowing"]);
    const paper = setup({ tool: "eraser" });
    paper.pointer.down(1, 200, 500, "touch");
    paper.pointer.end(1, false);
    assert.deepEqual(paper.told, ["stopFollowing"]);
  });

  it("a tap with «Выбрать» on what is not his names it; a drag from there still draws the rectangle", async () => {
    const tapped = setup({ tool: "select" });
    tapped.pointer.down(1, 110, 130, "touch");
    tapped.pointer.end(1, false);
    assert.deepEqual(tapped.told, ["stopFollowing", "theirs"]);
    const dragged = setup({ tool: "select" });
    dragged.pointer.down(1, 110, 130, "touch");
    dragged.pointer.move(1, 160, 90, "touch");
    dragged.pointer.end(1, false);
    assert.deepEqual(dragged.told, ["stopFollowing"]);
    assert.deepEqual(dragged.selected.at(-1), ["mine"]);
  });
});

describe("the frame of «Сдать»", () => {
  it("a loop around the solution is a frame too: the box of its whole way (Софья)", () => {
    const { engine, pointer, areas } = setup({ tool: "submit" });
    const loop = [[150, 100], [250, 180], [150, 260], [50, 180], [150, 101]] as const;
    pointer.down(1, loop[0][0], loop[0][1], "touch");
    for (const [x, y] of loop.slice(1)) pointer.move(1, x, y, "touch");
    assert.deepEqual(engine.submitFrame?.box, { minX: 50, minY: 100, maxX: 250, maxY: 260 });
    pointer.end(1, false);
    assert.deepEqual(areas.at(-1), { page: 0, box: { minX: 50, minY: 100, maxX: 250, maxY: 260 } });
  });

  it("is drawn while dragged, stays after it and asks; a new drag starts over", () => {
    const { engine, pointer, areas } = setup({ tool: "submit" });
    pointer.down(1, 50, 60, "touch");
    assert.deepEqual(areas, [null], "the previous question goes with the first touch");
    pointer.move(1, 52, 61, "touch");
    assert.equal(engine.submitFrame, null, "a tremble of the finger is no frame");
    pointer.move(1, 250, 160, "touch");
    assert.deepEqual(engine.submitFrame, { page: 0, box: { minX: 50, minY: 60, maxX: 250, maxY: 160 } });
    pointer.end(1, false);
    assert.deepEqual(areas.at(-1), { page: 0, box: { minX: 50, minY: 60, maxX: 250, maxY: 160 } });
    assert.deepEqual(engine.submitFrame, areas.at(-1));
    pointer.down(1, 10, 10, "touch");
    assert.equal(engine.submitFrame, null);
    assert.equal(areas.at(-1), null);
  });

  it("while the frame is being handed in, it stays as it was sent; two fingers still move the board", () => {
    const { engine, pointer, view, areas } = setup({ tool: "submit", submitBusy: true });
    const sent = { page: 0, box: { minX: 0, minY: 0, maxX: 50, maxY: 50 } };
    engine.setSubmitFrame(sent);
    pointer.down(1, 100, 100, "touch");
    pointer.move(1, 300, 300, "touch");
    assert.equal(engine.submitFrame, sent);
    assert.deepEqual(areas, []);
    pointer.down(2, 200, 100, "touch");
    pointer.move(2, 260, 100, "touch");
    assert.notDeepEqual([view.view.x, view.view.y], [0, 0]);
    pointer.end(1, false);
    pointer.end(2, false);
    assert.equal(engine.submitFrame, sent);
  });

  it("works while the students are locked and leaves nothing on the board; no item is created", async () => {
    const { clock, engine, pointer, areas } = setup({ tool: "submit" }, "student", true);
    const before = engine.items.size;
    pointer.down(1, 50, 60, "touch");
    pointer.move(1, 250, 160, "touch");
    pointer.end(1, false);
    await clock.advance(100);
    assert.ok(areas.at(-1));
    assert.equal(engine.items.size, before);
    assert.equal(engine.queued.length, 0);
  });

  it("under 16 board units on a side, cut by the system or dropped by a second finger — no question and no frame", () => {
    const small = setup({ tool: "submit" });
    small.view.setView({ x: 0, y: 0, scale: 4 });
    small.pointer.down(1, 40, 40, "touch");
    // 60 × 400 points on screen, 15 × 100 on the board.
    small.pointer.move(1, 100, 440, "touch");
    small.pointer.end(1, false);
    assert.deepEqual(small.areas, [null]);
    assert.equal(small.engine.submitFrame, null);

    const cut = setup({ tool: "submit" });
    cut.pointer.down(1, 40, 40, "touch");
    cut.pointer.move(1, 200, 200, "touch");
    cut.pointer.end(1, true);
    assert.deepEqual(cut.areas, [null]);
    assert.equal(cut.engine.submitFrame, null);

    const pinched = setup({ tool: "submit" });
    pinched.pointer.down(1, 40, 40, "touch");
    pinched.pointer.move(1, 200, 200, "touch");
    pinched.pointer.down(2, 300, 300, "touch");
    assert.equal(pinched.engine.submitFrame, null);
    pinched.pointer.end(2, false);
    pinched.pointer.end(1, false);
    assert.deepEqual(pinched.areas, [null]);
  });

  it("after a stylus was seen a finger moves the board, the stylus frames", () => {
    const { view, engine, pointer, areas } = setup({ tool: "submit" });
    pointer.down(1, 50, 60, "pen");
    pointer.move(1, 250, 160, "pen");
    pointer.end(1, false);
    assert.ok(areas.at(-1));
    const frame = engine.submitFrame;
    pointer.down(2, 10, 10, "touch");
    pointer.move(2, 60, 30, "touch");
    pointer.end(2, false);
    assert.deepEqual([view.view.x, view.view.y], [50, 20]);
    assert.equal(engine.submitFrame, frame, "the frame stays on the sheet while it is moved");
  });
});
