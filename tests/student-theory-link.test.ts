// The `?topic=` link of «Теория» (93-sync-student §3.8): every arrival is followed, a second link to the
// same topic too, although a tab keeps its params (the screen sees the same prop again).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  shouldDropTheoryLink,
  theoryLinkStep,
  type TheoryLinkState,
} from "../src/screens/student/study/theory-link";

const LIBRARY = new Set(["top_linear", "top_derivative"]);
const known = (id: string) => LIBRARY.has(id);
const fresh: TheoryLinkState = { followedId: null, litId: null };
const lit: TheoryLinkState = { followedId: "top_derivative", litId: "top_derivative" };
const over: TheoryLinkState = { followedId: "top_derivative", litId: null };

describe("theoryLinkStep", () => {
  it("follows a link while the tab is in front, once the library knows the topic", () => {
    assert.deepEqual(theoryLinkStep(fresh, { topicId: "top_derivative", focused: true, known }), { kind: "follow", topicId: "top_derivative" });
    assert.equal(theoryLinkStep(fresh, { topicId: "top_derivative", focused: true, known: () => false }), null);
    assert.equal(theoryLinkStep(fresh, { topicId: "top_missing", focused: true, known }), null);
    assert.equal(theoryLinkStep(fresh, { topicId: undefined, focused: true, known }), null);
  });

  it("waits for the tab to be in front", () => {
    assert.equal(theoryLinkStep(fresh, { topicId: "top_derivative", focused: false, known }), null);
  });

  it("does not follow the same link again while it is lit or still in the address", () => {
    assert.equal(theoryLinkStep(lit, { topicId: "top_derivative", focused: true, known }), null);
    assert.equal(theoryLinkStep(over, { topicId: "top_derivative", focused: true, known }), null);
  });

  it("follows a link to another topic at once", () => {
    assert.deepEqual(theoryLinkStep(over, { topicId: "top_linear", focused: true, known }), { kind: "follow", topicId: "top_linear" });
  });

  it("forgets the followed link once its param is gone or the tab was left, never while it is lit", () => {
    assert.deepEqual(theoryLinkStep(over, { topicId: undefined, focused: true, known }), { kind: "forget" });
    assert.deepEqual(theoryLinkStep(over, { topicId: "top_derivative", focused: false, known }), { kind: "forget" });
    assert.equal(theoryLinkStep(lit, { topicId: undefined, focused: true, known }), null);
    assert.equal(theoryLinkStep(lit, { topicId: "top_derivative", focused: false, known }), null);
  });

  it("a second link to the same topic is followed (left during the fill, then the link again)", () => {
    // The fill went out in the background: the link is forgotten while the tab is not in front…
    let state: TheoryLinkState = over;
    assert.deepEqual(theoryLinkStep(state, { topicId: "top_derivative", focused: false, known }), { kind: "forget" });
    state = { ...state, followedId: null };
    assert.equal(theoryLinkStep(state, { topicId: "top_derivative", focused: false, known }), null);
    // …and the same link, arriving as the same prop, is followed again.
    assert.deepEqual(theoryLinkStep(state, { topicId: "top_derivative", focused: true, known }), { kind: "follow", topicId: "top_derivative" });
  });
});

describe("shouldDropTheoryLink", () => {
  it("drops the followed param once the fill is gone, while the tab is in front", () => {
    assert.equal(shouldDropTheoryLink(over, { topicId: "top_derivative", focused: true }), true);
    assert.equal(shouldDropTheoryLink(lit, { topicId: "top_derivative", focused: true }), false);
    // A replace from the background would switch tabs.
    assert.equal(shouldDropTheoryLink(over, { topicId: "top_derivative", focused: false }), false);
  });

  it("leaves a param it did not follow, and an address without one", () => {
    assert.equal(shouldDropTheoryLink(fresh, { topicId: "top_missing", focused: true }), false);
    assert.equal(shouldDropTheoryLink(over, { topicId: "top_linear", focused: true }), false);
    assert.equal(shouldDropTheoryLink(over, { topicId: undefined, focused: true }), false);
  });
});
