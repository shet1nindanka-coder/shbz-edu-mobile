// Ported from the site (tests/progress-timeline.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { HomeworkNumberStatus } from "@/domain/enums";
import { statusMarkedAt } from "@/domain/progress-timeline";

test("statusMarkedAt: statusChangedAt, а без него — updatedAt, как таймлайн главной", () => {
  const changed = new Date("2026-12-09T09:00:00Z");
  const updated = new Date("2026-12-08T12:00:00Z");

  assert.equal(statusMarkedAt({ status: HomeworkNumberStatus.YELLOW, statusChangedAt: changed, updatedAt: updated }), changed);
  assert.equal(statusMarkedAt({ status: HomeworkNumberStatus.GREEN, statusChangedAt: null, updatedAt: updated }), updated);
  // Строка с одной заметкой или дедлайном — не отметка: времени отметки нет.
  assert.equal(statusMarkedAt({ status: null, statusChangedAt: null, updatedAt: updated }), null);
});
