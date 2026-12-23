// Ported from the site (tests/check-queue-state.test.ts): the same cases against the ported module.
// [MOBILE] The site's process-wide tracker (`trackCheck` / `untrackCheck`) and the resume after a restart
// (`decideCheckResume`, `isCheckResumePending`) are server state and are not ported.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { LOST_CHECK_AFTER_MS, pickNextCheckIndex } from "@/domain/check-queue-state";

test("pickNextCheckIndex: сдачи на уроке раньше ДЗ, внутри вида — по порядку", () => {
  assert.equal(pickNextCheckIndex([]), -1);
  assert.equal(pickNextCheckIndex([{ kind: "HOMEWORK" }, { kind: "HOMEWORK" }]), 0);
  assert.equal(
    pickNextCheckIndex([{ kind: "HOMEWORK" }, { kind: "LESSON_ITEM" }, { kind: "LESSON_ITEM" }]),
    1
  );
});

// [MOBILE] The site has no case for the constant; the mock drops a lost check after it.
test("проверку, которую никто не обрабатывает, снимают через две минуты", () => {
  assert.equal(LOST_CHECK_AFTER_MS, 120_000);
});
