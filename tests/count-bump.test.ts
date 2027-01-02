// Ported from the site (tests/animation-rules.test.ts, the three cases of the counter): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { bumpCounts } from "@/domain/count-bump";

test("счётчик уведомлений: первая загрузка (0 → N) ростом не считается", () => {
  assert.equal(bumpCounts(0, 3, false), false);
});

test("счётчик уведомлений: пришло новое — рост", () => {
  assert.equal(bumpCounts(3, 4, true), true);
  // [MOBILE] the first piece of news is one too: the badge that was not there jumps in.
  assert.equal(bumpCounts(0, 1, true), true);
});

test("счётчик уведомлений: прочитали или число то же — не рост", () => {
  assert.equal(bumpCounts(4, 3, true), false);
  assert.equal(bumpCounts(3, 3, true), false);
});
