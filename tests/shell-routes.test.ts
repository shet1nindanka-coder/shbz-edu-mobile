// Route table of the shell: every registered screen has a route for the roles it is registered for, every
// route has a file under src/app, links become the right hrefs, and the placement rules of 92 §4 and 96 §4 hold.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
/// <reference path="../node_modules/@types/node/fs.d.ts" />
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

import { USER_ROLES, type NavTarget, type UserRole } from "@/api/types";
import { HOME, NAV_SECTIONS, SCREENS, SCREEN_IDS, isScreenRegisteredFor } from "@/navigation/registry";
import {
  accountsActivityParam,
  allRoutePatterns,
  callsScopeParam,
  canOpen,
  composeDayParam,
  examParam,
  fileViewerFilesParam,
  goneParam,
  homeHref,
  hrefFor,
  hrefToPath,
  indexParam,
  journalActorParam,
  journalDaysParam,
  journalOutcomeParam,
  journalSectionParam,
  legalSlugParam,
  lessonKindParam,
  panelTabParam,
  parseAppLink,
  passwordWeakParam,
  planNavigation,
  positionOf,
  requiredParam,
  routeFor,
  signUpParam,
  topParam,
  stringParam,
  tabLandingHref,
  tabSegmentPatterns,
  type AppLink,
} from "@/navigation/routes";
import { clearViewerHandoff, handOverViewerFiles, handedOverTitle, viewerRouteFiles, withHandedOverUris } from "@/navigation/viewer-handoff";
import { dockActiveIndex, dockHasMore, dockOverflow, dockSections, moreSections, navItemOf, navLabel, sectionOfPath, tabsForRole } from "@/navigation/tabs";
import { resolveHrefTarget } from "@/navigation/targets";
import { getDictionary } from "@/i18n/get-dictionary";

const SHARED = ["auth.launch", "auth.login", "auth.terms", "legal.index", "legal.document", "shell.notifications", "shell.settings", "shell.numberSearch", "shared.fileViewer", "board.main", "board.pdf", "lessonCall.main"] as const;

/** URL pattern of a route file: groups and `index` are dropped, `+not-found` and layouts are not routes. */
function patternOfFile(file: string): string | null {
  const normalized = file.replace(/\\/g, "/");
  if (!/\.tsx?$/.test(normalized)) return null;
  const withoutExtension = normalized.replace(/\.tsx?$/, "");
  const segments = withoutExtension.split("/");
  const last = segments[segments.length - 1] ?? "";
  if (last === "_layout" || last.startsWith("+")) return null;
  const url = segments.filter((segment) => !/^\(.+\)$/.test(segment) && segment !== "index").join("/");
  return `/${url}`;
}

const appFiles = (readdirSync("src/app", { recursive: true }) as string[]).map((file) => file.replace(/\\/g, "/"));
const filePatterns = new Set(appFiles.map(patternOfFile).filter((pattern): pattern is string => pattern !== null));
/** Route files that only redirect (no screen of their own): the bare `/developer` goes to the role home. */
const REDIRECT_ONLY = new Set(["/developer"]);
/** Pages of the app that are a part of one page on the site: their own path under the site's. */
const OWN_PATHS: Partial<Record<(typeof SCREEN_IDS)[number], string>> = { "stats.students": "/students" };

describe("route table", () => {
  it("gives every registered screen a route for exactly the roles it is registered for", () => {
    for (const screen of SCREEN_IDS) {
      for (const role of USER_ROLES) {
        const route = routeFor(screen, role);
        const shared = (SHARED as readonly string[]).includes(screen);
        if (shared || isScreenRegisteredFor(screen, role)) {
          assert.ok(route, `${screen} has no route for ${role}`);
        } else {
          assert.equal(route, null, `${screen} must not be routable for ${role}`);
        }
      }
    }
  });

  it("keeps the three role trees apart: a role's routes live under its own prefix", () => {
    const prefix: Record<UserRole, string> = { STUDENT: "/student", TEACHER: "/teacher", DEVELOPER: "/developer" };
    for (const role of USER_ROLES) {
      for (const screen of SCREEN_IDS) {
        if ((SHARED as readonly string[]).includes(screen)) continue;
        const route = routeFor(screen, role);
        if (route) assert.ok(route.pattern === prefix[role] || route.pattern.startsWith(`${prefix[role]}/`), `${screen} for ${role}: ${route.pattern}`);
      }
    }
  });

  it("has a route file under src/app for every pattern, and no stray role routes", () => {
    const patterns = allRoutePatterns();
    assert.equal(patterns.length, new Set(patterns).size);
    for (const pattern of patterns) {
      assert.ok(filePatterns.has(pattern), `no route file for ${pattern}`);
    }
    const known = new Set(patterns);
    for (const pattern of filePatterns) {
      if (REDIRECT_ONLY.has(pattern)) continue;
      if (/^\/(student|teacher|developer)(\/|$)/.test(pattern)) assert.ok(known.has(pattern), `route file ${pattern} is not in the route table`);
    }
  });

  it("mounts the 44 registered screens: 12 shared, 8 student, 18 teacher, 22 developer (100 §8.3)", () => {
    const count = (role: UserRole) => SCREEN_IDS.filter((screen) => !(SHARED as readonly string[]).includes(screen) && routeFor(screen, role)).length;
    assert.equal(SCREEN_IDS.length, 44);
    for (const role of USER_ROLES) assert.equal(SHARED.filter((screen) => routeFor(screen, role)).length, 12, role);
    assert.equal(count("STUDENT"), 8);
    assert.equal(count("TEACHER"), 18);
    assert.equal(count("DEVELOPER"), 22);
  });

  it("puts the board in the root stack, above every role tree (93-sync-whiteboard §3.8.1)", () => {
    for (const role of USER_ROLES) assert.deepEqual(routeFor("board.main", role), { pattern: "/board/[lessonId]", placement: "overlay" });
    assert.ok(appFiles.includes("board/[lessonId].tsx"));
  });

  it("puts the board's PDF and the call there too, under the site's addresses (96 §4.2)", () => {
    for (const role of USER_ROLES) {
      assert.deepEqual(routeFor("board.pdf", role), { pattern: "/board/[lessonId]/pdf", placement: "overlay" });
      assert.deepEqual(routeFor("lessonCall.main", role), { pattern: "/call/[lessonId]", placement: "overlay" });
    }
    assert.ok(appFiles.includes("board/[lessonId]/pdf.tsx") && appFiles.includes("call/[lessonId].tsx"));
  });

  it("puts the students' progress into the panel's stack, over the statistics (96 R33)", () => {
    assert.deepEqual(routeFor("stats.students", "DEVELOPER"), {
      pattern: "/developer/panel/statistics/students",
      placement: "tabDetail",
      root: "/developer/panel",
      segment: "/developer/panel/statistics",
    });
    const panel = "(developer)/developer/(tabs)/panel";
    assert.ok(appFiles.includes(`${panel}/statistics/students.tsx`));
    // The pages of the panel replace each other without an animation; this one is pushed like any other screen.
    const layout = readFileSync(`src/app/${panel}/_layout.tsx`, "utf8");
    assert.ok(layout.includes(`<Stack.Screen name="statistics/students" options={{ animation: 'default' }} />`));
    // A segment is a page of the tab the detail belongs to.
    for (const role of USER_ROLES) {
      for (const screen of SCREEN_IDS) {
        const route = routeFor(screen, role);
        if (!route?.segment) continue;
        assert.equal(route.placement, "tabDetail", screen);
        assert.ok(tabSegmentPatterns(route.root ?? "").includes(route.segment), screen);
      }
    }
  });

  it("gives the developer the student card under his own prefix, with the same screens (94 R4)", () => {
    const pages = [
      ["teacher.student.about", "index"],
      ["teacher.student.review", "review"],
      ["teacher.student.assign", "assign"],
      ["teacher.student.lessons", "lessons"],
    ] as const;
    const screenOf = (file: string) => readFileSync(`src/app/${file}`, "utf8").match(/<(\w+Screen)\b/)?.[1];
    for (const [screen, page] of pages) {
      assert.equal(routeFor(screen, "DEVELOPER")?.placement, "stack", screen);
      assert.equal(routeFor(screen, "DEVELOPER")?.pattern.replace(/^\/developer/, "/teacher"), routeFor(screen, "TEACHER")?.pattern);
      const teacherFile = `(teacher)/teacher/students/[studentId]/${page}.tsx`;
      const developerFile = `(developer)/developer/students/[studentId]/${page}.tsx`;
      assert.ok(screenOf(developerFile), developerFile);
      assert.equal(screenOf(developerFile), screenOf(teacherFile), page);
    }
  });

  it("uses the site's paths", () => {
    // Staff routes of the registry are written with the `/teacher` prefix; `/developer/…` is the same page.
    for (const screen of SCREEN_IDS) {
      const { siteRoutes } = SCREENS[screen];
      if (siteRoutes.length === 0) continue;
      const site = siteRoutes.map((route) => route.replace(/\{(\w+)\}/g, "[$1]"));
      for (const role of USER_ROLES) {
        const route = routeFor(screen, role);
        if (!route || (SHARED as readonly string[]).includes(screen)) continue;
        const own = OWN_PATHS[screen] ?? "";
        const pattern = own && route.pattern.endsWith(own) ? route.pattern.slice(0, -own.length) : route.pattern;
        const asTeacherPath = pattern.replace(/^\/developer/, "/teacher");
        assert.ok(site.includes(asTeacherPath), `${screen} for ${role}: ${route.pattern} is not one of ${site.join(", ")}`);
      }
    }
  });

  it("puts every role's home first", () => {
    assert.deepEqual(homeHref("STUDENT"), { pathname: "/student" });
    assert.deepEqual(homeHref("TEACHER"), { pathname: "/teacher" });
    assert.deepEqual(homeHref("DEVELOPER"), { pathname: "/developer/topics" });
    for (const role of USER_ROLES) assert.equal(routeFor(HOME[role], role)?.placement, "tabRoot");
  });
});

