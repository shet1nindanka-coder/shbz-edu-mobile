// Ported from the site (tests/homework-repeat.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { HOMEWORK_REPEAT_WINDOW_MS, isSameNumberSet, MAX_HOMEWORK_NUMBERS } from "@/domain/homework-repeat";

test("повтор выдачи — тот же набор номеров в любом порядке", () => {
  assert.equal(isSameNumberSet(["a", "b", "c"], ["c", "a", "b"]), true);
  assert.equal(isSameNumberSet(["a"], ["a", "a"]), true);
});

test("часть набора, лишний или другой номер — это другое ДЗ", () => {
  assert.equal(isSameNumberSet(["a", "b", "c"], ["a", "b"]), false);
  assert.equal(isSameNumberSet(["a", "b"], ["a", "b", "c"]), false);
  assert.equal(isSameNumberSet(["a", "b"], ["a", "c"]), false);
  assert.equal(isSameNumberSet([], ["a"]), false);
});

test("limits: a repeat is a minute, a homework holds at most 100 numbers", () => {
  assert.equal(HOMEWORK_REPEAT_WINDOW_MS, 60_000);
  assert.equal(MAX_HOMEWORK_NUMBERS, 100);
});
