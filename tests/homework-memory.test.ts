/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import {
  forgetHomeworkMemory,
  handDraftSeed,
  lastDeadline,
  rememberDeadline,
  rememberWish,
  subscribeLastDeadline,
  peekDraftSeed,
  takeDraftSeed,
  wishOf,
} from "../src/services/homework-memory";

const NOW = Date.parse("2026-12-26T12:00:00.000Z");
const LATER = "2026-12-30T17:00:00.000Z";

describe("what a teacher typed into the last homework", () => {
  beforeEach(() => forgetHomeworkMemory());

  it("offers the last deadline until it has passed", () => {
    assert.equal(lastDeadline(NOW), null);
    rememberDeadline("2026-12-29T17:00:00.000Z");
    rememberDeadline(LATER);
    assert.equal(lastDeadline(NOW), LATER);
    assert.equal(lastDeadline(Date.parse(LATER)), null);
    rememberDeadline("not a date");
    assert.equal(lastDeadline(NOW), LATER);
  });

  it("tells a form that is open about a new deadline, and only about a new one", () => {
    let told = 0;
    const stop = subscribeLastDeadline(() => (told += 1));
    rememberDeadline(LATER);
    rememberDeadline(LATER);
    assert.equal(told, 1);
    stop();
    rememberDeadline("2026-12-31T17:00:00.000Z");
    assert.equal(told, 1);
  });

  it("gives the beginning of a draft once", () => {
    const seed = { studentId: "s1", deadlineAt: LATER, note: "логарифмы", minutes: 30, numberIds: ["n1"] };
    handDraftSeed({ studentId: "s0" });
    handDraftSeed(seed);
    // Looked at while the form is being drawn — a drawing may be thrown away — and taken when it is on the screen.
    assert.deepEqual([peekDraftSeed(), peekDraftSeed()], [seed, seed]);
    assert.deepEqual(takeDraftSeed(), seed);
    assert.equal(peekDraftSeed(), null);
    assert.equal(takeDraftSeed(), null);
  });

  it("keeps the wish of every draft apart, and nothing after a sign-out", () => {
    rememberWish("p1", { note: "логарифмы", minutes: 30 });
    rememberWish("p2", { note: "", minutes: 60 });
    assert.deepEqual(wishOf("p1"), { note: "логарифмы", minutes: 30 });
    assert.equal(wishOf("p3"), null);
    rememberDeadline(LATER);
    handDraftSeed({ studentId: "s1" });
    forgetHomeworkMemory();
    assert.deepEqual([lastDeadline(NOW), takeDraftSeed(), wishOf("p1"), wishOf("p2")], [null, null, null, null]);
  });
});
