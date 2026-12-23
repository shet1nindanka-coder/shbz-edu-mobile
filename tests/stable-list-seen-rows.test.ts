// The memory of `useSeenRows` (95-sync-teacher-students §2.1): what stands on the screen after an answer, a write, a
// deletion and a change of the question.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dropSeenRow, putSeenRow, startSeen, takeFresh } from "@/components/stable-list/seen-rows";

type Row = { id: string; state: string };
const keyOf = (row: Row) => row.id;
const row = (id: string, state = "due"): Row => ({ id, state });
const shown = (memory: { rows: readonly Row[] }) => memory.rows.map((entry) => `${entry.id}:${entry.state}`);

describe("seen rows", () => {
  const first = [row("a", "overdue"), row("b"), row("c")];

  it("a shown row keeps its place and stays when the portion no longer holds it; new rows follow", () => {
    const memory = takeFresh(startSeen("k", first), [row("d", "overdue"), row("c", "ok"), row("a", "overdue")], keyOf, "k");
    assert.deepEqual(shown(memory), ["a:overdue", "b:due", "c:ok", "d:overdue"]);
  });

  it("the same answer is no news, also as another array of the same rows", () => {
    const memory = startSeen("k", first);
    assert.equal(takeFresh(memory, first, keyOf, "k"), memory);
    assert.equal(takeFresh(memory, [...first], keyOf, "k"), memory);
    const empty = startSeen<Row>("k", []);
    assert.equal(takeFresh(empty, [], keyOf, "k"), empty);
  });

  it("the row a write returned replaces the shown one, and the older answer in the cache does not cover it", () => {
    const written = putSeenRow(startSeen("k", first), row("a", "ok"), keyOf);
    assert.deepEqual(shown(written), ["a:ok", "b:due", "c:due"]);
    assert.equal(takeFresh(written, first, keyOf, "k"), written);
    // The reload no longer sends the student: he stays where he was.
    assert.deepEqual(shown(takeFresh(written, [first[1]!, first[2]!], keyOf, "k")), ["a:ok", "b:due", "c:due"]);
    // A row that is not shown is not added.
    assert.equal(putSeenRow(written, row("z"), keyOf), written);
  });

  it("a dropped item does not come back with a late answer, only with a new question", () => {
    const dropped = dropSeenRow(startSeen("k", first), "b", keyOf);
    assert.deepEqual(shown(dropped), ["a:overdue", "c:due"]);
    assert.deepEqual(shown(takeFresh(dropped, [row("b"), row("a")], keyOf, "k")), ["a:due", "c:due"]);
    assert.deepEqual(shown(takeFresh(dropped, [row("b"), row("a")], keyOf, "k2")), ["b:due", "a:due"]);
  });

  it("a new question starts afresh, in the server's order", () => {
    assert.deepEqual(shown(takeFresh(startSeen("k", first), [row("c")], keyOf, "all")), ["c:due"]);
  });
});
