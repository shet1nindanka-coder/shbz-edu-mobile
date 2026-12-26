// What a homework remembers of a hand-in that has not come through (people, round 5): until it is handed in, closed, or is about
// other photos; the reason is the server's own words or nothing.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { QueryClient } from "@tanstack/query-core";

import { ApiError } from "@/api/errors";
import { handInFailureStands, keepHandInFailure, serverReason, type HandInFailure } from "@/screens/student/work/hand-in-failure";
import { isPersistableQueryKey } from "@/services/query/persist-policy";

const failure: HandInFailure = { reason: null, checkId: "c1", photos: 2, spoken: false };

describe("a hand-in that has not come through", () => {
  it("stands while the page has the same last check and as many photos", () => {
    assert.equal(handInFailureStands(failure, { checkId: "c1", photos: 2 }), true);
    // Only the answer was lost: there is a newer check.
    assert.equal(handInFailureStands(failure, { checkId: "c2", photos: 0 }), false);
    // One more photo, one less: another hand-in.
    assert.equal(handInFailureStands(failure, { checkId: "c1", photos: 3 }), false);
    assert.equal(handInFailureStands({ ...failure, checkId: null }, { checkId: null, photos: 2 }), true);
    assert.equal(handInFailureStands(null, { checkId: "c1", photos: 2 }), false);
  });

  it("says what the server has said, and of a lost connection nothing: the strip on top does", () => {
    assert.equal(serverReason(new ApiError({ code: "rateLimited", status: 429, message: "Лимит на сегодня" })), "Лимит на сегодня");
    assert.equal(serverReason(ApiError.network("Нет связи")), null);
    assert.equal(serverReason(new Error("left")), null);
  });

  it("is kept beside the answers — a sign-out takes it along — and never on the disk", () => {
    const client = new QueryClient();
    keepHandInFailure(client, "hw", failure);
    const [query] = client.getQueryCache().getAll();
    assert.deepEqual(query?.state.data, failure);
    assert.equal(isPersistableQueryKey(query?.queryKey ?? []), false);
    client.clear();
    assert.equal(client.getQueryCache().getAll().length, 0);
  });
});
