// Ported 1:1 from the site (tests/homework-solved.test.ts) — only the imports differ.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { isCountedAsSolved } from "@/domain/homework-solved";

test("в ДЗ не выбрать номер, который сайт уже считает выполненным: решён или решён с ошибками", () => {
  assert.equal(isCountedAsSolved("GREEN"), true);
  assert.equal(isCountedAsSolved("YELLOW"), true);
  assert.equal(isCountedAsSolved("RED"), false);
  assert.equal(isCountedAsSolved(null), false);
  assert.equal(isCountedAsSolved(undefined), false);
});