describe("links", () => {
  it("turns a link into pattern + params", () => {
    assert.deepEqual(hrefFor({ screen: "student.homework", assignmentId: "hw_1" }, "STUDENT"), {
      pathname: "/student/homeworks/[assignmentId]",
      params: { assignmentId: "hw_1" },
    });
    assert.deepEqual(hrefFor({ screen: "content.number", topicId: "t1", number: "010203" }, "DEVELOPER"), {
      pathname: "/developer/topics/[topicId]/numbers/[number]",
      params: { topicId: "t1", number: "010203" },
    });
    assert.deepEqual(hrefFor({ screen: "content.number", topicId: "t1", number: "010203" }, "TEACHER"), {
      pathname: "/teacher/topics/[topicId]/numbers/[number]",
      params: { topicId: "t1", number: "010203" },
    });
    assert.deepEqual(hrefFor({ screen: "calls.list" }, "TEACHER"), { pathname: "/teacher/calls" });
    assert.deepEqual(hrefFor({ screen: "calls.list", studentId: "usr_ilya" }, "TEACHER"), {
      pathname: "/teacher/calls",
      params: { studentId: "usr_ilya" },
    });
    assert.deepEqual(hrefFor({ screen: "developer.panel", tab: "status" }, "DEVELOPER"), { pathname: "/developer/panel" });
    assert.deepEqual(hrefFor({ screen: "developer.panel", tab: "actions" }, "DEVELOPER"), {
      pathname: "/developer/panel",
      params: { tab: "actions" },
    });
    assert.deepEqual(hrefFor({ screen: "planner.lessonNew", studentId: "s" }, "TEACHER"), {
      pathname: "/teacher/lessons/new",
      params: { studentId: "s" },
    });
    // The developer has the planner screens too (92 §4), under his own prefix.
    assert.deepEqual(hrefFor({ screen: "planner.lessonBoard", lessonId: "l" }, "DEVELOPER"), {
      pathname: "/developer/lessons/[lessonId]",
      params: { lessonId: "l" },
    });
    // «Нужен твой взгляд» of the overview: the same page with the window of the student over it.
    assert.deepEqual(hrefFor({ screen: "planner.lessonBoard", lessonId: "l", studentId: "s" }, "TEACHER"), {
      pathname: "/teacher/lessons/[lessonId]",
      params: { lessonId: "l", studentId: "s" },
    });
    // …on the number that waits; a number without its student says nothing.
    assert.deepEqual(hrefFor({ screen: "planner.lessonBoard", lessonId: "l", studentId: "s", homeworkNumberId: "n" }, "DEVELOPER"), {
      pathname: "/developer/lessons/[lessonId]",
      params: { lessonId: "l", studentId: "s", homeworkNumberId: "n" },
    });
    assert.deepEqual(hrefFor({ screen: "planner.lessonBoard", lessonId: "l", homeworkNumberId: "n" }, "TEACHER"), {
      pathname: "/teacher/lessons/[lessonId]",
      params: { lessonId: "l" },
    });
    assert.deepEqual(hrefFor({ screen: "calls.list" }, "DEVELOPER"), { pathname: "/developer/calls" });
    assert.deepEqual(hrefFor({ screen: "stats.main" }, "DEVELOPER"), { pathname: "/developer/panel/statistics" });
    assert.deepEqual(hrefFor({ screen: "planner.schedule" }, "TEACHER"), { pathname: "/teacher/schedule" });
    assert.deepEqual(hrefFor({ screen: "teacher.student.about", studentId: "s" }, "TEACHER"), {
      pathname: "/teacher/students/[studentId]",
      params: { studentId: "s" },
    });
    assert.deepEqual(hrefFor({ screen: "planner.draftNew", lessonId: "l", studentId: "s" }, "TEACHER"), {
      pathname: "/teacher/homework-plans/new",
      params: { lessonId: "l", studentId: "s" },
    });
  });

  it("carries the params of the December sync (94 §4.3)", () => {
    for (const role of USER_ROLES) {
      assert.deepEqual(hrefFor({ screen: "board.main", lessonId: "les_1" }, role), { pathname: "/board/[lessonId]", params: { lessonId: "les_1" } });
    }
    assert.deepEqual(hrefFor({ screen: "teacher.student.about", studentId: "s" }, "DEVELOPER"), {
      pathname: "/developer/students/[studentId]",
      params: { studentId: "s" },
    });
    assert.deepEqual(hrefFor({ screen: "teacher.student.lessons", studentId: "s" }, "DEVELOPER"), {
      pathname: "/developer/students/[studentId]/lessons",
      params: { studentId: "s" },
    });
    assert.deepEqual(hrefFor({ screen: "student.homeworks", gone: true }, "STUDENT"), { pathname: "/student/homeworks", params: { gone: "1" } });
    assert.deepEqual(hrefFor({ screen: "student.homeworks" }, "STUDENT"), { pathname: "/student/homeworks" });
    assert.deepEqual(hrefFor({ screen: "student.theory", topicId: "top_1" }, "STUDENT"), { pathname: "/student/theory", params: { topic: "top_1" } });
    assert.deepEqual(hrefFor({ screen: "planner.lessonNew", kind: "open" }, "DEVELOPER"), { pathname: "/developer/lessons/new", params: { kind: "open" } });
    // The open form does not read the student: he is there for the way back to «Одному ученику» (round 10).
    assert.deepEqual(hrefFor({ screen: "planner.lessonNew", studentId: "s", kind: "open" }, "TEACHER"), { pathname: "/teacher/lessons/new", params: { kind: "open", studentId: "s" } });
    assert.deepEqual(hrefFor({ screen: "developer.journal", days: 30, section: "homework,ai", actor: "usr_anna" }, "DEVELOPER"), {
      pathname: "/developer/panel/journal",
      params: { days: "30", section: "homework,ai", actor: "usr_anna" },
    });
    assert.deepEqual(hrefFor({ screen: "developer.accounts", activity: "inactive" }, "DEVELOPER"), {
      pathname: "/developer/accounts",
      params: { activity: "inactive" },
    });
    assert.deepEqual(hrefFor({ screen: "developer.accounts" }, "DEVELOPER"), { pathname: "/developer/accounts" });
  });

  it("carries the params of the sync of 23.12.2026 (96 §4.3)", () => {
    for (const role of USER_ROLES) {
      assert.deepEqual(hrefFor({ screen: "lessonCall.main", lessonId: "les_1" }, role), { pathname: "/call/[lessonId]", params: { lessonId: "les_1" } });
      assert.deepEqual(hrefFor({ screen: "board.pdf", lessonId: "les_1" }, role), { pathname: "/board/[lessonId]/pdf", params: { lessonId: "les_1" } });
      assert.deepEqual(hrefFor({ screen: "shell.settings" }, role), { pathname: "/settings" });
      assert.deepEqual(hrefFor({ screen: "shell.settings", passwordWeak: true }, role), { pathname: "/settings", params: { passwordWeak: "1" } });
    }
    assert.deepEqual(hrefFor({ screen: "calls.list", scope: "all" }, "DEVELOPER"), { pathname: "/developer/calls", params: { scope: "all" } });
    // A student's row wins: the list opens on «Все ученики» for him anyway.
    assert.deepEqual(hrefFor({ screen: "calls.list", studentId: "s", scope: "all" }, "TEACHER"), { pathname: "/teacher/calls", params: { studentId: "s" } });
    assert.deepEqual(hrefFor({ screen: "stats.main", period: "prev-month", sort: "calls" }, "DEVELOPER"), {
      pathname: "/developer/panel/statistics",
      params: { period: "prev-month", sort: "calls" },
    });
    assert.deepEqual(hrefFor({ screen: "stats.students", topic: "top_1" }, "DEVELOPER"), {
      pathname: "/developer/panel/statistics/students",
      params: { topic: "top_1" },
    });
  });

  it("builds the site's URLs", () => {
    const path = (link: AppLink, role: UserRole) => {
      const href = hrefFor(link, role);
      return href ? hrefToPath(href) : null;
    };
    assert.equal(path({ screen: "student.homework", assignmentId: "hw 1" }, "STUDENT"), "/student/homeworks/hw%201");
    assert.equal(path({ screen: "student.lesson" }, "STUDENT"), "/student/lesson");
    assert.equal(path({ screen: "student.lesson", number: "312" }, "STUDENT"), "/student/lesson?number=312");
    assert.equal(path({ screen: "student.number", number: "010203" }, "STUDENT"), "/student/numbers/010203");
    assert.equal(path({ screen: "calls.list", studentId: "usr_ilya" }, "TEACHER"), "/teacher/calls?studentId=usr_ilya");
    assert.equal(path({ screen: "developer.journal", outcome: "failed", days: 1 }, "DEVELOPER"), "/developer/panel/journal?outcome=failed&days=1");
    assert.equal(path({ screen: "developer.journal", outcome: "broken" }, "DEVELOPER"), "/developer/panel/journal?outcome=broken");
    assert.equal(path({ screen: "developer.panel", tab: "actions" }, "DEVELOPER"), "/developer/panel?tab=actions");
    assert.equal(
      path({ screen: "teacher.student.review", studentId: "usr_ilya", assignmentId: "hw_1" }, "TEACHER"),
      "/teacher/students/usr_ilya/review?assignmentId=hw_1",
    );
    assert.equal(path({ screen: "teacher.student.about", studentId: "usr_ilya" }, "TEACHER"), "/teacher/students/usr_ilya");
    assert.equal(path({ screen: "planner.schedule" }, "DEVELOPER"), "/developer/schedule");
    assert.equal(path({ screen: "lessonCall.main", lessonId: "les_live" }, "STUDENT"), "/call/les_live");
    assert.equal(path({ screen: "board.pdf", lessonId: "les_open_past" }, "STUDENT"), "/board/les_open_past/pdf");
    // One path segment whatever the id is: it comes from a link.
    assert.equal(path({ screen: "board.pdf", lessonId: "a/b" }, "TEACHER"), "/board/a%2Fb/pdf");
  });

  it("«ЕГЭ · ОГЭ» is a param of the page: only ОГЭ is written (98 §5.1)", () => {
    const path = (link: AppLink) => {
      const href = hrefFor(link, "STUDENT");
      return href ? hrefToPath(href) : null;
    };
    assert.equal(path({ screen: "student.info" }), "/student/info");
    assert.equal(path({ screen: "student.info", exam: "oge" }), "/student/info?exam=oge");
    assert.deepEqual([examParam("oge"), examParam("ege"), examParam("bogus"), examParam(undefined), examParam(["oge", "ege"])], ["oge", undefined, undefined, undefined, "oge"]);
  });

  it("round-trips every href the site produces through its target (00 §3.3)", () => {
    const cases: [string, UserRole, string][] = [
      ["/student/homeworks", "STUDENT", "/student/homeworks"],
      ["/student/homeworks/hw_ilya_open", "STUDENT", "/student/homeworks/hw_ilya_open"],
      ["/teacher/calls?studentId=usr_ilya", "TEACHER", "/teacher/calls?studentId=usr_ilya"],
      ["/developer/panel/journal?outcome=failed&days=1", "DEVELOPER", "/developer/panel/journal?outcome=failed&days=1"],
      ["/developer/panel/journal?outcome=broken&days=1", "DEVELOPER", "/developer/panel/journal?outcome=broken&days=1"],
      ["/developer/panel", "DEVELOPER", "/developer/panel"],
      ["/developer/panel?tab=actions", "DEVELOPER", "/developer/panel?tab=actions"],
      ["/student/numbers/010203", "STUDENT", "/student/numbers/010203"],
      ["/teacher/topics/t1/numbers/12", "TEACHER", "/teacher/topics/t1/numbers/12"],
      ["/teacher/topics/t1/numbers/12", "DEVELOPER", "/developer/topics/t1/numbers/12"],
      ["/teacher/lessons/les_1", "TEACHER", "/teacher/lessons/les_1"],
      // 92 §4: the sync's new hrefs.
      ["/student/deadlines", "STUDENT", "/student/deadlines"],
      ["/teacher/schedule", "TEACHER", "/teacher/schedule"],
      ["/developer/schedule", "DEVELOPER", "/developer/schedule"],
      ["/teacher/students/usr_ilya", "TEACHER", "/teacher/students/usr_ilya"],
      ["/teacher/students/usr_ilya/review?assignmentId=hw_1", "TEACHER", "/teacher/students/usr_ilya/review?assignmentId=hw_1"],
      ["/teacher/students/usr_ilya#homework-hw_1", "TEACHER", "/teacher/students/usr_ilya/review?assignmentId=hw_1"],
      ["/developer/panel/statistics", "DEVELOPER", "/developer/panel/statistics"],
      ["/developer/calls?studentId=usr_ilya", "DEVELOPER", "/developer/calls?studentId=usr_ilya"],
      ["/developer/lessons/les_1", "DEVELOPER", "/developer/lessons/les_1"],
      // 94 §4.5: the December sync's hrefs.
      ["/student/lesson", "STUDENT", "/student/lesson"],
      ["/developer/students/usr_ilya", "DEVELOPER", "/developer/students/usr_ilya"],
      ["/teacher/students/usr_ilya", "DEVELOPER", "/developer/students/usr_ilya"],
      ["/developer/students/usr_ilya/review?assignmentId=hw_1", "DEVELOPER", "/developer/students/usr_ilya/review?assignmentId=hw_1"],
      ["/teacher/students/usr_ilya#homework-hw_1", "DEVELOPER", "/developer/students/usr_ilya/review?assignmentId=hw_1"],
      // 98 §5.2: photos of a homework, in the recipient's own section.
      ["/teacher/students/usr_ilya/review#homework-hw_1", "TEACHER", "/teacher/students/usr_ilya/review?assignmentId=hw_1"],
      ["/developer/students/usr_ilya/review#homework-hw_1", "DEVELOPER", "/developer/students/usr_ilya/review?assignmentId=hw_1"],
      // 96 §4.5: the summary of parent calls, the board's PDF, a call link, the statistics.
      ["/developer/calls?scope=all", "DEVELOPER", "/developer/calls?scope=all"],
      ["/developer/calls?scope=all", "TEACHER", "/teacher/calls?scope=all"],
      ["/board/les_open_past/pdf", "STUDENT", "/board/les_open_past/pdf"],
      ["/board/les_open_past/pdf", "TEACHER", "/board/les_open_past/pdf"],
      ["/call/les_live", "STUDENT", "/call/les_live"],
      ["/call/les_live", "DEVELOPER", "/call/les_live"],
      ["/developer/panel/statistics?period=prev-month&sort=calls", "DEVELOPER", "/developer/panel/statistics?period=prev-month&sort=calls"],
      [
        "/developer/panel/statistics?period=custom&from=2026-12-01&to=2026-12-20",
        "DEVELOPER",
        "/developer/panel/statistics?period=custom&from=2026-12-01&to=2026-12-20",
      ],
      ["/developer/panel/statistics?topic=top_1", "DEVELOPER", "/developer/panel/statistics/students?topic=top_1"],
      ["/developer/panel/statistics?filter=attention", "DEVELOPER", "/developer/panel/statistics/students"],
      ["/developer/panel/statistics?sort=lessons&period=30d", "DEVELOPER", "/developer/panel/statistics"],
      // The old statistics' params are not carried over (the page was replaced wholesale, 10.12.2026).
      ["/developer/panel/statistics?view=teachers&studentId=usr_ilya", "DEVELOPER", "/developer/panel/statistics"],
      ["/developer/statistics?view=developer", "DEVELOPER", "/developer/panel/statistics"],
      [
        "/developer/panel/journal?section=ai,homework&actor=usr_anna&days=30",
        "DEVELOPER",
        "/developer/panel/journal?days=30&section=homework%2Cai&actor=usr_anna",
      ],
      ["/developer/accounts?activity=inactive", "DEVELOPER", "/developer/accounts?activity=inactive"],
      ["/developer/accounts", "DEVELOPER", "/developer/accounts"],
    ];
    for (const [siteHref, role, expected] of cases) {
      const target = resolveHrefTarget(siteHref, role);
      assert.ok(target, `${siteHref} has no target for ${role}`);
      const href = hrefFor(target, role);
      assert.ok(href);
      assert.equal(hrefToPath(href), expected);
    }
  });

  it("never offers a screen of another role (plain text instead of a bounce home)", () => {
    const lesson: NavTarget = { screen: "planner.lessonBoard", lessonId: "les_1" };
    assert.equal(canOpen(lesson, "TEACHER"), true);
    assert.equal(canOpen(lesson, "DEVELOPER"), true);
    assert.equal(canOpen(lesson, "STUDENT"), false);
    assert.equal(planNavigation(lesson, "STUDENT"), null);
    assert.equal(hrefFor(lesson, "STUDENT"), null);
    // The student card is the staff's (94 R4): the developer opens it from «Аккаунты».
    assert.equal(canOpen({ screen: "teacher.student.about", studentId: "s" }, "DEVELOPER"), true);
    assert.equal(canOpen({ screen: "teacher.student.about", studentId: "s" }, "STUDENT"), false);
    // The board, its PDF and the call are everyone's.
    for (const role of USER_ROLES) {
      for (const screen of ["board.main", "board.pdf", "lessonCall.main"] as const) assert.equal(canOpen({ screen, lessonId: "l" }, role), true, `${screen} for ${role}`);
    }
    assert.equal(canOpen({ screen: "stats.main" }, "TEACHER"), false);
    assert.equal(canOpen({ screen: "stats.students" }, "TEACHER"), false);
    assert.equal(canOpen({ screen: "stats.students" }, "STUDENT"), false);
    assert.equal(canOpen({ screen: "student.homeworks" }, "TEACHER"), false);
    assert.equal(canOpen({ screen: "content.topicEdit", topicId: "t" }, "TEACHER"), false);
    assert.equal(canOpen({ screen: "content.topicEdit", topicId: "t" }, "DEVELOPER"), true);
    assert.equal(canOpen(null, "STUDENT"), false);
    // Auth screens are never opened by a link.
    assert.equal(canOpen({ screen: "auth.login" }, "STUDENT"), false);
    assert.equal(planNavigation({ screen: "auth.launch" }, "TEACHER"), null);
  });
});

