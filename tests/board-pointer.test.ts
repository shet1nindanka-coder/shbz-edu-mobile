// The touches of the whiteboard that 95-sync-whiteboard changed: the selection rectangle outlines what it takes (C3), the
// laser is let go with the touch (C4), the frame of «Сдать» (A1.4) — with a second finger, a palm and a stylus around. And the A4 sheet of
// 101-sync-board §2.3: a pen beside it moves it, a line ends with the paper, nothing leaves it, and what counts as work done.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { WhiteboardPresenceUpdate } from "../src/api/types";
import { itemBounds, strokeBounds, unionBounds, type Box, type StrokeData, type TextData, type WhiteboardItem } from "../src/domain/whiteboard";
import type { SheetOwners } from "../src/domain/whiteboard-owners";
import { SHEET, SHEET_BLEED, fitsSheet } from "../src/domain/whiteboard-sheet";
import { BoardEngine } from "../src/screens/board/board-engine";
import { BoardPointer, afterHandIn, toolInForce, type BoardPointerUi, type BoardTool } from "../src/screens/board/board-pointer";
import { BoardPresence } from "../src/screens/board/board-presence";
import { BoardViewStore } from "../src/screens/board/board-view";
import { BOARD_STATE, FakeBoardApi, ManualClock } from "./board-support";

const line = (id: string, x: number, y: number, authorId = "me"): WhiteboardItem => {
  const data: StrokeData = { tool: "pen", color: "#1f2328", width: 4, points: [x, y, x + 40, y] };
  return { id, page: 0, kind: "STROKE", authorId, data, createdAt: "2026-12-21T09:00:00.000Z" };
};

function setup(ui: Partial<BoardPointerUi> = {}, role: "leader" | "student" = "student", locked = false, more: { items?: WhiteboardItem[]; owners?: SheetOwners } = {}) {
  const clock = new ManualClock();
  const sent: WhiteboardPresenceUpdate[] = [];
  const api = new FakeBoardApi();
  const engine = new BoardEngine({
    api,
    userId: "me",
    role,
    clientId: "cSELF1",
    initial: {
      state: { ...BOARD_STATE, studentsLocked: locked, owners: more.owners ?? [] },
      items: [line("mine", 100, 100), line("far", 300, 300), line("theirs", 100, 130, "teacher"), ...(more.items ?? [])],
    },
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
    moved: () => told.push("moved"),
    workDone: () => told.push("workDone"),
    released: () => told.push("released"),
    viewChanged: () => undefined,
    boundsOf: itemBounds,
    setSubmitArea: (area) => areas.push(area),
    erasedNothing: () => told.push("erasedNothing"),
    tappedForeign: (item) => told.push(item.id),
    tapped: (item) => told.push(`tapped ${item.id}`),
  });
  /** One finger through the points, and up. */
  const draw = (...points: (readonly [number, number])[]) => {
    pointer.down(1, points[0][0], points[0][1], "touch");
    for (const [x, y] of points.slice(1)) pointer.move(1, x, y, "touch");
    pointer.end(1, false);
  };
  const last = () => [...engine.items.values()].at(-1)!;
  return { api, clock, engine, presence, view, pointer, ui: base, sent, selected, areas, told, draw, last };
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
      pointer.move(1, 60, 100, "touch");
      assert.equal(view.view.x - before, -40);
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

  it("is the hand on the sheet of another student, «Сдать» included; «Выбрать» and the laser stay", () => {
    const there = { submit: true, draw: false, foreign: true };
    assert.deepEqual((["pen", "highlighter", "eraser", "shape", "submit", "select", "laser"] as const).map((tool) => toolInForce(tool, there)), ["hand", "hand", "hand", "hand", "hand", "select", "laser"]);
  });

  it("is the hand on the sheet the teacher has led him to while his framed solution waits on its own: only «Сдать»", () => {
    const led = { submit: true, draw: true, led: true };
    assert.deepEqual((["submit", "pen", "eraser"] as const).map((tool) => toolInForce(tool, led)), ["hand", "pen", "eraser"]);
  });
});

