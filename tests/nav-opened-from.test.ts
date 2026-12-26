// Links to a day of the schedule and to the result of a check, and «where was this screen opened from»
// (src/navigation/routes.ts, src/navigation/opened-from.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { ScreenId } from "@/api/types";
import { openedFrom } from "@/navigation/opened-from";
import { checkedParam, dayParam, hrefFor, hrefToPath, parseAppLink, planNavigation, stringParam, tabSegmentScreen, type AppLink } from "@/navigation/routes";

const path = (link: AppLink) => {
  const href = hrefFor(link, "STUDENT");
  return href && hrefToPath(href);
};

describe("a link to a day of the schedule", () => {
  it("has the day and the lesson in its address, and none by default", () => {
    assert.equal(path({ screen: "student.deadlines", day: "2026-12-27", lesson: "x" }), "/student/deadlines?day=2026-12-27&lesson=x");
    assert.equal(path({ screen: "student.deadlines", day: "2026-12-27" }), "/student/deadlines?day=2026-12-27");
    assert.equal(path({ screen: "student.deadlines" }), "/student/deadlines");
    assert.deepEqual(planNavigation({ screen: "student.deadlines", day: "2026-12-27" }, "STUDENT"), {
      kind: "tab",
      root: { pathname: "/student/deadlines", params: { day: "2026-12-27" } },
    });
  });

  it("drops a day that is none and keeps any lesson", () => {
    assert.deepEqual(parseAppLink({ screen: "student.deadlines", day: "2026-12-27", lesson: "x" }), { screen: "student.deadlines", day: "2026-12-27", lesson: "x" });
    for (const day of ["2026-02-31", "27.12.2026", "today", "", 5, null]) {
      assert.deepEqual(parseAppLink({ screen: "student.deadlines", day, lesson: "x" }), { screen: "student.deadlines", lesson: "x" }, String(day));
    }
    assert.deepEqual(parseAppLink({ screen: "student.deadlines", lesson: "" }), { screen: "student.deadlines" });
    assert.equal(dayParam(["2026-12-27", "2026-12-28"]), "2026-12-27");
    assert.equal(dayParam("2026-13-01"), undefined);
    assert.equal(stringParam(""), undefined);
  });
});

describe("a link to the result of a check", () => {
  it("is the homework with ?checked=1", () => {
    assert.equal(path({ screen: "student.homework", assignmentId: "x", checked: true }), "/student/homeworks/x?checked=1");
    assert.equal(path({ screen: "student.homework", assignmentId: "x" }), "/student/homeworks/x");
    assert.deepEqual(parseAppLink({ screen: "student.homework", assignmentId: "x", checked: true }), { screen: "student.homework", assignmentId: "x", checked: true });
    assert.deepEqual(parseAppLink({ screen: "student.homework", assignmentId: "x", checked: "1" }), { screen: "student.homework", assignmentId: "x" });
    assert.equal(checkedParam("1"), true);
    for (const raw of [undefined, "", "0", "true"]) assert.equal(checkedParam(raw), undefined);
  });
});

describe("the route files", () => {
  it("hand the params on", () => {
    const read = (file: string) => readFileSync(`src/app/(student)/student/(tabs)/${file}`, "utf8");
    assert.ok(read("deadlines.tsx").includes("day={dayParam(day)} lesson={stringParam(lesson)}"));
    assert.ok(read("homeworks/[assignmentId].tsx").includes("checked={checkedParam(checked)}"));
  });
});

type Route = { key?: string; name: string; state?: unknown };
const stack = (...routes: Route[]) => ({ index: routes.length - 1, routes });
const to = (name: string, state?: unknown): Route => ({ key: `${name}-k`, name, ...(state ? { state } : {}) });

/** The teacher's tree with `tab` selected (`pages` = its own stack) and `above` pushed over the tabs. */
function teacher(tab: string, pages: string[], above: string[] = [], overlays: string[] = []) {
  const names = ["(home)", "topics", "(students)", "(planner)", "schedule"];
  const tabs = { index: names.indexOf(tab), routes: names.map((name) => (name === tab && pages.length > 0 ? to(name, stack(...pages.map((page) => to(page)))) : to(name))) };
  return stack(to("(teacher)", stack(to("teacher/(tabs)", tabs), ...above.map((name) => to(name)))), ...overlays.map((name) => to(name)));
}