describe("navigation plans (00 §3.1)", () => {
  it("opens a homework over the page it was opened from, as a number and every page of the staff (round 4)", () => {
    assert.deepEqual(planNavigation({ screen: "student.homework", assignmentId: "hw_1" }, "STUDENT"), {
      kind: "stack",
      href: { pathname: "/student/homeworks/[assignmentId]", params: { assignmentId: "hw_1" } },
    });
  });

  it("opens the student's info as a section of its own", () => {
    assert.deepEqual(planNavigation({ screen: "student.info" }, "STUDENT"), { kind: "tab", root: { pathname: "/student/info" } });
  });

  it("selects a tab for a primary section", () => {
    assert.deepEqual(planNavigation({ screen: "student.homeworks" }, "STUDENT"), { kind: "tab", root: { pathname: "/student/homeworks" } });
    // «Звонки» is the second page of «ученики»: the tab is selected and its page replaced.
    assert.deepEqual(planNavigation({ screen: "calls.list", studentId: "s" }, "TEACHER"), {
      kind: "tab",
      root: { pathname: "/teacher/students" },
      replaceRoot: { pathname: "/teacher/calls", params: { studentId: "s" } },
    });
    assert.deepEqual(planNavigation({ screen: "planner.schedule" }, "DEVELOPER"), { kind: "tab", root: { pathname: "/developer/schedule" } });
    assert.deepEqual(planNavigation({ screen: "content.topics" }, "DEVELOPER"), { kind: "tab", root: { pathname: "/developer/topics" } });
  });

  it("gives the teacher's topics a tab of its own", () => {
    assert.deepEqual(planNavigation({ screen: "content.topics" }, "TEACHER"), { kind: "tab", root: { pathname: "/teacher/topics" } });
    assert.deepEqual(planNavigation({ screen: "content.topic", topicId: "t" }, "TEACHER"), {
      kind: "tab",
      root: { pathname: "/teacher/topics" },
      detail: { pathname: "/teacher/topics/[topicId]", params: { topicId: "t" } },
    });
  });

  it("treats lessons and homework drafts as two roots of one tab", () => {
    assert.deepEqual(planNavigation({ screen: "planner.lessons" }, "TEACHER"), { kind: "tab", root: { pathname: "/teacher/lessons" } });
    assert.deepEqual(planNavigation({ screen: "planner.drafts" }, "TEACHER"), {
      kind: "tab",
      root: { pathname: "/teacher/lessons" },
      replaceRoot: { pathname: "/teacher/homework-plans" },
    });
    assert.deepEqual(planNavigation({ screen: "planner.drafts" }, "DEVELOPER"), {
      kind: "tab",
      root: { pathname: "/developer/lessons" },
      replaceRoot: { pathname: "/developer/homework-plans" },
    });
  });

  it("pushes cross-tab screens above the tabs and shell screens in the root stack", () => {
    assert.equal(planNavigation({ screen: "student.number", number: "12" }, "STUDENT")?.kind, "stack");
    assert.equal(planNavigation({ screen: "teacher.student.review", studentId: "s" }, "TEACHER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "teacher.student.about", studentId: "s" }, "TEACHER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "planner.lessonBoard", lessonId: "l" }, "DEVELOPER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "planner.lessonBoard", lessonId: "l" }, "TEACHER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "planner.draftBoard", planId: "p" }, "TEACHER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "content.number", topicId: "t", number: "1" }, "DEVELOPER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "content.topicEdit", topicId: "t" }, "DEVELOPER")?.kind, "stack");
    assert.equal(planNavigation({ screen: "shell.settings" }, "DEVELOPER")?.kind, "overlay");
    assert.equal(planNavigation({ screen: "shell.notifications" }, "STUDENT")?.kind, "overlay");
    assert.deepEqual(planNavigation({ screen: "board.main", lessonId: "l" }, "STUDENT"), {
      kind: "overlay",
      href: { pathname: "/board/[lessonId]", params: { lessonId: "l" } },
    });
    assert.deepEqual(planNavigation({ screen: "teacher.student.assign", studentId: "s" }, "DEVELOPER"), {
      kind: "stack",
      href: { pathname: "/developer/students/[studentId]/assign", params: { studentId: "s" } },
    });
    // The journal and the statistics are pages of the developer panel: the page is replaced.
    assert.deepEqual(planNavigation({ screen: "developer.journal", outcome: "failed", days: 1 }, "DEVELOPER"), {
      kind: "tab",
      root: { pathname: "/developer/panel" },
      replaceRoot: { pathname: "/developer/panel/journal", params: { outcome: "failed", days: "1" } },
    });
    assert.deepEqual(planNavigation({ screen: "stats.main" }, "DEVELOPER"), {
      kind: "tab",
      root: { pathname: "/developer/panel" },
      replaceRoot: { pathname: "/developer/panel/statistics" },
    });
  });

  it("lays the students' progress over the statistics, not over the panel's first page (96 R33)", () => {
    assert.deepEqual(planNavigation({ screen: "stats.students", topic: "top_1" }, "DEVELOPER"), {
      kind: "tab",
      root: { pathname: "/developer/panel" },
      replaceRoot: { pathname: "/developer/panel/statistics" },
      detail: { pathname: "/developer/panel/statistics/students", params: { topic: "top_1" } },
    });
    assert.equal(planNavigation({ screen: "stats.students" }, "TEACHER"), null);
    // Opened by a link the page is alone in the panel's stack: a link into the panel lands on it and replaces it.
    const panel = { pathname: "/developer/panel" };
    assert.deepEqual(tabLandingHref(panel, "statistics/students"), { pathname: "/developer/panel/statistics/students" });
    assert.deepEqual(tabLandingHref(panel, "statistics"), { pathname: "/developer/panel/statistics" });
  });

  it("tells a tab position from a screen above the tabs", () => {
    assert.equal(positionOf(["(student)", "student", "(tabs)", "homeworks"]), "tabs");
    assert.equal(positionOf(["(student)", "student", "homeworks", "[assignmentId]"]), "above");
    assert.equal(positionOf(["(teacher)", "teacher", "(tabs)", "(students)", "calls"]), "tabs");
    assert.equal(positionOf(["(student)", "student", "numbers", "[number]"]), "above");
    assert.equal(positionOf(["settings"]), "above");
    assert.equal(positionOf(["notifications"]), "above");
    assert.equal(positionOf(["board", "[lessonId]"]), "above");
    assert.equal(positionOf(["board", "[lessonId]", "pdf"]), "above");
    assert.equal(positionOf(["call", "[lessonId]"]), "above");
    assert.equal(positionOf(["(developer)", "developer", "(tabs)", "panel", "statistics", "students"]), "tabs");
    assert.equal(positionOf(["(developer)", "developer", "students", "[studentId]"]), "above");
    assert.equal(positionOf([]), "above");
  });
});

