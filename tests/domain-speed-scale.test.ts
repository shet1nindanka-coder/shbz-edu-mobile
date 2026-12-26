// «Скорость решения» as a person reads it (src/domain/speed-scale.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";

import { META_LIMITS } from "@/api/types/limits";
import { SPEED_ENDS, speedScale } from "@/domain/speed-scale";

test("the scale has the ends of the contract, and the two of them are named", () => {
  assert.deepEqual({ ...SPEED_ENDS }, { min: META_LIMITS.speed.min, max: META_LIMITS.speed.max });
  const scale = speedScale({ of: "{n} из 10", slow: "1 — медленно", fast: "10 — быстро" });
  assert.equal(scale.length, 10);
  assert.deepEqual(scale[0], { value: 1, label: "1 — медленно", shortLabel: "1 из 10" });
  assert.deepEqual(scale[7], { value: 8, label: "8 из 10" });
  assert.deepEqual(scale[9], { value: 10, label: "10 — быстро", shortLabel: "10 из 10" });
});
