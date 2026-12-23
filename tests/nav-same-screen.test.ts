// «The same screen asked for again» (docs/spec/98-sync-contract.md R24): `src/navigation/same-screen.ts`. The navigator
// itself is covered by native-tests/navigation-state.test.tsx.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hrefFor, type AppHref } from "@/navigation/routes";
import { paramsForSameScreen, topScreenOf } from "@/navigation/same-screen";

const review = (studentId: string, assignmentId?: string): AppHref =>
  hrefFor({ screen: "teacher.student.review", studentId, ...(assignmentId ? { assignmentId } : {}) }, "TEACHER")!;

/** The role's group over a stack: the tabs, then the review of a student. */
const state = (params: object) => ({
  key: "(teacher)-1",
  name: "(teacher)",
  state: {
    key: "stack-1",
    index: 1,
    routes: [
      { key: "tabs", name: "teacher/(tabs)" },
      { key: "review-1", name: "teacher/students/[studentId]/review", params },
    ],
  },
});

describe("topScreenOf", () => {
  it("names the focused leaf by its route pattern", () => {
    assert.deepEqual(topScreenOf(state({ studentId: "s1" })), { key: "review-1", navigatorKey: "stack-1", pattern: "/teacher/students/[studentId]/review", params: { studentId: "s1" } });
  });

  it("goes down to the page of a tab; `index` is not a part of the pattern", () => {
    const tabs = {
      key: "g",
      name: "(teacher)",
      state: { key: "stack-1", index: 0, routes: [{ key: "t", name: "teacher/(tabs)", state: { key: "tabs-1", index: 0, routes: [{ key: "home", name: "index" }] } }] },
    };
    assert.deepEqual(topScreenOf(tabs), { key: "home", navigatorKey: "tabs-1", pattern: "/teacher", params: {} });
  });

  it("a tree without a navigator is not a screen yet", () => {
    assert.equal(topScreenOf(undefined), null);
    assert.equal(topScreenOf({ key: "g", name: "(teacher)" }), null);
    assert.equal(topScreenOf({ name: "(teacher)" }), null);
  });
});

describe("paramsForSameScreen", () => {
  it("the same student: only the query params, the ones the link does not have are cleared", () => {
    const top = topScreenOf(state({ studentId: "s1", assignmentId: "hw_1" }));
    assert.deepEqual(paramsForSameScreen(top, review("s1", "hw_2")), { assignmentId: "hw_2" });
    assert.deepEqual(paramsForSameScreen(top, review("s1")), { assignmentId: undefined });
    assert.deepEqual(paramsForSameScreen(topScreenOf(state({ studentId: "s1" })), review("s1", "hw_2")), { assignmentId: "hw_2" });
  });

  it("another student or another screen is pushed", () => {
    const top = topScreenOf(state({ studentId: "s1", assignmentId: "hw_1" }));
    assert.equal(paramsForSameScreen(top, review("s2", "hw_1")), null);
    assert.equal(paramsForSameScreen(top, hrefFor({ screen: "teacher.student.about", studentId: "s1" }, "TEACHER")!), null);
    assert.equal(paramsForSameScreen(null, review("s1")), null);
  });
});