const LESSON = "teacher/lessons/[lessonId]";
const STUDENT = "teacher/students/[studentId]";
const BOARD = "board/[lessonId]";
const from = (state: ReturnType<typeof stack> | null, name: string) => openedFrom(state, "TEACHER", `${name}-k`);

describe("openedFrom", () => {
  it("names the page of the dock right under a pushed screen", () => {
    assert.deepEqual(from(teacher("(home)", ["index"], [LESSON]), LESSON), { page: "teacher.home", settled: true });
    // A tab without a stack of its own.
    assert.deepEqual(from(teacher("schedule", [], [LESSON]), LESSON), { page: "planner.schedule", settled: true });
    assert.deepEqual(from(teacher("(planner)", ["lessons"], [LESSON]), LESSON), { page: "planner.lessons", settled: true });
    // A screen of the root stack over the tabs, and a detail inside the tab itself.
    assert.deepEqual(from(teacher("schedule", [], [], [BOARD]), BOARD), { page: "planner.schedule", settled: true });
    assert.deepEqual(from(teacher("topics", ["index", "[topicId]"]), "[topicId]"), { page: "content.topics", settled: true });
  });

  it("knows the second page of a section", () => {
    assert.equal(from(teacher("(students)", ["calls"], [STUDENT]), STUDENT).page, "calls.list");
    assert.equal(from(teacher("(planner)", ["homework-plans"], [LESSON]), LESSON).page, "planner.drafts");
  });

  it("is null with another pushed screen under it, and for a page of the dock itself", () => {
    const number = "teacher/topics/[topicId]/numbers/[number]";
    assert.equal(from(teacher("schedule", [], [STUDENT, LESSON]), LESSON).page, null);
    assert.equal(from(teacher("topics", ["index", "[topicId]"], [number]), number).page, null);
    assert.equal(from(teacher("schedule", [], [LESSON], [BOARD]), BOARD).page, null);
    assert.deepEqual(from(teacher("schedule", []), "schedule"), { page: null, settled: true });
    // What has been opened over the screen since then changes nothing.
    assert.equal(from(teacher("schedule", [], [LESSON], [BOARD, "notifications"]), LESSON).page, "planner.schedule");
  });

  it("answers a screen that is not in the state yet with what it is pushed over", () => {
    assert.deepEqual(from(teacher("schedule", []), LESSON), { page: "planner.schedule", settled: false });
    assert.deepEqual(from(teacher("schedule", [], [STUDENT]), LESSON), { page: null, settled: false });
    // One that replaces the screen on top («Сводка» → «Выдать») lies on what that one lay on.
    assert.deepEqual(openedFrom(teacher("schedule", [], [STUDENT]), "TEACHER", `${LESSON}-k`, true), { page: "planner.schedule", settled: false });
  });

  it("is null when nobody has been in the tabs", () => {
    assert.deepEqual(from(stack(to("(teacher)", stack(to("teacher/(tabs)"), to(LESSON)))), LESSON), { page: null, settled: true });
    assert.deepEqual(from(stack(to("(teacher)"), to(BOARD)), BOARD), { page: null, settled: true });
    assert.deepEqual(from(stack(to("index"), to(BOARD)), BOARD), { page: null, settled: true });
    assert.deepEqual(from(null, BOARD), { page: null, settled: false });
  });

  it("a detail left alone in a tab by a link is no root", () => {
    const names: [string, ScreenId | null][] = [
      ["index", "developer.panel"],
      ["journal", "developer.journal"],
      ["statistics", "stats.main"],
      ["statistics/students", null],
      ["nope", null],
    ];
    for (const [name, screen] of names) assert.equal(tabSegmentScreen("/developer/panel", name, "DEVELOPER"), screen, name);
  });
});
