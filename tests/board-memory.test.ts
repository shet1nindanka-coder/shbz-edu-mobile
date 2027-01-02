// The whiteboard remembers where one was (people, round 3): the sheet, how he was led, the lines that can still be undone. Where it opens —
// `tests/board-follow.test.ts`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BoardEngine } from "@/screens/board/board-engine";
import { additionsLeft, additionsOf, forgetBoard, recallBoard, rememberBoard, type BoardMemory } from "@/screens/board/board-memory";

import { BOARD_STATE, FakeBoardApi, ManualClock, openView, strokeItem } from "./board-support";

const memory = (patch: Partial<BoardMemory> = {}): BoardMemory => ({ page: 1, places: new Map(), state: "F", ownSheet: null, photo: null, added: [], ...patch });

describe("the memory of the board", () => {
  it("belongs to one person and one lesson, until the board closes", () => {
    rememberBoard("polina", "les_live", memory());
    assert.equal(recallBoard("polina", "les_live")?.page, 1);
    assert.equal(recallBoard("artem", "les_live"), null);
    assert.equal(recallBoard("polina", "les_other"), null);
    forgetBoard("polina", "les_live");
    assert.equal(recallBoard("polina", "les_live"), null);
  });

  it("keeps «I have added this» only, and of it what is still there and is his own", () => {
    const data = strokeItem("a").data;
    const step = (kind: "add" | "remove", ids: string[], page = 0) => ({ kind, ids, page });
    assert.deepEqual(additionsOf([step("add", ["a"]), step("remove", ["b"]), { kind: "updates", changes: [{ id: "c", before: data, after: data }], page: 0 }, step("add", ["d", "e"])]), [["a"], ["d", "e"]]);
    const items = new Map([strokeItem("a"), strokeItem("e", "me", 1), strokeItem("x", "teacher")].map((item) => [item.id, item]));
    assert.deepEqual(additionsLeft([["a"], ["d", "e"], ["gone"], ["x"]], items, "me"), [
      { kind: "add", ids: ["a"], page: 0 },
      { kind: "add", ids: ["e"], page: 1 },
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
