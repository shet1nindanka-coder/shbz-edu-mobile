// What a list in portions shows while more of it, or something else, is asked for (`src/components/list-portions`).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { listPageOf, rememberAnswer, type ListPageQuery } from "../src/components/list-portions/logic";

describe("a list in portions", () => {
  type Page = { students: string[] };
  const first: Page = { students: ["a"] };
  const more: Page = { students: ["a", "b"] };
  const query = (patch: Partial<ListPageQuery<Page>>): ListPageQuery<Page> => ({ data: undefined, isPlaceholderData: false, isError: false, error: null, fetchStatus: "idle", ...patch });

  it("a larger portion of the same question only spins its button", () => {
    const answered = rememberAnswer({ question: "q", data: undefined }, query({ data: first }), "q");
    assert.deepEqual(answered, { question: "q", data: first });
    const growing = listPageOf(answered, query({ data: first, isPlaceholderData: true, fetchStatus: "fetching" }), "q");
    assert.deepEqual(growing, { page: first, question: "q", switching: false, growing: true, growFailure: null });
    const grown = query({ data: more });
    assert.deepEqual(listPageOf(rememberAnswer(answered, grown, "q"), grown, "q"), { page: more, question: "q", switching: false, growing: false, growFailure: null });
  });

  it("a new question dims the rows of the previous one and keeps their key until it is answered", () => {
    const answered = { question: "q", data: first };
    const waiting = query({ data: first, isPlaceholderData: true, fetchStatus: "fetching" });
    assert.equal(rememberAnswer(answered, waiting, "other"), answered);
    assert.deepEqual(listPageOf(answered, waiting, "other"), { page: first, question: "q", switching: true, growing: false, growFailure: null });
    // It failed: the rows of another question are not an answer to it.
    assert.equal(listPageOf(answered, query({ isError: true, error: "x" }), "other").page, undefined);
  });

  it("a portion that did not arrive leaves the rows and says why", () => {
    const answered = { question: "q", data: first };
    const failed = listPageOf(answered, query({ isError: true, error: "boom" }), "q");
    assert.deepEqual(failed, { page: first, question: "q", switching: false, growing: false, growFailure: { error: "boom" } });
    // Offline the request is parked, not failed: the button must not spin until the connection is back.
    const parked = listPageOf(answered, query({ data: first, isPlaceholderData: true, fetchStatus: "paused" }), "q");
    assert.deepEqual([parked.growing, parked.growFailure], [false, { error: null }]);
    // A failed refresh of shown rows is another thing (`refreshFailureOf`), not a portion.
    assert.equal(listPageOf(answered, query({ data: first, isError: true, error: "boom" }), "q").growFailure, null);
  });
});
