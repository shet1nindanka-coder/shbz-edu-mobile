// Ported from the site (tests/progress-history.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { PROGRESS_HISTORY_FALLBACK_SINCE, historyMayMissEarlier } from "@/domain/progress-history";

test("historyMayMissEarlier: фраза «до включения истории» — только у номера, выданного раньше", () => {
  const since = new Date("2026-09-05T12:00:00Z");

  assert.equal(historyMayMissEarlier(new Date("2026-08-20T10:00:00Z"), since), true);
  assert.equal(historyMayMissEarlier(new Date("2026-12-01T10:00:00Z"), since), false);
  // У ученика номера ещё нет — и записывать было нечего.
  assert.equal(historyMayMissEarlier(null, since), false);
});

test("PROGRESS_HISTORY_FALLBACK_SINCE: the date of the history migration", () => {
  assert.equal(PROGRESS_HISTORY_FALLBACK_SINCE.toISOString(), "2026-09-05T12:00:00.000Z");
});
