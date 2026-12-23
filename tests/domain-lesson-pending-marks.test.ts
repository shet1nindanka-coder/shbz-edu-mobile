// Ported from the site (tests/lesson-pending-marks.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { applyPendingMarks, type PendingMarks } from "@/domain/lesson-pending-marks";

const SAVED = 1_000_000;
const page = (result: string | null, markedAt: string | null = null) => [
  { id: "p1", items: [{ id: "a", result, markedAt }, { id: "b", result: "SOLVED", markedAt: null }] },
  { id: "p2", items: [{ id: "c", result: null, markedAt: null }] }
];
const pending = (savedAt: number | null, result: string | null = "PARTIAL"): PendingMarks =>
  new Map([["a", { result, markedAt: "2026-12-22T14:00:00.000Z", savedAt }]]);

test("страница, прочитанная до сохранения, отметку не гасит", () => {
  // Ответа на отметку ещё нет, или страница собрана раньше, чем сервер её записал.
  for (const marks of [pending(null), pending(SAVED)]) {
    const [first, second] = applyPendingMarks(page(null), marks, SAVED - 1);

    assert.deepEqual(first.items[0], { id: "a", result: "PARTIAL", markedAt: "2026-12-22T14:00:00.000Z" });
    assert.equal(first.items[1].result, "SOLVED");
    assert.equal(second.items[0].result, null);
    assert.equal(marks.size, 1);
  }
});

test("страница, прочитанная после сохранения, важнее: отметку мог сменить второй ведущий или снять пересдача", () => {
  const marks = pending(SAVED);
  const fresh = page("NOT_SOLVED", "2026-12-22T14:01:00.000Z");

  assert.equal(applyPendingMarks(fresh, marks, SAVED + 1), fresh);
  assert.equal(marks.size, 0);
});

test("снятая отметка тоже держится, а чужие ученики не перерисовываются", () => {
  const source = page("SOLVED");
  const [first, second] = applyPendingMarks(source, pending(null, null), SAVED);

  assert.equal(first.items[0].result, null);
  assert.equal(second, source[1]);
});
