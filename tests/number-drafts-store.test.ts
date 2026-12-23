// The typed, unsaved texts of the numbers of a topic (docs/spec/98-sync-contract.md R31): `src/services/number-drafts`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import {
  clearNumberDrafts,
  keepNumberDrafts,
  numberDraftsOf,
  readNumberDraft,
  subscribeNumberDrafts,
  writeNumberDraft,
} from "@/services/number-drafts/number-drafts-store";

/** What stands in the fields of a number and what is saved. */
const texts = (id: string, patch: Partial<Parameters<typeof writeNumberDraft>[1]> = {}): Parameters<typeof writeNumberDraft>[1] => ({
  id,
  savedConditionLatex: "$x = 1$",
  draftConditionLatex: "$x = 1$",
  savedAnswerLatex: null,
  draftAnswerLatex: "",
  ...patch,
});

describe("number drafts", () => {
  beforeEach(() => clearNumberDrafts());

  it("remembers only what differs from the saved text, per topic", () => {
    writeNumberDraft("t1", texts("n1", { draftConditionLatex: "$x = 2$" }));
    writeNumberDraft("t1", texts("n2"));
    assert.deepEqual(readNumberDraft("t1", "n1"), { condition: "$x = 2$", answer: null });
    assert.deepEqual([readNumberDraft("t1", "n2"), readNumberDraft("t2", "n1")], [null, null]);
    assert.deepEqual([...numberDraftsOf("t1").keys()], ["n1"]);
  });

  it("a save, a deletion and «↺» are the same call: nothing is left to remember", () => {
    writeNumberDraft("t1", texts("n1", { draftConditionLatex: "$x = 2$", draftAnswerLatex: "2" }));
    writeNumberDraft("t1", texts("n1", { savedConditionLatex: "$x = 2$", draftConditionLatex: "$x = 2$", draftAnswerLatex: "2" }));
    assert.deepEqual(readNumberDraft("t1", "n1"), { condition: null, answer: "2" });
    writeNumberDraft("t1", texts("n1"));
    assert.equal(readNumberDraft("t1", "n1"), null);
  });

  it("gives an immutable snapshot: the same object until something changes, a new one after", () => {
    const calls: number[] = [];
    const unsubscribe = subscribeNumberDrafts(() => calls.push(numberDraftsOf("t1").size));
    writeNumberDraft("t1", texts("n1", { draftConditionLatex: "a" }));
    const first = numberDraftsOf("t1");
    writeNumberDraft("t1", texts("n1", { draftConditionLatex: "a" }));
    assert.equal(numberDraftsOf("t1"), first);
    writeNumberDraft("t1", texts("n2", { draftConditionLatex: "b" }));
    assert.notEqual(numberDraftsOf("t1"), first);
    assert.equal(first.size, 1);
    unsubscribe();
    writeNumberDraft("t1", texts("n3", { draftConditionLatex: "c" }));
    assert.deepEqual(calls, [1, 2]);
  });

  it("drops the numbers that left the topic and everything on a sign-out", () => {
    for (const id of ["n1", "n2"]) writeNumberDraft("t1", texts(id, { draftConditionLatex: "x" }));
    writeNumberDraft("t2", texts("n9", { draftAnswerLatex: "9" }));
    keepNumberDrafts("t1", ["n2", "n3"]);
    assert.deepEqual([...numberDraftsOf("t1").keys()], ["n2"]);
    keepNumberDrafts("t1", []);
    assert.equal(numberDraftsOf("t1").size, 0);
    clearNumberDrafts();
    assert.equal(numberDraftsOf("t2").size, 0);
  });
});
