// Which number of a set stays open when one is taken out, put back or added (docs/qa/round-03.md).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { answerScroll, leastScroll } from "@/screens/planner/shared/least-scroll";
import { neighbourOf, shownNumber } from "@/screens/planner/shared/number-pick";

const set = (...ids: string[]) => ids.map((homeworkNumberId) => ({ homeworkNumberId }));
const first = <T>(items: readonly T[]) => items[0] ?? null;

test("neighbourOf: the next tile, after the last one the one before it", () => {
  assert.equal(neighbourOf(["1", "2", "3"], "1"), "2");
  assert.equal(neighbourOf(["1", "2", "3"], "2"), "3");
  assert.equal(neighbourOf(["1", "2", "3"], "3"), "2");
  assert.equal(neighbourOf(["1"], "1"), null);
  assert.equal(neighbourOf(["1", "2"], "gone"), null);
});

test("shownNumber: the removed number is open until it is gone, then its neighbour, and it comes back when it is put back", () => {
  const pick = { id: "9", otherwise: neighbourOf(["7", "8", "9"], "9") };
  const shown = (...ids: string[]) => shownNumber(set(...ids), pick, first)?.homeworkNumberId ?? null;
  // The save is on its way: nothing jumps.
  assert.equal(shown("7", "8", "9"), "9");
  assert.equal(shown("7", "8"), "8");
  assert.equal(shown("7", "8", "9"), "9");
  // The whole set was picked anew: the board chooses.
  assert.equal(shown("1", "2"), "1");
  assert.equal(shown(), null);
  assert.equal(shownNumber(set("5", "6"), undefined, first)?.homeworkNumberId, "5");
});

test("leastScroll: the statement comes up over the marks by the least distance, «№ …» never leaves at the top", () => {
  const sight = { top: 100, bottom: 400 };
  // Three numbers: all of it is there, nothing moves.
  assert.equal(leastScroll({ ...sight, cardTop: 180, shownEnd: 390 }), 0);
  // Nine: the end of the statement is 60 under the marks.
  assert.equal(leastScroll({ ...sight, cardTop: 300, shownEnd: 460 }), 60);
  // Higher than the room: as far as the number at the top.
  assert.equal(leastScroll({ ...sight, cardTop: 300, shownEnd: 900 }), 200);
  assert.equal(leastScroll({ ...sight, cardTop: 100, shownEnd: 900 }), 0);
  // Scrolled past the number: back to it.
  assert.equal(leastScroll({ ...sight, cardTop: 40, shownEnd: 200 }), -60);
});

test("answerScroll: a long list goes up for the answer under it, never so far that the row it is about leaves (Анна, round 10)", () => {
  const sight = { top: 100, bottom: 700, rowTop: 300, rowBottom: 360 };
  assert.equal(answerScroll({ ...sight, answerEnd: 640 }), 0, "in sight already");
  assert.equal(answerScroll({ ...sight, answerEnd: 786 }), 86);
  assert.equal(answerScroll({ ...sight, answerEnd: 1200 }), 200, "the row stops at the top");
  assert.equal(answerScroll({ ...sight, rowTop: 20, rowBottom: 80, answerEnd: 786 }), 86, "out of sight, it holds nothing");
});
