// Ported from the site (tests/plan-state.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { isPlanRunning, STALE_PLAN_MS } from "@/domain/plan-state";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms);

test("подбор идёт, пока нет ни результата, ни ошибки и он не потерялся", () => {
  assert.equal(isPlanRunning({ planGeneratedAt: null, planError: null, requestedAt: ago(60_000) }, NOW), true);
  assert.equal(isPlanRunning({ planGeneratedAt: ago(1), planError: null, requestedAt: ago(60_000) }, NOW), false);
  assert.equal(isPlanRunning({ planGeneratedAt: null, planError: "failed", requestedAt: ago(60_000) }, NOW), false);
  assert.equal(isPlanRunning({ planGeneratedAt: null, planError: null, requestedAt: ago(STALE_PLAN_MS + 1).toISOString() }, NOW), false);
});