describe("a pen in the hand, and a condition under the finger", () => {
  const text: TextData = { x: 100, y: 300, text: "№ 5", color: "#1f2328", size: 16, card: true, w: 200 };
  const card: WhiteboardItem = { id: "card", page: 0, kind: "TEXT", authorId: "teacher", data: text, createdAt: "2026-12-21T09:00:00.000Z" };

  // The board opens with a pen, and on a phone the statement is in letters of 6 points: Артём tapped it, and a dot lay on the logarithm for everybody.
  it("a tap opens it large and leaves no dot, here or at the others'; it is no work", async () => {
    for (const tool of ["pen", "highlighter"] as const) {
      for (const role of ["student", "leader"] as const) {
        const board = setup({ tool }, role, false, { items: [card] });
        board.pointer.down(1, 150, 310, "touch");
        assert.equal(board.engine.getLive().ownStroke, null);
        board.pointer.move(1, 151, 311, "touch");
        await board.clock.advance(200);
        board.pointer.end(1, false);
        await board.clock.advance(200);
        assert.deepEqual(board.told, ["tapped card", "released"], `${tool} ${role}`);
        assert.equal(board.engine.items.size, 4);
        assert.deepEqual([board.api.live, board.api.applied], [[], []]);
      }
    }
  });

  it("a line led over it is drawn from where the finger came down; a stylus and free paper are as ever", () => {
    const board = setup({ tool: "pen" }, "student", false, { items: [card] });
    board.draw([150, 310], [170, 330], [190, 310]);
    assert.deepEqual((board.last().data as StrokeData).points, [150, 310, 170, 330, 190, 310]);
    assert.deepEqual(board.told, ["workDone", "released"]);
    board.pointer.down(1, 150, 310, "pen");
    board.pointer.end(1, false);
    assert.equal(board.engine.items.size, 6, "a dot of the stylus");
    const paper = setup({ tool: "pen" }, "student", false, { items: [card] });
    paper.draw([150, 500]);
    assert.equal(paper.engine.items.size, 5);
  });

  it("the sheet was turned under the finger, or it was the first of two: nothing is opened", () => {
    const turned = setup({ tool: "pen" }, "student", false, { items: [card] });
    turned.pointer.down(1, 150, 310, "touch");
    assert.equal(turned.pointer.working, false, "it keeps nobody");
    turned.pointer.sheetChanged();
    turned.pointer.end(1, false);
    const two = setup({ tool: "pen" }, "student", false, { items: [card] });
    two.pointer.down(1, 150, 310, "touch");
    two.pointer.down(2, 250, 310, "touch");
    two.pointer.end(1, false);
    two.pointer.end(2, false);
    for (const { told, engine } of [turned, two]) {
      assert.ok(!told.includes("tapped card"));
      assert.equal(engine.items.size, 4);
    }
  });

  // The finger rests on the condition; the teacher switches the drawing off, or the other hand takes the eraser. Every move after it was an endless call.
  it("the pen is gone from the hand before the finger moves: it moves the sheet and draws nothing", () => {
    for (const [tool, locked] of [["eraser", false], ["hand", true], ["pen", true]] as const) {
      const board = setup({ tool: "pen" }, "student", false, { items: [card] });
      const before = board.view.view;
      board.pointer.down(1, 110, 310, "touch");
      if (locked) board.engine.handleEvent({ type: "state", clientId: "cT", actorId: "teacher", state: { ...BOARD_STATE, studentsLocked: true } });
      board.pointer.setUi({ ...board.ui, tool });
      board.pointer.move(1, 110, 300, "touch");
      board.pointer.move(1, 110, 280, "touch");
      assert.equal(board.view.view.y, before.y - 20, `${tool} ${locked}`);
      board.pointer.end(1, false);
      assert.deepEqual(board.told, ["moved", "released"]);
      assert.equal(board.engine.items.size, 4);
    }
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
  it("what he has done is said as the finger is lifted, once, and then that it is lifted", () => {
    const done: [BoardTool, readonly (readonly [number, number])[]][] = [
      ["pen", [[200, 400], [240, 410]]],
      ["pen", [[200, 400]]],
      ["highlighter", [[200, 400], [240, 410]]],
      ["shape", [[200, 400], [260, 460]]],
      ["eraser", [[110, 100], [115, 102]]],
      ["select", [[110, 100], [160, 140]]],
      ["select", [[60, 60], [200, 120]]],
      ["submit", [[200, 400], [300, 500]]],
    ];
    for (const [tool, points] of done) {
      const board = setup({ tool });
      board.draw(...points);
      assert.deepEqual(board.told, ["workDone", "released"], tool);
    }
  });

  it("an empty tap, the laser, a gesture the system has cut are no work", () => {
    for (const tool of ["shape", "eraser", "select", "submit", "laser", "hand"] as const) {
      const board = setup({ tool });
      board.draw([250, 450]);
      assert.deepEqual(board.told, ["released"], tool);
    }
    const laser = setup({ tool: "laser" });
    laser.draw([250, 450], [280, 470]);
    assert.deepEqual(laser.told, ["released"]);
    const cut = setup({ tool: "pen" });
    cut.pointer.down(1, 200, 400, "touch");
    cut.pointer.move(1, 260, 410, "touch");
    cut.pointer.end(1, true);
    assert.deepEqual(cut.told, ["released"]);
    assert.equal(cut.engine.items.size, 3);
  });

  it("to scroll and to zoom end the following at once, a tremble of the finger does not", () => {
    const pan = setup({ tool: "hand" });
    pan.pointer.down(1, 200, 400, "touch");
    pan.pointer.move(1, 202, 401, "touch");
    assert.deepEqual([pan.told, pan.view.view.x], [[], 0]);
    pan.pointer.move(1, 180, 401, "touch");
    assert.deepEqual([pan.told, pan.view.view.x], [["moved"], -20]);
    pan.pointer.end(1, false);
    assert.deepEqual(pan.told, ["moved", "released"]);
    const pinch = setup({ tool: "pen" });
    pinch.pointer.down(1, 200, 400, "touch");
    pinch.pointer.down(2, 260, 400, "touch");
    assert.deepEqual(pinch.told, ["moved"]);
    // The teacher has called him in the meantime, and he follows: he zooms this sheet himself now.
    pinch.pointer.move(2, 280, 400, "touch");
    assert.deepEqual(pinch.told, ["moved", "moved"]);
  });

  it("is working while it writes, rubs out, moves or frames; busy whenever it is on the sheet", () => {
    for (const [tool, working] of [["pen", true], ["eraser", true], ["shape", true], ["select", true], ["submit", true], ["laser", false], ["hand", false]] as const) {
      const { pointer } = setup({ tool });
      assert.deepEqual([pointer.busy, pointer.working], [false, false]);
      pointer.down(1, 110, 100, "touch");
      assert.deepEqual([pointer.busy, pointer.working], [true, working], tool);
      pointer.end(1, false);
      assert.deepEqual([pointer.busy, pointer.working], [false, false]);
    }
  });

  it("a second finger in the middle of a stroke: the line, the shape and the frame go, what was rubbed out or moved stays so; nothing counts as work", () => {
    for (const tool of ["pen", "shape", "select", "submit"] as const) {
      const board = setup({ tool });
      board.pointer.down(1, 200, 400, "touch");
      board.pointer.move(1, 260, 460, "touch");
      board.pointer.down(2, 300, 400, "touch");
      board.pointer.end(1, false);
      board.pointer.end(2, false);
      assert.deepEqual(board.told, ["moved", "released"], tool);
      assert.equal(board.engine.items.size, 3, tool);
      assert.deepEqual([board.engine.getLive().ownStroke, board.engine.marquee, board.engine.submitFrame], [null, null, null], tool);
      assert.equal(board.engine.queued.length, 0, tool);
    }
    const rubbed = setup({ tool: "eraser" });
    rubbed.pointer.down(1, 110, 100, "touch");
    rubbed.pointer.down(2, 300, 400, "touch");
    assert.equal(rubbed.engine.items.has("mine"), false);
    assert.equal(rubbed.engine.getSnapshot().undo, 1);
    const moved = setup({ tool: "select" });
    moved.pointer.down(1, 110, 100, "touch");
    moved.pointer.move(1, 150, 140, "touch");
    moved.pointer.down(2, 300, 400, "touch");
    assert.equal(itemBounds(moved.engine.items.get("mine")!).minX, 138);
    assert.equal(moved.engine.getSnapshot().undo, 1);
  });

  it("the line of a stylus goes on under a palm", () => {
    const { pointer, last } = setup({ tool: "pen" });
    pointer.down(1, 200, 400, "pen");
    pointer.move(1, 240, 420, "pen");
    pointer.down(2, 300, 600, "touch");
    pointer.move(2, 320, 640, "touch");
    pointer.move(1, 280, 440, "pen");
    pointer.end(1, false);
    assert.deepEqual((last().data as StrokeData).points, [200, 400, 240, 420, 280, 440]);
  });

  it("the sheets were turned while it was scrolled: the finger goes on with the new one from where that stands", () => {
    const { pointer, told, view } = setup({ tool: "hand" });
    pointer.down(1, 200, 400, "touch");
    pointer.move(1, 150, 400, "touch");
    view.setView({ x: -200, y: 0, scale: 1 });
    told.length = 0;
    pointer.sheetChanged();
    pointer.move(1, 140, 400, "touch");
    assert.equal(view.view.x, -210);
    assert.deepEqual(told, ["moved"], "called here, he follows; now he has scrolled himself");
  });

  // 101-sync-contract §18.3, 7: from where it had been as the finger came down the sheet leapt back.
  it("somebody else has moved the sheet under the fingers — the teacher whom he follows, a call —: they go on from where it is, and he follows nobody", () => {
    const { pointer, view, told } = setup({ tool: "hand" });
    pointer.down(1, 200, 500, "touch");
    // The finger rests, and he still follows.
    view.setView({ x: -50, y: -200, scale: 1 }, true);
    pointer.move(1, 200, 490, "touch");
    assert.deepEqual([view.view, told.splice(0)], [{ x: -50, y: -210, scale: 1 }, ["moved"]]);
    // The call in the middle of it.
    view.setView({ x: -50, y: -400, scale: 1 }, true);
    pointer.move(1, 200, 489, "touch");
    pointer.move(1, 200, 484, "touch");
    assert.deepEqual([view.view, told.splice(0)], [{ x: -50, y: -405, scale: 1 }, ["moved"]]);

    pointer.down(2, 300, 484, "touch");
    view.setView({ x: -50, y: -300, scale: 1 }, true);
    pointer.move(2, 300, 484, "touch");
    pointer.move(1, 200, 474, "touch");
    pointer.move(2, 300, 474, "touch");
    assert.equal(Math.round(view.view.y), -310);
  });

  it("a stylus comes down beside the palm while a solution is being handed in: nothing begins, and the sheet knows that no finger holds it", () => {
    const { pointer, told, ui } = setup({ tool: "submit" });
    pointer.down(1, 200, 300, "touch");
    pointer.setUi({ ...ui, submitBusy: true });
    pointer.down(2, 220, 300, "pen");
    assert.deepEqual([pointer.busy, told], [false, ["released"]]);
  });

  it("the eraser over somebody else's line says so once per touch, and is silent when it has rubbed out his own", () => {
    const foreign = setup({ tool: "eraser" });
    foreign.pointer.down(1, 105, 130, "touch");
    foreign.pointer.move(1, 120, 130, "touch");
    foreign.pointer.move(1, 130, 130, "touch");
    assert.deepEqual(foreign.told, [], "not in the middle of the touch");
    foreign.pointer.end(1, false);
    assert.deepEqual(foreign.told, ["erasedNothing", "released"]);
    assert.ok(foreign.engine.items.has("theirs"));

    const both = setup({ tool: "eraser" });
    both.pointer.down(1, 105, 130, "touch");
    both.pointer.move(1, 105, 100, "touch");
    both.pointer.end(1, false);
    assert.equal(both.engine.items.has("mine"), false);
    assert.deepEqual(both.told, ["workDone", "released"]);
    const paper = setup({ tool: "eraser" });
    paper.pointer.down(1, 200, 500, "touch");
    paper.pointer.end(1, false);
    assert.deepEqual(paper.told, ["released"]);
  });

  it("a tap with «Выбрать» on what is not his names it; a drag from there still draws the rectangle", async () => {
    const tapped = setup({ tool: "select" });
    tapped.pointer.down(1, 110, 130, "touch");
    tapped.pointer.end(1, false);
    assert.deepEqual(tapped.told, ["theirs", "released"]);
    const dragged = setup({ tool: "select" });
    dragged.pointer.down(1, 110, 130, "touch");
    dragged.pointer.move(1, 160, 90, "touch");
    dragged.pointer.end(1, false);
    assert.deepEqual(dragged.told, ["workDone", "released"]);
    assert.deepEqual(dragged.selected.at(-1), ["mine"]);
  });

  it("«Двигать»: a tap opens what lies there, a scroll that begins on it does not, nor does a palm beside a stylus", () => {
    const text: TextData = { x: 100, y: 300, text: "№ 5", color: "#1f2328", size: 16, card: true, w: 200 };
    const card: WhiteboardItem = { id: "card", page: 0, kind: "TEXT", authorId: "teacher", data: text, createdAt: "2026-12-21T09:00:00.000Z" };
    for (const role of ["student", "leader"] as const) {
      const board = setup({ tool: "hand" }, role, false, { items: [card] });
      board.draw([150, 310]);
      board.draw([150, 310], [150, 250]);
      assert.deepEqual(board.told.filter((entry) => entry.startsWith("tapped")), ["tapped card"], role);
    }
    const pen = setup({ tool: "pen" }, "leader", false, { items: [card] });
    pen.pointer.down(1, 300, 200, "pen");
    pen.pointer.end(1, false);
    pen.draw([150, 310]);
    assert.ok(!pen.told.some((entry) => entry.startsWith("tapped")));
  });
});

describe("the A4 sheet (owner 01.01.2027)", () => {
  /** The right half of the sheet with its edge in sight: world = screen / 1 + 500. */
  const atEdge = (ui: Partial<BoardPointerUi>, role: "leader" | "student" = "leader") => {
    const board = setup(ui, role);
    board.view.setInsets({ top: 0, bottom: 0, side: 60 });
    board.view.setView({ x: -500, y: 0, scale: 1 });
    assert.equal(board.view.view.x, -500);
    return board;
  };

  it("a pen, a finger and a mouse put down beside it move it, whatever draws; «Выбрать», the eraser and «Сдать» work from there", () => {
    for (const tool of ["pen", "highlighter", "shape"] as const) {
      for (const type of ["pen", "touch", "mouse"] as const) {
        const { pointer, engine, view, told } = atEdge({ tool });
        pointer.down(1, 360, 200, type);
        pointer.move(1, 380, 200, type);
        pointer.end(1, false);
        assert.equal(engine.items.size, 3, `${tool} ${type}`);
        assert.equal(view.view.x, -480);
        assert.deepEqual(told, ["moved", "released"]);
      }
    }
    const frame = atEdge({ tool: "submit" }, "student");
    frame.draw([390, 100], [300, 200]);
    assert.deepEqual(frame.areas.at(-1)?.box, { minX: 800, minY: 100, maxX: 840, maxY: 200 }, "the frame is cut by the sheet");
    const beside = atEdge({ tool: "submit" }, "student");
    beside.draw([360, 100], [390, 200]);
    assert.deepEqual([beside.areas, beside.engine.submitFrame], [[null], null], "all of it on the desk");
    const rubbed = setup({ tool: "eraser" }, "leader", false, { items: [line("end", 820, 100)] });
    rubbed.view.setInsets({ top: 0, bottom: 0, side: 60 });
    rubbed.view.setView({ x: -500, y: 0, scale: 1 });
    rubbed.draw([355, 100]);
    assert.equal(rubbed.engine.items.has("end"), false, "the end of a line that lies in the bleed");
  });

  it("a line led over the edge goes on for a centimetre and no further: the paper cuts it there", () => {
    const { draw, last, engine } = atEdge({ tool: "pen" });
    draw([300, 100], [335, 110], [399, 130]);
    const { points } = last().data as StrokeData;
    assert.equal(points[0], 800);
    assert.equal(strokeBounds(points).maxX, SHEET.width + SHEET_BLEED);
    assert.equal(engine.queued.length, 1);
  });

  it("a shape stops growing at the edge", () => {
    for (const shapeKind of ["rect", "ellipse", "arrow"] as const) {
      const { draw, last } = atEdge({ tool: "shape", shapeKind });
      draw([300, 100], [330, 130], [395, 180]);
      assert.ok(fitsSheet(strokeBounds((last().data as StrokeData).points)), shapeKind);
    }
  });

  it("what is selected does not leave it, moved or made larger", () => {
    const moved = setup({ tool: "select" }, "leader");
    moved.draw([110, 100], [-500, -500]);
    const at = itemBounds(moved.engine.items.get("mine")!);
    assert.deepEqual([at.minX, at.minY], [0, 0]);
    const both = unionBounds([itemBounds(line("a", 100, 100)), itemBounds(line("b", 300, 300))])!;
    const scaled = setup({ tool: "select", selectedIds: ["mine", "far"], selectionBox: both }, "leader");
    scaled.draw([both.maxX, both.maxY], [5000, 5000]);
    const after = unionBounds(["mine", "far"].map((id) => itemBounds(scaled.engine.items.get(id)!)))!;
    assert.ok(after.maxX <= SHEET.width + 0.5 && after.maxX > 830, String(after.maxX));
  });

  it("on the sheet of another student the pen moves the sheet", () => {
    const { draw, engine, view } = setup({ tool: "pen", page: 1 }, "student", false, { owners: [null, { id: "artem", name: "Артём К." }] });
    draw([200, 300], [150, 300]);
    assert.equal(engine.items.size, 3);
    assert.equal(view.view.x, -50);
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

  // Called to the teacher's sheet with «Сдать» in his hand, he touched it once to scroll: his framed solution was not framed any more.
  it("one that waits on another sheet goes only for a new one that is really drawn", () => {
    const waiting = { page: 3, box: { minX: 0, minY: 0, maxX: 50, maxY: 50 } };
    const acts: Record<string, (pointer: BoardPointer) => void> = {
      tap: (pointer) => pointer.end(1, false),
      tremble: (pointer) => {
        pointer.move(1, 55, 66, "touch");
        pointer.end(1, false);
      },
      cut: (pointer) => {
        pointer.move(1, 250, 160, "touch");
        pointer.end(1, true);
      },
      pinch: (pointer) => pointer.down(2, 250, 160, "touch"),
    };
    for (const [name, act] of Object.entries(acts)) {
      const { engine, pointer, areas } = setup({ tool: "submit" });
      engine.setSubmitFrame(waiting);
      pointer.down(1, 50, 60, "touch");
      act(pointer);
      assert.deepEqual([engine.submitFrame, areas], [waiting, []], name);
    }
    const { engine, pointer, areas } = setup({ tool: "submit" });
    engine.setSubmitFrame(waiting);
    pointer.down(1, 50, 60, "touch");
    pointer.move(1, 250, 160, "touch");
    pointer.end(1, false);
    assert.deepEqual(areas, [{ page: 0, box: { minX: 50, minY: 60, maxX: 250, maxY: 160 } }]);
    assert.deepEqual(engine.submitFrame, areas[0]);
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
    pointer.move(2, 140, 40, "touch");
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
    pointer.move(2, -40, -10, "touch");
    pointer.end(2, false);
    assert.deepEqual([view.view.x, view.view.y], [-50, -20]);
    assert.equal(engine.submitFrame, frame, "the frame stays on the sheet while it is moved");
  });
});
