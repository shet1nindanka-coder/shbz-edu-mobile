// Ported from the site (tests/stable-list.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { keepFirstSeenGroup, keepFirstSeenOrder, rememberGroups, rememberOrder } from "@/domain/stable-list";

type Row = { id: string; done: boolean };
const keyOf = (row: Row) => row.id;
const natural = (row: Row) => (row.done ? "done" : "active");

test("keepFirstSeenOrder: свежий порядок сервера не переставляет уже показанные строки", () => {
  const seen = ["a", "b", "c"];
  const fresh = [{ id: "c" }, { id: "a" }, { id: "b" }];

  assert.deepEqual(
    keepFirstSeenOrder(fresh, seen, (row) => row.id).map((row) => row.id),
    ["a", "b", "c"]
  );
});

test("keepFirstSeenOrder: новые строки — после известных, в порядке сервера; пропавшие не мешают", () => {
  const seen = ["a", "b", "c"];
  const fresh = [{ id: "x" }, { id: "c" }, { id: "y" }, { id: "a" }];

  assert.deepEqual(
    keepFirstSeenOrder(fresh, seen, (row) => row.id).map((row) => row.id),
    ["a", "c", "x", "y"]
  );
});

test("rememberOrder: добавляет только новые ключи и не пересоздаёт массив без нужды", () => {
  const seen = ["a", "b"];

  assert.equal(rememberOrder(seen, [{ id: "b" }, { id: "a" }], (row) => row.id), seen);
  assert.deepEqual(rememberOrder(seen, [{ id: "c" }, { id: "a" }, { id: "d" }], (row) => row.id), ["a", "b", "c", "d"]);
});

test("keepFirstSeenGroup: ДЗ, ставшее выполненным на экране, остаётся среди текущих", () => {
  const seen = rememberGroups(new Map(), [{ id: "h1", done: false }, { id: "h2", done: true }], keyOf, natural);
  const groups = keepFirstSeenGroup(
    [
      { id: "h1", done: true },
      { id: "h2", done: true }
    ],
    seen,
    keyOf,
    natural
  );

  assert.deepEqual(groups.get("active")?.map(keyOf), ["h1"]);
  assert.deepEqual(groups.get("done")?.map(keyOf), ["h2"]);
});

test("keepFirstSeenGroup: выполненное, с которого сняли отметку, не уезжает из «Выполненных»", () => {
  const seen = rememberGroups(new Map(), [{ id: "h2", done: true }], keyOf, natural);
  const groups = keepFirstSeenGroup([{ id: "h2", done: false }], seen, keyOf, natural);

  assert.deepEqual(groups.get("done")?.map(keyOf), ["h2"]);
  assert.equal(groups.get("active"), undefined);
});

test("keepFirstSeenGroup: новое ДЗ встаёт в свою группу; rememberGroups запоминает только новое", () => {
  const seen = rememberGroups(new Map(), [{ id: "h1", done: false }], keyOf, natural);
  const items = [
    { id: "h1", done: false },
    { id: "h3", done: true }
  ];

  assert.deepEqual(keepFirstSeenGroup(items, seen, keyOf, natural).get("done")?.map(keyOf), ["h3"]);
  assert.equal(rememberGroups(seen, [{ id: "h1", done: true }], keyOf, natural), seen);
  assert.equal(rememberGroups(seen, items, keyOf, natural).get("h3"), "done");
});
