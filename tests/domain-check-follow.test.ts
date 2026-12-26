/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { NO_CHECK_WAIT, endedChecks, nextCheckWait } from "@/domain/check-follow";
import type { SolutionCheckStatus } from "@/domain/enums";

const list = (statuses: Record<string, SolutionCheckStatus | null>) => Object.entries(statuses).map(([id, latestCheckStatus]) => ({ id, latestCheckStatus }));

describe("following a check from another page", () => {
  it("a check has ended when it was running before and is not any more", () => {
    assert.deepEqual(endedChecks([], list({ a: "DONE", b: "PENDING", c: null })), { running: ["b"], ended: [] });
    assert.deepEqual(endedChecks(["a", "b"], list({ a: "CHECKING", b: "DONE" })), { running: ["a"], ended: ["b"] });
    assert.deepEqual(endedChecks(["a"], list({ a: "FAILED" })), { running: [], ended: ["a"] });
    // The teacher has cancelled the homework: there is no result to bring.
    assert.deepEqual(endedChecks(["a"], list({ b: "DONE" })), { running: [], ended: [] });
  });

  it("asks every 5 s, after three minutes of one wait every 15 s, and not at all without a check", () => {
    const at = 1_000_000;
    assert.equal(nextCheckWait(NO_CHECK_WAIT, list({ a: "DONE" }), at), NO_CHECK_WAIT);
    const started = nextCheckWait(NO_CHECK_WAIT, list({ a: "PENDING" }), at);
    assert.deepEqual(started, { ids: ["a"], seenAt: at, since: null, delayMs: 5000 });
    assert.equal(nextCheckWait(started, list({ a: "PENDING" }), at), started);
    const read = nextCheckWait(started, list({ a: "CHECKING" }), at + 5_000);
    assert.deepEqual(read, { ids: ["a"], seenAt: at, since: at + 5_000, delayMs: 5000 });
    assert.equal(nextCheckWait(read, list({ a: "CHECKING" }), at + 60_000), read);
    const long = nextCheckWait(read, list({ a: "CHECKING" }), at + 185_000);
    assert.equal(long.delayMs, 15_000);
    // One more hand-in is a new wait; one of two that has ended is not.
    const both = nextCheckWait(long, list({ a: "CHECKING", b: "PENDING" }), at + 200_000);
    assert.deepEqual(both, { ids: ["a", "b"], seenAt: at + 200_000, since: null, delayMs: 5000 });
    assert.deepEqual(nextCheckWait(both, list({ a: "DONE", b: "PENDING" }), at + 205_000), { ids: ["b"], seenAt: at + 200_000, since: at + 205_000, delayMs: 5000 });
    assert.equal(nextCheckWait(both, list({ a: "DONE", b: "DONE" }), at + 210_000), NO_CHECK_WAIT);
  });

  // A hand-in is written into the list without a read: its time is that of the read before.
  it("does not count the minutes that had passed since the last read of the list", () => {
    const readAt = 1_000_000;
    const handedIn = nextCheckWait(NO_CHECK_WAIT, list({ a: "PENDING" }), readAt);
    const first = nextCheckWait(handedIn, list({ a: "CHECKING" }), readAt + 305_000);
    assert.equal(first.delayMs, 5000);
    assert.equal(nextCheckWait(first, list({ a: "CHECKING" }), readAt + 305_000 + 179_000).delayMs, 5000);
    assert.equal(nextCheckWait(first, list({ a: "CHECKING" }), readAt + 305_000 + 180_000).delayMs, 15_000);
  });
});
