// Ported from the site (tests/stable-list.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { keepFirstSeenGroup, keepSeenRows, rememberGroups } from "@/domain/stable-list";

type Row = { id: string; done: boolean };
const keyOf = (row: Row) => row.id;
const natural = (row: Row) => (row.done ? "done" : "active");

type Call = { id: string; state: string };
const callKey = (row: Call) => row.id;

test("keepSeenRows: свежий порядок сервера не переставляет показанные строки, а данные в них свежие", () => {
  const seen = [
    { id: "a", state: "просрочено" },
    { id: "b", state: "пора" },
    { id: "c", state: "пора" }
  ];
  const fresh = [
    { id: "b", state: "пора" },
    { id: "c", state: "пора" },
    { id: "a", state: "созвонились" }
  ];

  assert.deepEqual(keepSeenRows(seen, fresh, callKey), [
    { id: "a", state: "созвонились" },
    { id: "b", state: "пора" },
    { id: "c", state: "пора" }
  ]);
});

test("keepSeenRows: строка, выпавшая из порции, остаётся на месте; новые встают следом", () => {
  const seen = [
    { id: "a", state: "созвонились" },
    { id: "b", state: "пора" }
  ];
  const fresh = [
    { id: "b", state: "пора" },
    { id: "x", state: "пора" },
    { id: "y", state: "недавно" }
  ];

  assert.deepEqual(keepSeenRows(seen, fresh, callKey).map(callKey), ["a", "b", "x", "y"]);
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

test("keepFirstSeenGroup: ДЗ, ставшее выполненным, остаётся на своём месте, хотя сервер прислал его последним", () => {
  const shown = [
    { id: "h1", done: false },
    { id: "h2", done: false },
    { id: "h3", done: false }
  ];
  const seen = rememberGroups(new Map(), shown, keyOf, natural);
  const fresh = [
    { id: "new", done: false },
    { id: "h2", done: false },
    { id: "h3", done: false },
    { id: "h1", done: true }
  ];

  // Новое ДЗ — следом за показанными: вставленное сверху, оно сдвинуло бы их под рукой.
  assert.deepEqual(keepFirstSeenGroup(fresh, seen, keyOf, natural).get("active")?.map(keyOf), ["h1", "h2", "h3", "new"]);
  // Порядок ответа сервера при этом не меняется: список приходит из пропсов.
  assert.deepEqual(fresh.map(keyOf), ["new", "h2", "h3", "h1"]);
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
