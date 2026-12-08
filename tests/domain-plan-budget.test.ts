// Mobile test for the ported part of the site's lib/plan-budget.ts (the site has no test for it).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { portraitDailyLimit } from "@/domain/plan-budget";

test("portraitDailyLimit: half of the planner limit, at least 10", () => {
  assert.equal(portraitDailyLimit(300), 150);
  assert.equal(portraitDailyLimit(41), 20);
  assert.equal(portraitDailyLimit(10), 10);
  assert.equal(portraitDailyLimit(0), 10);
});
