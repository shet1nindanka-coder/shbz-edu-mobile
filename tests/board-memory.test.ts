// The whiteboard remembers where one was (people, round 3): the page, the following, the lines that can still be undone.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BoardEngine } from "@/screens/board/board-engine";
import { additionsLeft, additionsOf, forgetBoard, openingPage, recallBoard, rememberBoard, type BoardMemory } from "@/screens/board/board-memory";

import { BOARD_STATE, FakeBoardApi, ManualClock, openView, strokeItem } from "./board-support";

const memory = (patch: Partial<BoardMemory> = {}): BoardMemory => ({ page: 1, places: new Map(), following: true, added: [], ...patch });

describe("the memory of the board", () => {
  it("belongs to one person and one lesson, until the board closes", () => {
    rememberBoard("polina", "les_live", memory());
    assert.equal(recallBoard("polina", "les_live")?.page, 1);
    assert.equal(recallBoard("artem", "les_live"), null);
    assert.equal(recallBoard("polina", "les_other"), null);
    forgetBoard("polina", "les_live");
    assert.equal(recallBoard("polina", "les_live"), null);
  });

  it("opens at the own page of a leader and of a student who goes his own way, at the teacher's for one who follows", () => {
    const state = { pageCount: 3, teacherPage: 2 };
    assert.equal(openingPage({ role: "leader", memory: null, state }), 0);
    assert.equal(openingPage({ role: "leader", memory: memory(), state }), 1);
    assert.equal(openingPage({ role: "student", memory: null, state }), 2);
    assert.equal(openingPage({ role: "student", memory: memory(), state }), 2);
    assert.equal(openingPage({ role: "student", memory: memory({ following: false, page: 0 }), state }), 0);
    // The demo was reset meanwhile: there is no such page.
    assert.equal(openingPage({ role: "leader", memory: memory({ page: 9 }), state }), 2);
  });

  it("keeps «I have added this» only, and of it what is still there and is his own", () => {
    const data = strokeItem("a").data;
    assert.deepEqual(additionsOf([{ kind: "add", ids: ["a"] }, { kind: "remove", ids: ["b"] }, { kind: "update", id: "c", before: data, after: data }, { kind: "add", ids: ["d", "e"] }]), [["a"], ["d", "e"]]);
    const items = new Map([strokeItem("a"), strokeItem("e"), strokeItem("x", "teacher")].map((item) => [item.id, item]));
    assert.deepEqual(additionsLeft([["a"], ["d", "e"], ["gone"], ["x"]], items, "me"), [
      { kind: "add", ids: ["a"] },
      { kind: "add", ids: ["e"] },
    ]);
  });

  it("«Отменить» of the next visit takes off the last own line and touches nothing of the others", async () => {
    const clock = new ManualClock();
    const api = new FakeBoardApi();
    const open = () => new BoardEngine({ api, userId: "me", role: "student", clientId: "cSELF1", initial: { state: BOARD_STATE, items: [] }, timers: clock });
    const first = open();
    const line = first.create("STROKE", 0, strokeItem("one").data as never);
    assert.deepEqual(first.additions, [[line.id]]);

    // The page was drawn from an answer without that line; the read after it has it.
    const second = open();
    second.restoreAdditions(first.additions);
    assert.equal(second.getSnapshot().undo, 0);
    assert.deepEqual(second.additions, [[line.id]], "left before the read: not lost");
    api.board = openView([line, strokeItem("theirs", "teacher")]);
    second.handleEvent({ type: "connected" });
    await clock.advance(10);
    assert.equal(second.getSnapshot().undo, 1);
    assert.equal(second.getSnapshot().redo, 0);
    second.undo();
    assert.deepEqual([...second.items.keys()], ["theirs"]);
  });
});