describe("route params", () => {
  it("reads single strings and tolerates arrays and blanks", () => {
    assert.equal(stringParam("a"), "a");
    assert.equal(stringParam(["a", "b"]), "a");
    assert.equal(stringParam(""), undefined);
    assert.equal(stringParam(undefined), undefined);
    assert.equal(requiredParam(undefined), "");
    assert.equal(requiredParam("x"), "x");
  });

  it("parses the developer panel and journal params like the site", () => {
    assert.equal(panelTabParam("actions"), "actions");
    assert.equal(panelTabParam("nope"), "status");
    assert.equal(panelTabParam(undefined), "status");
    assert.equal(journalOutcomeParam("failed"), "failed");
    assert.equal(journalOutcomeParam("broken"), "broken");
    assert.equal(journalOutcomeParam("ok"), undefined);
    assert.equal(journalDaysParam("1"), 1);
    assert.equal(journalDaysParam("7.9"), 7);
    assert.equal(journalDaysParam("0"), 0);
    assert.equal(journalDaysParam("366"), undefined);
    assert.equal(journalDaysParam("-1"), undefined);
    assert.equal(journalDaysParam("abc"), undefined);
    assert.equal(journalDaysParam(undefined), undefined);
  });

  it("parses the params of the December sync like the site (94 §4.3)", () => {
    assert.equal(journalSectionParam("lessons,homework,bogus,lessons"), "homework,lessons");
    assert.equal(journalSectionParam("bogus"), undefined);
    assert.equal(journalSectionParam(""), undefined);
    assert.equal(journalSectionParam(undefined), undefined);
    assert.equal(journalActorParam("  usr_anna "), "usr_anna");
    assert.equal(journalActorParam("   "), undefined);
    assert.equal(lessonKindParam("open"), "open");
    for (const raw of [undefined, "", "solo", "OPEN"]) assert.equal(lessonKindParam(raw), undefined);
    assert.equal(goneParam("1"), true);
    for (const raw of [undefined, "", "0", "true"]) assert.equal(goneParam(raw), undefined);
    assert.equal(accountsActivityParam("inactive"), "inactive");
    for (const raw of [undefined, "", "active", "INACTIVE"]) assert.equal(accountsActivityParam(raw), undefined);
  });

  it("parses the params of the sync of 23.12.2026 (96 §4.3)", () => {
    assert.equal(callsScopeParam("all"), "all");
    assert.equal(callsScopeParam(["all", "favorites"]), "all");
    for (const raw of [undefined, "", "favorites", "ALL", "teacher"]) assert.equal(callsScopeParam(raw), undefined);
    assert.equal(passwordWeakParam("1"), true);
    for (const raw of [undefined, "", "0", "true"]) assert.equal(passwordWeakParam(raw), undefined);
  });

  it("a legal document: an old address leads to its new one, a repeated parameter is its first value, anything else is not found (100 §8.3)", () => {
    assert.deepEqual([legalSlugParam("privacy"), legalSlugParam("parent-consent"), legalSlugParam("parent-terms")], ["privacy", "consent", "terms"]);
    assert.equal(legalSlugParam(["terms", "privacy"]), "terms");
    for (const unknown of [undefined, "", "cookies", "Privacy/../x"]) assert.equal(legalSlugParam(unknown), null);
  });

  it("reads only the new statistics params: the legacy view / studentId go nowhere", () => {
    const panel = "src/app/(developer)/developer/(tabs)/panel";
    const route = readFileSync(`${panel}/statistics.tsx`, "utf8");
    assert.ok(route.includes("statsPeriodParams({ period, from, to })") && route.includes("teacherSortParam(sort)"));
    assert.equal(/\bview\b|studentId/.test(route.replace(/^\/\/.*$/gm, "")), false);
    const students = readFileSync(`${panel}/statistics/students.tsx`, "utf8");
    assert.ok(students.includes("topic={stringParam(topic)}") && students.includes("q={statsSearchParam(q)}"));
  });

  it("names a day of the schedule, and the open lessons of the student's one (round 4)", () => {
    const path = (link: AppLink, role: UserRole) => hrefToPath(hrefFor(link, role)!);
    assert.equal(path({ screen: "planner.schedule", day: "2026-12-26" }, "TEACHER"), "/teacher/schedule?day=2026-12-26");
    assert.equal(path({ screen: "planner.schedule", day: "2026-12-26" }, "DEVELOPER"), "/developer/schedule?day=2026-12-26");
    // What is no day is no param; a plain open sends none.
    for (const day of ["2026-13-40", "завтра", ""]) assert.deepEqual(hrefFor({ screen: "planner.schedule", day }, "TEACHER"), { pathname: "/teacher/schedule" });
    assert.deepEqual(hrefFor({ screen: "planner.schedule" }, "TEACHER"), { pathname: "/teacher/schedule" });
    assert.deepEqual(parseAppLink({ screen: "planner.schedule", day: "2026-12-26" }), { screen: "planner.schedule", day: "2026-12-26" });
    assert.deepEqual(parseAppLink({ screen: "planner.schedule", day: 26 }), { screen: "planner.schedule" });

    assert.equal(path({ screen: "student.deadlines", signUp: true }, "STUDENT"), "/student/deadlines?signUp=1");
    assert.equal(path({ screen: "student.deadlines", day: "2026-12-26", lesson: "les_1" }, "STUDENT"), "/student/deadlines?day=2026-12-26&lesson=les_1");
    // «Открыть расписание» of a newcomer: the page from its beginning. A link to today from the bell brings the day into sight.
    assert.equal(path({ screen: "student.deadlines", day: "2026-12-26", top: true }, "STUDENT"), "/student/deadlines?day=2026-12-26&top=1");
    assert.deepEqual([topParam("1"), topParam("0"), topParam(undefined)], [true, undefined, undefined]);
    assert.deepEqual(hrefFor({ screen: "student.deadlines", day: "26 декабря" }, "STUDENT"), { pathname: "/student/deadlines" });
    assert.equal(signUpParam("1"), true);
    for (const raw of [undefined, "", "abc", "0", "true"]) assert.equal(signUpParam(raw), undefined);
    assert.deepEqual(parseAppLink({ screen: "student.deadlines", signUp: true }), { screen: "student.deadlines", signUp: true });
    assert.deepEqual(parseAppLink({ screen: "student.deadlines", signUp: "abc" }), { screen: "student.deadlines" });

    const read = (file: string) => readFileSync(`src/app/${file}`, "utf8");
    for (const role of ["(teacher)/teacher", "(developer)/developer"]) assert.ok(read(`${role}/(tabs)/schedule.tsx`).includes("day={dayParam(day)}"), role);
    assert.ok(read("(student)/student/(tabs)/deadlines.tsx").includes("signUp={signUpParam(signUp)} top={topParam(top)}"));
  });

  it("«Новое занятие» comes with the day it is composed for, unless that day is over (102 · 4.3)", () => {
    const path = (link: AppLink, role: UserRole) => hrefToPath(hrefFor(link, role)!);
    assert.equal(path({ screen: "planner.lessonNew", day: "2027-01-08" }, "TEACHER"), "/teacher/lessons/new?day=2027-01-08");
    // … through the chooser, and through the switch of the kind, which keeps the student.
    assert.equal(path({ screen: "planner.lessonNew", studentId: "s", day: "2027-01-08" }, "DEVELOPER"), "/developer/lessons/new?studentId=s&day=2027-01-08");
    assert.deepEqual(hrefFor({ screen: "planner.lessonNew", kind: "open", studentId: "s", day: "2027-01-08" }, "TEACHER"), {
      pathname: "/teacher/lessons/new",
      params: { kind: "open", studentId: "s", day: "2027-01-08" },
    });
    for (const day of ["2027-13-01", "8 января", "2027-01-08T16:00", "", "2027-02-31"]) {
      assert.deepEqual(hrefFor({ screen: "planner.lessonNew", day }, "TEACHER"), { pathname: "/teacher/lessons/new" }, day);
      assert.equal(composeDayParam(day, "2026-12-01"), undefined, day);
    }

    assert.equal(composeDayParam("2027-01-08", "2027-01-08"), "2027-01-08");
    assert.equal(composeDayParam(["2027-01-09", "2027-01-10"], "2027-01-08"), "2027-01-09");
    assert.equal(composeDayParam("2027-01-07", "2027-01-08"), undefined);
    assert.equal(composeDayParam(undefined, "2027-01-08"), undefined);
    for (const prefix of ["(teacher)/teacher", "(developer)/developer"]) {
      assert.ok(readFileSync(`src/app/${prefix}/lessons/new.tsx`, "utf8").includes("day={composeDayParam(day, today)}"), prefix);
    }
  });

  it("«Занятие» is asked for one lesson of two that are on at once (102 · 4.14)", () => {
    const path = (link: AppLink, role: UserRole) => hrefToPath(hrefFor(link, role)!);
    assert.equal(path({ screen: "student.lesson", lesson: "les_1" }, "STUDENT"), "/student/lesson?lesson=les_1");
    assert.equal(path({ screen: "student.lesson", number: "312", lesson: "les_1" }, "STUDENT"), "/student/lesson?number=312&lesson=les_1");
    assert.deepEqual(hrefFor({ screen: "student.lesson", lesson: "" }, "STUDENT"), { pathname: "/student/lesson" });
    // A tapped reminder.
    assert.deepEqual(parseAppLink({ screen: "student.lesson", lesson: "les_1" }), { screen: "student.lesson", lesson: "les_1" });
    for (const lesson of [undefined, "", 5, null]) assert.deepEqual(parseAppLink({ screen: "student.lesson", lesson }), { screen: "student.lesson" });
    assert.ok(readFileSync("src/app/(student)/student/(tabs)/lesson.tsx", "utf8").includes("number={stringParam(number)} lesson={stringParam(lesson)}"));
  });

  it("reads the new params in the route files (94 WP-5)", () => {
    const read = (file: string) => readFileSync(`src/app/${file}`, "utf8");
    assert.ok(read("(student)/student/(tabs)/homeworks/index.tsx").includes("goneParam(gone)"));
    assert.ok(read("(student)/student/(tabs)/theory.tsx").includes("topicId={stringParam(topic)}"));
    for (const prefix of ["(teacher)/teacher", "(developer)/developer"]) {
      assert.ok(read(`${prefix}/lessons/new.tsx`).includes("lessonKindParam(kind)"), prefix);
      assert.ok(read(`${prefix}/lessons/[lessonId].tsx`).includes("homeworkNumberId={stringParam(homeworkNumberId)}"), prefix);
    }
    const journal = read("(developer)/developer/(tabs)/panel/journal.tsx");
    assert.ok(journal.includes("journalSectionParam(section)") && journal.includes("journalActorParam(actor)"));
    assert.ok(read("(developer)/developer/(tabs)/(accounts)/accounts.tsx").includes("accountsActivityParam(activity)"));
    // 96 §4.2: both «Звонки» read the scope of the summary reminder.
    for (const file of ["(teacher)/teacher/(tabs)/(students)/calls.tsx", "(developer)/developer/(tabs)/(accounts)/calls.tsx"]) {
      assert.ok(read(file).includes("scope={callsScopeParam(scope)}"), file);
    }
  });

  it("round-trips the files of the viewer and drops malformed entries", () => {
    const files = [
      { id: "f1", originalName: "a.pdf", mimeType: "application/pdf", size: 10 },
      { id: "f2", originalName: "b.jpg", mimeType: "image/jpeg", localUri: "file:///b.jpg" },
    ];
    const href = hrefFor({ screen: "shared.fileViewer", files, initialIndex: 1, title: "Тема" }, "STUDENT");
    assert.equal(href?.pathname, "/file-viewer");
    // A downloaded document's `localUri` never travels in the URL (a deep link could forge it).
    const references = [files[0], { id: "f2", originalName: "b.jpg", mimeType: "image/jpeg" }];
    assert.deepEqual(fileViewerFilesParam(href?.params?.files), references);
    assert.equal(String(href?.params?.files).includes("file:///"), false);
    assert.deepEqual(
      fileViewerFilesParam('[{"id":"x","originalName":"x.jpg","mimeType":"image/jpeg","localUri":"https://example.org/x.jpg"}]'),
      [{ id: "x", originalName: "x.jpg", mimeType: "image/jpeg" }],
    );
    assert.equal(indexParam(href?.params?.index), 1);
    // Neither does the header title: a link must not be able to put its own words into the viewer's chrome.
    assert.equal(href?.params?.title, undefined);
    assert.deepEqual(fileViewerFilesParam("not json"), []);
    assert.deepEqual(fileViewerFilesParam('{"id":"x"}'), []);
    assert.deepEqual(fileViewerFilesParam('[{"id":"x"},{"id":"y","originalName":"y","mimeType":"image/png","size":"big"}]'), [
      { id: "y", originalName: "y", mimeType: "image/png" },
    ]);
    // The site's `/files/[fileId]` check (`isPlausibleFileId`): control characters and absurd lengths are dropped.
    assert.deepEqual(
      fileViewerFilesParam(
        JSON.stringify([
          { id: "ok", originalName: "a.png", mimeType: "image/png" },
          { id: "bad\u0000", originalName: "b.png", mimeType: "image/png" },
          { id: "x".repeat(129), originalName: "c.png", mimeType: "image/png" },
          { id: "", originalName: "d.png", mimeType: "image/png" },
        ]),
      ),
      [{ id: "ok", originalName: "a.png", mimeType: "image/png" }],
    );
    assert.equal(indexParam("-2"), 0);
    assert.equal(indexParam("1.5"), 0);
    assert.equal(indexParam(undefined), 0);
  });

  it("hands a downloaded document to the viewer in memory, never through the URL", () => {
    clearViewerHandoff();
    const forged = [{ id: "report", originalName: "Введите пароль заново", mimeType: "application/pdf", localUri: "https://example.org/evil.pdf" }];
    // Nothing was handed over: the link keeps its id only — its `localUri`, its name (which the viewer would
    // show in its own chrome) and its type (which would pick the kind of page) are dropped; the viewer
    // describes the file from the stored row.
    assert.deepEqual(withHandedOverUris(forged), [{ id: "report", originalName: "", mimeType: "" }]);
    assert.deepEqual(viewerRouteFiles(forged), { files: [{ id: "report", originalName: "", mimeType: "" }], linkOnlyIds: ["report"] });
    assert.deepEqual(withHandedOverUris([{ id: "x", originalName: "x", mimeType: "image/png" }]), [{ id: "x", originalName: "", mimeType: "" }]);
    assert.deepEqual(withHandedOverUris([{ id: "x", originalName: "x", mimeType: "text/html; Сессия истекла", size: 5 }]), [
      { id: "x", originalName: "", mimeType: "" },
    ]);
    handOverViewerFiles([
      { id: "report", originalName: "r.pdf", mimeType: "application/pdf", localUri: "file:///cache/r.pdf" },
      { id: "stored", originalName: "s.jpg", mimeType: "image/jpeg", size: 12 },
    ]);
    // Handed over by the app's own screen: the real reference comes back, whatever the link says.
    assert.deepEqual(withHandedOverUris([...forged, { id: "stored", originalName: "Фальшивое имя", mimeType: "application/pdf" }]), [
      { id: "report", originalName: "r.pdf", mimeType: "application/pdf", localUri: "file:///cache/r.pdf" },
      { id: "stored", originalName: "s.jpg", mimeType: "image/jpeg", size: 12 },
    ]);
    // Only the files nobody handed over are described from the stored file.
    assert.deepEqual(viewerRouteFiles([...forged, { id: "other", originalName: "o", mimeType: "image/png" }]).linkOnlyIds, ["other"]);
    // The title is handed over for exactly that set of files; another set (a forged link) gets none.
    const photos = [{ id: "p1", originalName: "1.jpg", mimeType: "image/jpeg" }, { id: "p2", originalName: "2.jpg", mimeType: "image/jpeg" }];
    handOverViewerFiles(photos, "Квадратные уравнения");
    assert.equal(handedOverTitle(photos), "Квадратные уравнения");
    assert.equal(handedOverTitle([photos[0]!]), undefined);
    assert.equal(handedOverTitle(forged), undefined);
    handOverViewerFiles(photos);
    assert.equal(handedOverTitle(photos), undefined);
    clearViewerHandoff();
    assert.deepEqual(withHandedOverUris(forged), [{ id: "report", originalName: "", mimeType: "" }]);
  });

  it("validates a link that arrives as plain data (a tapped reminder)", () => {
    assert.deepEqual(parseAppLink({ screen: "student.homework", assignmentId: "hw_1" }), { screen: "student.homework", assignmentId: "hw_1" });
    assert.deepEqual(parseAppLink({ screen: "student.lesson" }), { screen: "student.lesson" });
    assert.deepEqual(parseAppLink({ screen: "calls.list", studentId: "s" }), { screen: "calls.list", studentId: "s" });
    assert.deepEqual(parseAppLink({ screen: "calls.list" }), { screen: "calls.list" });
    assert.deepEqual(parseAppLink({ screen: "developer.journal", outcome: "broken" }), { screen: "developer.journal", outcome: "broken" });
    assert.deepEqual(parseAppLink({ screen: "developer.journal", outcome: "ok" }), { screen: "developer.journal" });
    // A number of a student on a lesson: there and back, never without the student it is of.
    const onNumber: AppLink = { screen: "planner.lessonBoard", lessonId: "l", studentId: "s", homeworkNumberId: "n" };
    assert.deepEqual(parseAppLink(onNumber), onNumber);
    assert.deepEqual(parseAppLink({ ...onNumber, homeworkNumberId: 5 }), { screen: "planner.lessonBoard", lessonId: "l", studentId: "s" });
    assert.deepEqual(parseAppLink({ ...onNumber, studentId: undefined }), { screen: "planner.lessonBoard", lessonId: "l" });
    assert.equal(parseAppLink({ screen: "student.homework" }), null);
    assert.equal(parseAppLink({ screen: "student.homework", assignmentId: 5 }), null);
    assert.equal(parseAppLink({ screen: "auth.login" }), null);
    assert.equal(parseAppLink({ screen: "nope" }), null);
    assert.equal(parseAppLink("student.home"), null);
    assert.equal(parseAppLink(null), null);
    assert.deepEqual(parseAppLink({ screen: "developer.panel", tab: "weird" }), { screen: "developer.panel", tab: "status" });
  });

  it("validates the new params of a plain-data link (94 §4.3)", () => {
    assert.deepEqual(parseAppLink({ screen: "student.homeworks", gone: true }), { screen: "student.homeworks", gone: true });
    assert.deepEqual(parseAppLink({ screen: "student.homeworks", gone: "1" }), { screen: "student.homeworks" });
    assert.deepEqual(parseAppLink({ screen: "student.theory", topicId: "top_1" }), { screen: "student.theory", topicId: "top_1" });
    assert.deepEqual(parseAppLink({ screen: "student.theory", topicId: 5 }), { screen: "student.theory" });
    assert.deepEqual(parseAppLink({ screen: "developer.accounts", activity: "inactive" }), { screen: "developer.accounts", activity: "inactive" });
    assert.deepEqual(parseAppLink({ screen: "developer.accounts", activity: "active" }), { screen: "developer.accounts" });
    assert.deepEqual(parseAppLink({ screen: "developer.journal", days: 3, section: "ai,homework,nope", actor: " usr_anna " }), {
      screen: "developer.journal",
      days: 3,
      section: "homework,ai",
      actor: "usr_anna",
    });
    assert.deepEqual(parseAppLink({ screen: "developer.journal", section: "nope", actor: 7 }), { screen: "developer.journal" });
  });
});

