// Deep links of the statistics (96 §4.2 – §4.3): `/developer/panel/statistics?period=prev-month&sort=calls`,
// `?period=custom&from=2026-12-01&to=2026-12-20`, and the students' list over it. The site's rules
// (app/(dashboard)/teacher/panel/statistics/page.tsx, `parseStatsSelection`, `parseTeacherSort`): this month and the
// homework sort are the defaults and have no param; what the old pages had gives the defaults.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { STATS_PRESETS } from "@/api/types";
import { DEFAULT_STATS_PRESET, parseStatsSelection } from "@/domain/stats-period";
import { hrefFor, hrefToPath, parseAppLink, statsPeriodParams, statsSearchParam, teacherSortParam, type AppLink } from "@/navigation/routes";

const path = (link: AppLink) => {
  const href = hrefFor(link, "DEVELOPER");
  return href && hrefToPath(href);
};

describe("statistics route params", () => {
  it("keep a known period but the default", () => {
    for (const period of ["week", "prev-week", "prev-month"] as const) assert.deepEqual(statsPeriodParams({ period }), { period });
    assert.deepEqual(statsPeriodParams({ period: ["prev-week", "week"] }), { period: "prev-week" });
    // The default, the old «30 дней» and rubbish: no params, i.e. this month.
    for (const period of [undefined, "", "month", "30d", "7d", "PREV-WEEK", "bogus", []]) assert.deepEqual(statsPeriodParams({ period }), {});
  });

  it("read the dates only with «Свои даты» and only as days", () => {
    assert.deepEqual(statsPeriodParams({ period: "custom", from: "2026-12-01", to: "2026-12-20" }), {
      period: "custom",
      from: "2026-12-01",
      to: "2026-12-20",
    });
    assert.deepEqual(statsPeriodParams({ period: "custom", from: " 2026-12-01 " }), { period: "custom", from: "2026-12-01" });
    for (const bad of ["2026-02-31", "01.12.2026", "2026-12", "today", "", undefined]) {
      assert.deepEqual(statsPeriodParams({ period: "custom", from: bad, to: "2026-12-20" }), { period: "custom", to: "2026-12-20" }, String(bad));
    }
    assert.deepEqual(statsPeriodParams({ period: "week", from: "2026-12-01", to: "2026-12-20" }), { period: "week" });
    assert.deepEqual(statsPeriodParams({ from: "2026-12-01", to: "2026-12-20" }), {});
  });

  it("mean the same period as the page's own parser", () => {
    const now = new Date("2026-12-23T09:00:00.000Z");
    assert.equal(DEFAULT_STATS_PRESET, "month");
    for (const period of [...STATS_PRESETS, "30d", undefined]) {
      const raw = { period, from: "2026-12-05", to: "2026-12-09" };
      assert.deepEqual(parseStatsSelection(statsPeriodParams(raw), now), parseStatsSelection(raw, now), String(period));
    }
  });

  it("keep a non-default sort, like the site", () => {
    for (const sort of ["checked", "calls", "students", "active"] as const) assert.equal(teacherSortParam(sort), sort);
    // `lessons` was a column of the old page; its links open the default order.
    for (const raw of [undefined, "", "lessons", "homework", "Checked", "bogus", []]) assert.equal(teacherSortParam(raw), undefined);
  });

  it("trim the search by name; a blank one is no search", () => {
    assert.equal(statsSearchParam("  Анна "), "Анна");
    for (const raw of [undefined, "", "   ", []]) assert.equal(statsSearchParam(raw), undefined);
  });
});

describe("stats.main links", () => {
  it("carry period, dates and sort in the query; the defaults have none", () => {
    assert.equal(path({ screen: "stats.main" }), "/developer/panel/statistics");
    assert.equal(path({ screen: "stats.main", period: "prev-month" }), "/developer/panel/statistics?period=prev-month");
    assert.equal(path({ screen: "stats.main", sort: "checked" }), "/developer/panel/statistics?sort=checked");
    assert.equal(
      path({ screen: "stats.main", period: "custom", from: "2026-12-01", to: "2026-12-20", sort: "calls" }),
      "/developer/panel/statistics?period=custom&from=2026-12-01&to=2026-12-20&sort=calls",
    );
    // Dates belong to «Свои даты» alone.
    assert.equal(path({ screen: "stats.main", period: "week", from: "2026-12-01" }), "/developer/panel/statistics?period=week");
    assert.equal(hrefFor({ screen: "stats.main" }, "TEACHER"), null);
  });

  it("are parsed from untrusted data with the same rules; the legacy params are ignored", () => {
    assert.deepEqual(parseAppLink({ screen: "stats.main" }), { screen: "stats.main" });
    assert.deepEqual(parseAppLink({ screen: "stats.main", period: "custom", from: "2026-12-01", to: "nope", sort: "students" }), {
      screen: "stats.main",
      period: "custom",
      from: "2026-12-01",
      sort: "students",
    });
    assert.deepEqual(parseAppLink({ screen: "stats.main", period: "30d", sort: "lessons" }), { screen: "stats.main" });
    assert.deepEqual(parseAppLink({ screen: "stats.main", view: "developer", studentId: "usr_ilya" }), { screen: "stats.main" });
    assert.deepEqual(parseAppLink({ screen: "stats.main", period: 30, sort: "nope" }), { screen: "stats.main" });
  });
});

describe("stats.students links", () => {
  it("carry the topic or the search; neither is «Требуют внимания»", () => {
    assert.equal(path({ screen: "stats.students" }), "/developer/panel/statistics/students");
    assert.equal(path({ screen: "stats.students", topic: "top_linear" }), "/developer/panel/statistics/students?topic=top_linear");
    assert.equal(path({ screen: "stats.students", q: "Анна" }), `/developer/panel/statistics/students?q=${encodeURIComponent("Анна")}`);
    assert.equal(hrefFor({ screen: "stats.students" }, "TEACHER"), null);
  });

  it("are parsed from untrusted data", () => {
    assert.deepEqual(parseAppLink({ screen: "stats.students" }), { screen: "stats.students" });
    assert.deepEqual(parseAppLink({ screen: "stats.students", topic: "t1", q: " Анна " }), { screen: "stats.students", topic: "t1", q: "Анна" });
    assert.deepEqual(parseAppLink({ screen: "stats.students", topic: 5, q: "  " }), { screen: "stats.students" });
  });
});
