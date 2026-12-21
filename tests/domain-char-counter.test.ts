// Ported from the site (tests/char-counter.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { charCounterText, isCharCounterVisible } from "@/domain/char-counter";

test("isCharCounterVisible: только когда осталось меньше 20 % лимита", () => {
  assert.equal(isCharCounterVisible(0, 300), false);
  assert.equal(isCharCounterVisible(240, 300), false);
  assert.equal(isCharCounterVisible(241, 300), true);
  assert.equal(isCharCounterVisible(300, 300), true);
  assert.equal(isCharCounterVisible(25, 30), true);
  assert.equal(isCharCounterVisible(24, 30), false);
});

test("isCharCounterVisible: без лимита счётчика нет", () => {
  assert.equal(isCharCounterVisible(10, 0), false);
  assert.equal(isCharCounterVisible(10, Number.NaN), false);
});

test("charCounterText: «287 / 300», не больше лимита", () => {
  assert.equal(charCounterText(287, 300), "287 / 300");
  assert.equal(charCounterText(305, 300), "300 / 300");
});