describe("links of the sync of 23.12.2026 as plain data (96 §4.3)", () => {
  it("validates the call, the board's PDF and the scope of «Звонки»", () => {
    for (const screen of ["board.pdf", "lessonCall.main"] as const) {
      assert.deepEqual(parseAppLink({ screen, lessonId: "les_1" }), { screen, lessonId: "les_1" });
      assert.equal(parseAppLink({ screen }), null);
      assert.equal(parseAppLink({ screen, lessonId: 5 }), null);
    }
    assert.deepEqual(parseAppLink({ screen: "calls.list", scope: "all" }), { screen: "calls.list", scope: "all" });
    assert.deepEqual(parseAppLink({ screen: "calls.list", scope: "all", studentId: "s" }), { screen: "calls.list", studentId: "s" });
    assert.deepEqual(parseAppLink({ screen: "calls.list", scope: "favorites" }), { screen: "calls.list" });
    // The weak-password notice belongs to a sign-in, never to a link.
    assert.deepEqual(parseAppLink({ screen: "shell.settings", passwordWeak: true }), { screen: "shell.settings" });
  });
});

describe("tabs and the dock (docs/design/glass-over-paper.md §5)", () => {
  const tabs = (role: UserRole) => tabsForRole(role).map((tab) => tab.section);
  const dock = (role: UserRole, layout: "phone" | "tablet") => dockSections(role, layout).map((section) => section.screen);

  it("makes every primary section a tab route, in site order", () => {
    assert.deepEqual(tabs("STUDENT"), ["student.home", "student.lesson", "student.homeworks", "student.deadlines", "student.theory", "student.info"]);
    assert.deepEqual(tabs("TEACHER"), ["teacher.home", "content.topics", "teacher.students", "planner.lessons", "planner.schedule"]);
    assert.deepEqual(tabs("DEVELOPER"), ["content.topics", "developer.accounts", "planner.lessons", "planner.schedule", "developer.panel"]);
    for (const role of USER_ROLES) {
      const order = NAV_SECTIONS[role].filter((section) => section.placement !== "gear").map((section) => section.screen);
      assert.deepEqual(tabs(role), order);
    }
  });

  it("shows five sections in the phone dock and every section in the tablet dock", () => {
    assert.deepEqual(dock("STUDENT", "phone"), ["student.home", "student.lesson", "student.homeworks", "student.deadlines", "student.theory"]);
    assert.deepEqual(dock("STUDENT", "tablet"), [...dock("STUDENT", "phone"), "student.info"]);
    // 92 §4: five items for staff on every device, no «ещё».
    assert.deepEqual(dock("TEACHER", "phone"), ["teacher.home", "content.topics", "teacher.students", "planner.lessons", "planner.schedule"]);
    assert.deepEqual(dock("TEACHER", "tablet"), dock("TEACHER", "phone"));
    assert.deepEqual(dock("DEVELOPER", "phone"), ["content.topics", "developer.accounts", "planner.lessons", "planner.schedule", "developer.panel"]);
    assert.deepEqual(dock("DEVELOPER", "tablet"), dock("DEVELOPER", "phone"));
  });

  it("has no «ещё» anywhere (92 §4)", () => {
    for (const role of USER_ROLES) {
      for (const layout of ["phone", "tablet"] as const) {
        assert.equal(dockHasMore(role, layout), false, `${role} ${layout}`);
        assert.deepEqual(dockOverflow(role, layout), [], `${role} ${layout}`);
      }
    }
    // The student's info is not behind «ещё»: a phone opens it from the profile.
    assert.deepEqual(dockOverflow("STUDENT", "phone"), []);
    assert.deepEqual(
      moreSections("STUDENT").map((section) => section.screen),
      ["student.info"],
    );
    assert.deepEqual(moreSections("DEVELOPER"), []);
  });

  it("finds the section of a path", () => {
    assert.equal(sectionOfPath("STUDENT", "/student"), "student.home");
    assert.equal(sectionOfPath("STUDENT", "/student/homeworks/a1"), "student.homeworks");
    assert.equal(sectionOfPath("STUDENT", "/student/numbers/051004"), "student.homeworks");
    assert.equal(sectionOfPath("STUDENT", "/student/info"), "student.info");
    assert.equal(sectionOfPath("TEACHER", "/teacher"), "teacher.home");
    assert.equal(sectionOfPath("TEACHER", "/teacher/students/s1/assign"), "teacher.students");
    assert.equal(sectionOfPath("TEACHER", "/teacher/homework-plans/p1"), "planner.lessons");
    assert.equal(sectionOfPath("TEACHER", "/teacher/lessons/new"), "planner.lessons");
    assert.equal(sectionOfPath("TEACHER", "/teacher/topics/t1/numbers/051004"), "content.topics");
    assert.equal(sectionOfPath("DEVELOPER", "/developer/panel/journal"), "developer.panel");
    assert.equal(sectionOfPath("DEVELOPER", "/developer/panel/statistics"), "developer.panel");
    assert.equal(sectionOfPath("DEVELOPER", "/developer/panel/statistics/students"), "developer.panel");
    assert.equal(sectionOfPath("DEVELOPER", "/developer/calls"), "developer.accounts");
    assert.equal(sectionOfPath("DEVELOPER", "/developer/homework-plans/p1"), "planner.lessons");
    assert.equal(sectionOfPath("TEACHER", "/teacher/calls"), "teacher.students");
    assert.equal(sectionOfPath("TEACHER", "/teacher/schedule"), "planner.schedule");
    assert.equal(sectionOfPath("TEACHER", "/settings"), null);
    // 94 R4: the developer's student card sits above «аккаунты».
    assert.equal(sectionOfPath("DEVELOPER", "/developer/students/s1"), "developer.accounts");
    assert.equal(sectionOfPath("DEVELOPER", "/developer/students/s1/review"), "developer.accounts");
    // The board, its PDF and the call are above every section.
    for (const path of ["/board/les_1/pdf", "/call/les_1"]) for (const role of USER_ROLES) assert.equal(sectionOfPath(role, path), null, path);
    assert.equal(sectionOfPath("STUDENT", "/board/les_1"), null);
    assert.equal(sectionOfPath("TEACHER", "/board/les_1"), null);
    assert.equal(sectionOfPath("STUDENT", "/teacher/students"), null);
  });

  it("lights the dock item of the current path, «ещё» for its sections, nothing for the rest", () => {
    assert.equal(dockActiveIndex("STUDENT", "phone", "/student/homeworks/a1"), 2);
    assert.equal(dockActiveIndex("STUDENT", "phone", "/student/info"), -1);
    assert.equal(dockActiveIndex("STUDENT", "tablet", "/student/info"), 5);
    assert.equal(dockActiveIndex("STUDENT", "phone", "/settings"), -1);
    assert.equal(dockActiveIndex("TEACHER", "phone", "/teacher/calls"), 2);
    assert.equal(dockActiveIndex("TEACHER", "phone", "/teacher/students/s1/review"), 2);
    assert.equal(dockActiveIndex("TEACHER", "phone", "/teacher/topics/t1"), 1);
    assert.equal(dockActiveIndex("TEACHER", "phone", "/teacher/schedule"), 4);
    assert.equal(dockActiveIndex("TEACHER", "phone", "/settings"), -1);
    assert.equal(dockActiveIndex("DEVELOPER", "phone", "/developer/calls"), 1);
    assert.equal(dockActiveIndex("DEVELOPER", "phone", "/developer/panel/statistics"), 4);
    assert.equal(dockActiveIndex("DEVELOPER", "phone", "/developer/panel/statistics/students"), 4);
    assert.equal(dockActiveIndex("DEVELOPER", "phone", "/developer/topics/t1/edit"), 0);
    assert.equal(dockActiveIndex("DEVELOPER", "phone", "/developer/students/s1/assign"), 1);
    assert.equal(dockActiveIndex("STUDENT", "phone", "/board/les_1"), -1);
  });

  it("has a route (file or folder) for every tab", () => {
    const folder: Record<UserRole, string> = {
      STUDENT: "(student)/student/(tabs)",
      TEACHER: "(teacher)/teacher/(tabs)",
      DEVELOPER: "(developer)/developer/(tabs)",
    };
    for (const role of USER_ROLES) {
      for (const tab of tabsForRole(role)) {
        const base = `${folder[role]}/${tab.name}`;
        const exists = appFiles.some((file) => file === `${base}.tsx` || file === `${base}/_layout.tsx`);
        assert.ok(exists, `no route for tab ${tab.name} of ${role}`);
      }
    }
  });

  it("labels the dock with the site's lower-case section names", () => {
    const ru = getDictionary("ru").nav;
    const en = getDictionary("en").nav;
    const labels = (role: UserRole, nav: typeof ru) => dockSections(role, "phone").map((section) => navLabel(nav, section.labelKey));
    assert.deepEqual(labels("STUDENT", ru), ["обзор", "занятие", "дз", "расписание", "теория"]);
    assert.deepEqual(labels("TEACHER", ru), ["обзор", "темы", "ученики", "занятия", "расписание"]);
    assert.deepEqual(labels("DEVELOPER", ru), ["темы", "аккаунты", "занятия", "расписание", "дев-панель"]);
    assert.deepEqual(labels("DEVELOPER", en), ["topics", "accounts", "lessons", "schedule", "dev panel"]);
    assert.equal(navItemOf("nav.teacher.lessons"), "lessons");
    assert.equal(navLabel(ru, "nav.nobody.nothing"), "");
  });
});
