// Ported 1:1 from the site (tests/join-counts.test.ts) — only the imports differ.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { joinCounts } from "@/domain/join-counts";

test("joinCounts: нули не пишутся", () => {
  assert.equal(joinCounts([[3, "верно {n}"], [1, "с ошибками {n}"], [0, "не решено {n}"]]), "верно 3, с ошибками 1");
  assert.equal(joinCounts([[0, "верно {n}"], [2, "с ошибками {n}"]]), "с ошибками 2");
  assert.equal(joinCounts([[2, "выполнено {n}"], [1, "частично {n}"]], " · "), "выполнено 2 · частично 1");
});

test("joinCounts: все нули — остаётся первый счёт, а не пустая строка", () => {
  assert.equal(joinCounts([[0, "верно {n}"], [0, "не решено {n}"]]), "верно 0");
  assert.equal(joinCounts([]), "");
});
