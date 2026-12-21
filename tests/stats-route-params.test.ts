// `stats.main` deep links: the site's `/developer/panel/statistics?period=30d&sort=…`
// (app/(dashboard)/teacher/panel/statistics/page.tsx, `parseStatsPeriod` / `parseTeacherSort`). The old
// `?view=` / `?studentId=` went with the old statistics (replaced 10.12.2026, 94 §4.3).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hrefFor, parseAppLink, statsPeriodParam, teacherSortParam } from "@/navigation/routes";
import { initialStatsState } from "@/screens/stats/logic";

describe("statistics route params", () => {
  it("keep only the 30-day period and a non-default sort, like the site", () => {
    assert.equal(statsPeriodParam("30d"), "30d");
    assert.equal(statsPeriodParam(["30d", "week"]), "30d");
    for (const raw of [undefined, "", "week", "30", "bogus", []]) assert.equal(statsPeriodParam(raw), undefined);
    for (const sort of ["homework", "checked", "calls", "students", "active"] as const) assert.equal(teacherSortParam(sort), sort);
    for (const raw of [undefined, "", "lessons", "Homework", "bogus", []]) assert.equal(teacherSortParam(raw), undefined);
  });
});

describe("stats.main links", () => {
  it("carry period and sort in the query; the defaults have none", () => {
    assert.deepEqual(hrefFor({ screen: "stats.main" }, "DEVELOPER"), { pathname: "/developer/panel/statistics" });
    assert.deepEqual(hrefFor({ screen: "stats.main", period: "30d" }, "DEVELOPER"), {
      pathname: "/developer/panel/statistics",
      params: { period: "30d" },
    });
    assert.deepEqual(hrefFor({ screen: "stats.main", sort: "homework" }, "DEVELOPER"), {
      pathname: "/developer/panel/statistics",
      params: { sort: "homework" },
    });
    assert.deepEqual(hrefFor({ screen: "stats.main", sort: "lessons" }, "DEVELOPER"), { pathname: "/developer/panel/statistics" });
  });

  it("are parsed from untrusted data with the same rules; the legacy params are ignored", () => {
    assert.deepEqual(parseAppLink({ screen: "stats.main" }), { screen: "stats.main" });
    assert.deepEqual(parseAppLink({ screen: "stats.main", period: "30d", sort: "students" }), {
      screen: "stats.main",
      period: "30d",
      sort: "students",
    });
    assert.deepEqual(parseAppLink({ screen: "stats.main", view: "developer", studentId: "usr_ilya" }), { screen: "stats.main" });
    assert.deepEqual(parseAppLink({ screen: "stats.main", period: 30, sort: "nope" }), { screen: "stats.main" });
  });
});

// SYNC-TODO(stats): `initialStatsState` belongs to the old statistics; it goes when the developer area rebuilds the page.
describe("initialStatsState", () => {
  it("defaults to the progress view of every student", () => {
    assert.deepEqual(initialStatsState(undefined, undefined), { view: "teacher", timelineStudentId: undefined });
    assert.deepEqual(initialStatsState("bogus", undefined), { view: "teacher", timelineStudentId: undefined });
  });

  it("opens the requested view", () => {
    assert.deepEqual(initialStatsState("teachers", undefined), { view: "teachers", timelineStudentId: undefined });
    assert.deepEqual(initialStatsState("developer", undefined), { view: "developer", timelineStudentId: undefined });
  });

  it("filters the timeline only in the progress view", () => {
    assert.deepEqual(initialStatsState(undefined, "usr_ilya"), { view: "teacher", timelineStudentId: "usr_ilya" });
    assert.deepEqual(initialStatsState("teachers", "usr_ilya"), { view: "teachers", timelineStudentId: undefined });
    assert.deepEqual(initialStatsState(undefined, ""), { view: "teacher", timelineStudentId: undefined });
  });
});
