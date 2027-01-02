// What covers the role tree in the root stack (src/navigation/root-stack.ts `overlaysAboveTree`), and where «back» of a
// lesson's full-screen route leads when a link opened it (`lessonParentLink`, 96 §4.2). The navigation itself is
// checked on the real route tree in native-tests/navigation-state.test.tsx.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { overlaysAboveTree } from "@/navigation/root-stack";
import { OVERLAY_SEGMENTS, SHEET_SEGMENTS, canOpen, lessonParentLink } from "@/navigation/routes";

const stack = (...names: string[]) => ({ index: names.length - 1, routes: names.map((name) => ({ key: `${name}-k`, name })) });

describe("overlaysAboveTree", () => {
  it("counts the routes above the role tree", () => {
    assert.equal(overlaysAboveTree(stack("(student)")), 0);
    assert.equal(overlaysAboveTree(stack("(teacher)", "notifications")), 1);
    // The call opened over the board, the bell over settings: both have to go.
    assert.equal(overlaysAboveTree(stack("(teacher)", "board/[lessonId]", "call/[lessonId]")), 2);
    assert.equal(overlaysAboveTree(stack("index", "(developer)", "settings", "notifications")), 2);
  });

  it("counts from the topmost tree and only up to the focused route", () => {
    assert.equal(overlaysAboveTree(stack("(teacher)", "settings", "(teacher)", "board/[lessonId]")), 1);
    assert.equal(overlaysAboveTree({ ...stack("(student)", "settings", "demo"), index: 1 }), 1);
  });

  it("is 0 without a tree: there is nothing to come back to", () => {
    assert.equal(overlaysAboveTree(stack("login", "demo")), 0);
    assert.equal(overlaysAboveTree(stack("index", "board/[lessonId]")), 0);
    assert.equal(overlaysAboveTree({ index: 0, routes: [] }), 0);
  });
});

describe("overlay segments", () => {
  it("names the two sheets among them", () => {
    assert.deepEqual(SHEET_SEGMENTS, ["notifications", "number-search"]);
    for (const segment of SHEET_SEGMENTS) assert.ok(OVERLAY_SEGMENTS.includes(segment));
  });
});

describe("lessonParentLink", () => {
  it("leads to the screen the role finds the lesson on", () => {
    // The lesson of that very call: two of his may be on at once (102 · 4.14).
    assert.deepEqual(lessonParentLink("lessonCall.main", "STUDENT", "les_1"), { screen: "student.lesson", lesson: "les_1" });
    assert.deepEqual(lessonParentLink("board.pdf", "STUDENT", "les_1"), { screen: "student.deadlines" });
    for (const screen of ["board.pdf", "lessonCall.main"] as const) {
      for (const role of ["TEACHER", "DEVELOPER"] as const) {
        assert.deepEqual(lessonParentLink(screen, role, "les_1"), { screen: "planner.lessonBoard", lessonId: "les_1" });
      }
      for (const role of ["STUDENT", "TEACHER", "DEVELOPER"] as const) assert.ok(canOpen(lessonParentLink(screen, role, "les_1"), role));
    }
  });
});
