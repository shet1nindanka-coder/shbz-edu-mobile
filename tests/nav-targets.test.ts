// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { NavTarget, UserRole } from "../src/api/types";
import {
  HOME,
  NAV_SECTIONS,
  SCREENS,
  SCREEN_IDS,
  SECTIONS,
  findNavSection,
  isScreenId,
  isScreenRegisteredFor,
  navSections,
  screensForRole,
} from "../src/navigation/registry";
import {
  historyReferenceTarget,
  numberFindTarget,
  parseDeveloperPanelTab,
  parseJournalDays,
  legalTarget,
  resolveHrefTarget,
  targetForRole,
} from "../src/navigation/targets";

const ROLES: readonly UserRole[] = ["STUDENT", "TEACHER", "DEVELOPER"];

/** Asserts that `href` resolves to `expected` for `allowed` roles and to null for every other role. */
function expectTarget(href: string, expected: NavTarget, allowed: readonly UserRole[]) {
  for (const role of ROLES) {
    assert.deepEqual(
      resolveHrefTarget(href, role),
      allowed.includes(role) ? expected : null,
      `${href} as ${role}`,
    );
  }
}

describe("resolveHrefTarget — every row of 00 §3.3", () => {
  it("notification homework-assigned → student.homeworks", () => {
    expectTarget("/student/homeworks", { screen: "student.homeworks" }, ["STUDENT"]);
  });

  it("notification homework-checked → student.homework { assignmentId }", () => {
    expectTarget("/student/homeworks/hw_ilya_1", { screen: "student.homework", assignmentId: "hw_ilya_1" }, ["STUDENT"]);
  });

  it("notification parent_call_due of one student (rows before 22.12.2026) → calls.list { studentId }", () => {
    // The screen is registered for both staff roles, a STUDENT gets nothing.
    expectTarget("/teacher/calls?studentId=usr_ilya", { screen: "calls.list", studentId: "usr_ilya" }, ["TEACHER", "DEVELOPER"]);
  });

  it("notification dev_errors → developer.journal { outcome: failed, days: 1 }", () => {
    expectTarget(
      "/developer/panel/journal?outcome=failed&days=1",
      { screen: "developer.journal", outcome: "failed", days: 1 },
      ["DEVELOPER"],
    );
    // «Только сбои сайта», since 24.12.2026; an older row keeps `failed` and its meaning (99 R17).
    expectTarget("/developer/panel/journal?outcome=broken&days=1", { screen: "developer.journal", outcome: "broken", days: 1 }, ["DEVELOPER"]);
  });

  it("notifications dev_ai_budget_warn / dev_ai_budget_out → developer.panel { tab: status }", () => {
    expectTarget("/developer/panel", { screen: "developer.panel", tab: "status" }, ["DEVELOPER"]);
  });

  it("notifications dev_stale_checks / dev_storage → developer.panel { tab: actions }", () => {
    expectTarget("/developer/panel?tab=actions", { screen: "developer.panel", tab: "actions" }, ["DEVELOPER"]);
  });

  it("notification broadcast (href null) → null", () => {
    for (const role of ROLES) assert.equal(resolveHrefTarget(null, role), null);
  });

  it("number search, STUDENT → student.number { number }", () => {
    expectTarget("/student/numbers/010203", { screen: "student.number", number: "010203" }, ["STUDENT"]);
    assert.deepEqual(numberFindTarget({ number: "010203", topicId: "top_1" }, "STUDENT"), {
      screen: "student.number",
      number: "010203",
    });
  });

  it("number search, TEACHER / DEVELOPER → content.number { topicId, number }", () => {
    const expected: NavTarget = { screen: "content.number", topicId: "top_1", number: "010203" };
    expectTarget("/teacher/topics/top_1/numbers/010203", expected, ["TEACHER", "DEVELOPER"]);
    assert.deepEqual(numberFindTarget({ number: "010203", topicId: "top_1" }, "TEACHER"), expected);
    assert.deepEqual(numberFindTarget({ number: "010203", topicId: "top_1" }, "DEVELOPER"), expected);
  });

  it("history reference lesson → planner.lessonBoard { lessonId }, TEACHER and DEVELOPER (92: the planner is open to both)", () => {
    const expected: NavTarget = { screen: "planner.lessonBoard", lessonId: "les_1" };
    expectTarget("/teacher/lessons/les_1", expected, ["TEACHER", "DEVELOPER"]);
    expectTarget("/developer/lessons/les_1", expected, ["TEACHER", "DEVELOPER"]);
    assert.deepEqual(historyReferenceTarget({ kind: "lesson", lessonId: "les_1" }, "usr_ilya", "TEACHER"), expected);
    assert.deepEqual(historyReferenceTarget({ kind: "lesson", lessonId: "les_1" }, "usr_ilya", "DEVELOPER"), expected);
  });

  it("schedule → planner.schedule for both staff roles", () => {
    expectTarget("/teacher/schedule", { screen: "planner.schedule" }, ["TEACHER", "DEVELOPER"]);
    expectTarget("/developer/schedule", { screen: "planner.schedule" }, ["TEACHER", "DEVELOPER"]);
  });

  it("history reference homework → teacher.student.review { studentId, assignmentId }, TEACHER and DEVELOPER (94 R4)", () => {
    const expected: NavTarget = { screen: "teacher.student.review", studentId: "usr_ilya", assignmentId: "hw_ilya_1" };
    expectTarget("/teacher/students/usr_ilya#homework-hw_ilya_1", expected, ["TEACHER", "DEVELOPER"]);
    assert.deepEqual(historyReferenceTarget({ kind: "homework", assignmentId: "hw_ilya_1" }, "usr_ilya", "TEACHER"), expected);
    assert.deepEqual(historyReferenceTarget({ kind: "homework", assignmentId: "hw_ilya_1" }, "usr_ilya", "DEVELOPER"), expected);
    assert.equal(historyReferenceTarget({ kind: "homework", assignmentId: "hw_ilya_1" }, "usr_ilya", "STUDENT"), null);
    assert.equal(historyReferenceTarget(null, "usr_ilya", "TEACHER"), null);
  });
});

describe("resolveHrefTarget — the December sync (94 §4.5)", () => {
  it("lesson-join-decided (approve) → student.lesson", () => {
    expectTarget("/student/lesson", { screen: "student.lesson" }, ["STUDENT"]);
  });

  it("every homework notification → the homework card", () => {
    expectTarget("/student/homeworks/hw_ilya_1", { screen: "student.homework", assignmentId: "hw_ilya_1" }, ["STUDENT"]);
  });

  it("the student card opens for the developer too, under either prefix", () => {
    const about: NavTarget = { screen: "teacher.student.about", studentId: "usr_ilya" };
    expectTarget("/developer/students/usr_ilya", about, ["TEACHER", "DEVELOPER"]);
    expectTarget("/teacher/students/usr_ilya", about, ["TEACHER", "DEVELOPER"]);
    expectTarget(
      "/developer/students/usr_ilya/review?assignmentId=hw_1",
      { screen: "teacher.student.review", studentId: "usr_ilya", assignmentId: "hw_1" },
      ["TEACHER", "DEVELOPER"],
    );
  });

  it("the legacy /developer/statistics → stats.main with no params", () => {
    expectTarget("/developer/statistics", { screen: "stats.main" }, ["DEVELOPER"]);
    assert.deepEqual(resolveHrefTarget("/developer/statistics?view=developer&studentId=usr_ilya", "DEVELOPER"), { screen: "stats.main" });
  });

  it("journal: several sections (parseJournalSections) and the actor", () => {
    expectTarget(
      "/developer/panel/journal?section=homework,ai&actor=usr_anna&days=30",
      { screen: "developer.journal", days: 30, section: "homework,ai", actor: "usr_anna" },
      ["DEVELOPER"],
    );
    // Unknown and repeated sections are dropped; the site's order is kept; a blank actor is no actor.
    assert.deepEqual(resolveHrefTarget("/developer/panel/journal?section=ai,bogus,homework,ai&actor=%20%20", "DEVELOPER"), {
      screen: "developer.journal",
      days: 7,
      section: "homework,ai",
    });
    assert.deepEqual(resolveHrefTarget("/developer/panel/journal?section=bogus&outcome=failed", "DEVELOPER"), {
      screen: "developer.journal",
      outcome: "failed",
      days: 7,
    });
  });

  it("accounts: only activity=inactive is kept", () => {
    expectTarget("/developer/accounts?activity=inactive", { screen: "developer.accounts", activity: "inactive" }, ["DEVELOPER"]);
    expectTarget("/developer/accounts", { screen: "developer.accounts" }, ["DEVELOPER"]);
    assert.deepEqual(resolveHrefTarget("/developer/accounts?activity=active", "DEVELOPER"), { screen: "developer.accounts" });
  });
});

describe("resolveHrefTarget — the evening of 23.12.2026 (98 §5)", () => {
  it("homework-submitted → the card of the homework in the review of the student, for both staff roles", () => {
    const review: NavTarget = { screen: "teacher.student.review", studentId: "usr_ilya", assignmentId: "hw_1" };
    expectTarget("/teacher/students/usr_ilya/review#homework-hw_1", review, ["TEACHER", "DEVELOPER"]);
    expectTarget("/developer/students/usr_ilya/review#homework-hw_1", review, ["TEACHER", "DEVELOPER"]);
    // The id is encoded in the link.
    assert.deepEqual(resolveHrefTarget("/teacher/students/usr_ilya/review#homework-hw%201", "TEACHER"), { ...review, assignmentId: "hw 1" });
  });

  it("a broken anchor loses the card, not the link", () => {
    for (const hash of ["", "#homework-", "#homework-%", "#other"]) {
      assert.deepEqual(resolveHrefTarget(`/teacher/students/usr_ilya/review${hash}`, "TEACHER"), { screen: "teacher.student.review", studentId: "usr_ilya" }, hash);
    }
  });
});

describe("resolveHrefTarget — the sync of 23.12.2026 (96 §4.5)", () => {
  it("the summary reminder «Пора позвонить» → the whole list; a bare /calls stays without a target", () => {
    for (const prefix of ["teacher", "developer"]) {
      expectTarget(`/${prefix}/calls?scope=all`, { screen: "calls.list", scope: "all" }, ["TEACHER", "DEVELOPER"]);
      // A student's row already opens the list on «Все ученики»: he wins over the scope.
      expectTarget(`/${prefix}/calls?scope=all&studentId=usr_ilya`, { screen: "calls.list", studentId: "usr_ilya" }, ["TEACHER", "DEVELOPER"]);
      expectTarget(`/${prefix}/calls?studentId=&scope=all`, { screen: "calls.list", scope: "all" }, ["TEACHER", "DEVELOPER"]);
      for (const query of ["", "?scope=favorites", "?scope=", "?scope=ALL"]) {
        for (const role of ROLES) assert.equal(resolveHrefTarget(`/${prefix}/calls${query}`, role), null, query);
      }
    }
  });

  it("whiteboard-pdf → board.pdf, a call link → lessonCall.main, for every role", () => {
    expectTarget("/board/les_open_past/pdf", { screen: "board.pdf", lessonId: "les_open_past" }, ROLES);
    expectTarget("/call/les_live", { screen: "lessonCall.main", lessonId: "les_live" }, ROLES);
    expectTarget("/call/les_live/", { screen: "lessonCall.main", lessonId: "les_live" }, ROLES);
    assert.deepEqual(resolveHrefTarget("/board/les%201/pdf", "STUDENT"), { screen: "board.pdf", lessonId: "les 1" });
  });

  it("statistics: the new periods with their dates, the default sort left out, the old pages' params ignored", () => {
    expectTarget("/developer/panel/statistics?period=prev-month&sort=calls", { screen: "stats.main", period: "prev-month", sort: "calls" }, ["DEVELOPER"]);
    expectTarget("/teacher/panel/statistics?sort=active", { screen: "stats.main", sort: "active" }, ["DEVELOPER"]);
    expectTarget(
      "/developer/panel/statistics?period=custom&from=2026-12-01&to=2026-12-20",
      { screen: "stats.main", period: "custom", from: "2026-12-01", to: "2026-12-20" },
      ["DEVELOPER"],
    );
    for (const query of [
      "period=month&sort=homework",
      "period=30d&sort=lessons",
      "period=7d&sort=bogus",
      "from=2026-12-01&to=2026-12-20",
      "view=teachers&studentId=usr_ilya",
      "q=%20%20&topic=&filter=risk",
    ]) {
      assert.deepEqual(resolveHrefTarget(`/developer/panel/statistics?${query}`, "DEVELOPER"), { screen: "stats.main" }, query);
    }
    assert.deepEqual(resolveHrefTarget("/developer/panel/statistics?period=custom&from=nope&to=2026-12-20", "DEVELOPER"), {
      screen: "stats.main",
      period: "custom",
      to: "2026-12-20",
    });
  });

  it("statistics with a list of students → stats.students; a search wins over a topic, a topic over the queue", () => {
    expectTarget("/developer/panel/statistics?q=%D0%90%D0%BD%D0%BD%D0%B0", { screen: "stats.students", q: "Анна" }, ["DEVELOPER"]);
    expectTarget("/developer/panel/statistics?topic=top_linear&period=week", { screen: "stats.students", topic: "top_linear" }, ["DEVELOPER"]);
    expectTarget("/teacher/panel/statistics?filter=attention", { screen: "stats.students" }, ["DEVELOPER"]);
    expectTarget("/developer/panel/statistics?filter=attention&topic=top_linear&q=+Анна+", { screen: "stats.students", q: "Анна" }, ["DEVELOPER"]);
    expectTarget("/developer/panel/statistics?filter=attention&topic=top_linear", { screen: "stats.students", topic: "top_linear" }, ["DEVELOPER"]);
    // The old address has no params at all.
    expectTarget("/developer/statistics?topic=top_linear", { screen: "stats.main" }, ["DEVELOPER"]);
  });
});

describe("resolveHrefTarget — rules of A2 B.6", () => {
  it("rule 1: /developer/… and /teacher/… are the same path", () => {
    expectTarget("/developer/calls?studentId=usr_ilya", { screen: "calls.list", studentId: "usr_ilya" }, ["TEACHER", "DEVELOPER"]);
    expectTarget("/teacher/panel?tab=broadcast", { screen: "developer.panel", tab: "broadcast" }, ["DEVELOPER"]);
    expectTarget("/teacher/panel/journal", { screen: "developer.journal", days: 7 }, ["DEVELOPER"]);
    expectTarget(
      "/developer/topics/top_1/numbers/7",
      { screen: "content.number", topicId: "top_1", number: "7" },
      ["TEACHER", "DEVELOPER"],
    );
    expectTarget("/developer/students/usr_ilya", { screen: "teacher.student.about", studentId: "usr_ilya" }, ["TEACHER", "DEVELOPER"]);
    expectTarget("/teacher/students/usr_ilya/review", { screen: "teacher.student.review", studentId: "usr_ilya" }, ["TEACHER", "DEVELOPER"]);
  });

  it("rule 1: path segments, query values and the hash are URL-decoded", () => {
    assert.deepEqual(resolveHrefTarget("/student/homeworks/hw%201", "STUDENT"), {
      screen: "student.homework",
      assignmentId: "hw 1",
    });
    assert.deepEqual(resolveHrefTarget("/teacher/calls?studentId=usr%2Filya", "TEACHER"), {
      screen: "calls.list",
      studentId: "usr/ilya",
    });
    assert.deepEqual(resolveHrefTarget("/teacher/students/usr_ilya#homework-hw%201", "TEACHER"), {
      screen: "teacher.student.review",
      studentId: "usr_ilya",
      assignmentId: "hw 1",
    });
  });

  it("rule 2: tab is one of status | actions | broadcast | settings, anything else → status", () => {
    for (const tab of ["status", "actions", "broadcast", "settings"] as const) {
      assert.deepEqual(resolveHrefTarget(`/developer/panel?tab=${tab}`, "DEVELOPER"), { screen: "developer.panel", tab });
      assert.equal(parseDeveloperPanelTab(tab), tab);
    }
    assert.deepEqual(resolveHrefTarget("/developer/panel?tab=journal", "DEVELOPER"), { screen: "developer.panel", tab: "status" });
    assert.deepEqual(resolveHrefTarget("/developer/panel?tab=", "DEVELOPER"), { screen: "developer.panel", tab: "status" });
    assert.equal(parseDeveloperPanelTab(undefined), "status");
    assert.equal(parseDeveloperPanelTab("ACTIONS"), "status");
  });

  it("rule 2: days is a finite number in 0..365 (floored), anything else → 7", () => {
    assert.equal(parseJournalDays("1"), 1);
    assert.equal(parseJournalDays("0"), 0);
    assert.equal(parseJournalDays("365"), 365);
    assert.equal(parseJournalDays("30.9"), 30);
    assert.equal(parseJournalDays("366"), 7);
    assert.equal(parseJournalDays("-1"), 7);
    assert.equal(parseJournalDays("abc"), 7);
    assert.equal(parseJournalDays("Infinity"), 7);
    assert.equal(parseJournalDays(undefined), 7);
    assert.deepEqual(resolveHrefTarget("/developer/panel/journal?days=30", "DEVELOPER"), { screen: "developer.journal", days: 30 });
    assert.deepEqual(resolveHrefTarget("/developer/panel/journal?days=900", "DEVELOPER"), { screen: "developer.journal", days: 7 });
  });

  it("rule 2: outcome is honoured only when it equals failed or broken", () => {
    assert.deepEqual(resolveHrefTarget("/developer/panel/journal?outcome=ok&days=3", "DEVELOPER"), {
      screen: "developer.journal",
      days: 3,
    });
    assert.deepEqual(resolveHrefTarget("/developer/panel/journal?outcome=failed", "DEVELOPER"), {
      screen: "developer.journal",
      outcome: "failed",
      days: 7,
    });
  });

  it("rule 3: a screen that is not registered for the role → null", () => {
    // Student paths for staff.
    assert.equal(resolveHrefTarget("/student/homeworks", "TEACHER"), null);
    assert.equal(resolveHrefTarget("/student/homeworks/hw_1", "DEVELOPER"), null);
    assert.equal(resolveHrefTarget("/student/numbers/010203", "TEACHER"), null);
    // Staff paths for a student.
    assert.equal(resolveHrefTarget("/teacher/calls?studentId=usr_ilya", "STUDENT"), null);
    assert.equal(resolveHrefTarget("/teacher/topics/top_1/numbers/7", "STUDENT"), null);
    // Developer screens for a teacher.
    assert.equal(resolveHrefTarget("/developer/panel", "TEACHER"), null);
    assert.equal(resolveHrefTarget("/developer/panel/journal?outcome=failed&days=1", "TEACHER"), null);
    // Developer screens for a teacher: statistics and accounts.
    assert.equal(resolveHrefTarget("/teacher/panel/statistics?period=30d", "TEACHER"), null);
    assert.equal(resolveHrefTarget("/teacher/accounts?activity=inactive", "TEACHER"), null);
    // The student card is shared by the staff (94 R4), never a student's.
    assert.deepEqual(targetForRole({ screen: "teacher.student.about", studentId: "usr_ilya" }, "DEVELOPER"), {
      screen: "teacher.student.about",
      studentId: "usr_ilya",
    });
    assert.equal(targetForRole({ screen: "teacher.student.about", studentId: "usr_ilya" }, "STUDENT"), null);
    assert.equal(resolveHrefTarget("/student/lesson", "TEACHER"), null);
    assert.equal(targetForRole(null, "TEACHER"), null);
  });

  it("rule 4: any other href → null", () => {
    const unknown = [
      "",
      "/",
      "/login",
      "/dashboard",
      "/student",
      "/student/lesson/extra",
      "/student/settings",
      "/student/homeworks/hw_1/extra",
      "/student/numbers",
      "/student/calls?studentId=usr_ilya",
      "/teacher",
      "/teacher/lessons",
      "/teacher/lessons/new",
      "/teacher/lessons/les_1/pdf",
      "/teacher/homework-plans/plan_1",
      "/teacher/groups/grp_1",
      "/teacher/students",
      "/teacher/students/usr_ilya/assign",
      "/teacher/topics/top_1",
      "/teacher/topics/top_1/numbers",
      "/teacher/calls",
      "/teacher/calls?studentId=",
      "/student/calls?scope=all",
      "/developer/accounts/extra",
      "/developer/statistics/extra",
      "/developer/panel/journal/extra",
      "/developer/panel/statistics/extra",
      // The board has no target: nothing links to it from stored text (94 §4.5).
      "/board/les_1",
      "/board",
      "/board//pdf",
      "/board/les_1/pdf/extra",
      "/board/les_1/images",
      "/call",
      "/call/",
      "/call/les_1/extra",
      "/teacher/call/les_1",
      "/student/board/les_1/pdf",
      "/files/file_1",
      "/admin/panel",
      "student/homeworks",
      "https://example.com/student/homeworks",
      "//example.com/student/homeworks",
      "javascript:alert(1)",
      "/student/homeworks/%E0%A4%A",
    ];
    for (const href of unknown) {
      for (const role of ROLES) {
        assert.equal(resolveHrefTarget(href, role), null, `${JSON.stringify(href)} as ${role}`);
      }
    }
  });

  it("a link inside a legal document opens that document, for everybody and by an old address too (100 §8.3)", () => {
    for (const role of ["STUDENT", "TEACHER", "DEVELOPER"] as const) assert.deepEqual(resolveHrefTarget("/legal/privacy", role), { screen: "legal.document", slug: "privacy" });
    assert.deepEqual(legalTarget("/legal/parent-consent"), { screen: "legal.document", slug: "consent" });
    assert.deepEqual(legalTarget("/legal/parent-terms#p2"), { screen: "legal.document", slug: "terms" });
    for (const other of ["/legal", "/legal/cookies", "/legal/privacy/print", "https://example.com/legal/privacy", "mailto:a@b.ru", "/s/abcdefghjkmn"]) assert.equal(legalTarget(other), null, other);
    // «Согласия родителей» is a page beside the students, not a student.
    assert.equal(resolveHrefTarget("/teacher/students/consents", "TEACHER"), null);
  });

  it("tolerates a trailing slash and ignores unrelated query parameters", () => {
    assert.deepEqual(resolveHrefTarget("/student/homeworks/", "STUDENT"), { screen: "student.homeworks" });
    assert.deepEqual(resolveHrefTarget("/student/homeworks?from=push", "STUDENT"), { screen: "student.homeworks" });
    assert.deepEqual(resolveHrefTarget("/teacher/calls?x=1&studentId=usr_ilya&studentId=other", "TEACHER"), {
      screen: "calls.list",
      studentId: "usr_ilya",
    });
  });
});

describe("screen registry — A2 B.4 – B.5, 00 §3", () => {
  it("has 44 screens: 12 shared, 8 student, 24 staff (96 §4.1, 100 §8.3)", () => {
    assert.equal(SCREEN_IDS.length, 44);
    const byArea = (area: string) => SCREEN_IDS.filter((id) => SCREENS[id].area === area).length;
    assert.equal(byArea("shared"), 12);
    assert.equal(byArea("student"), 8);
    assert.equal(byArea("staff"), 24);
    for (const id of SCREEN_IDS) assert.equal(SCREENS[id].id, id);
  });

  it("registers 18 staff screens for a TEACHER and 22 for a DEVELOPER; student screens for a STUDENT only", () => {
    const staff = SCREEN_IDS.filter((id) => SCREENS[id].area === "staff");
    assert.equal(staff.filter((id) => isScreenRegisteredFor(id, "TEACHER")).length, 18);
    assert.deepEqual(
      staff.filter((id) => isScreenRegisteredFor(id, "DEVELOPER")),
      [
        "content.topics",
        "content.topic",
        "content.topicEdit",
        "content.number",
        "teacher.student.about",
        "teacher.student.review",
        "teacher.student.assign",
        "teacher.student.lessons",
        "teacher.consents",
        "planner.lessons",
        "planner.drafts",
        "planner.lessonNew",
        "planner.lessonBoard",
        "planner.draftNew",
        "planner.draftBoard",
        "planner.schedule",
        "calls.list",
        "developer.accounts",
        "stats.main",
        "stats.students",
        "developer.panel",
        "developer.journal",
      ],
    );
    assert.equal(staff.some((id) => isScreenRegisteredFor(id, "STUDENT")), false);
    assert.equal(screensForRole("STUDENT").length, 11 + 8);
    assert.equal(screensForRole("TEACHER").length, 12 + 18);
    assert.equal(screensForRole("DEVELOPER").length, 12 + 22);
    for (const id of SCREEN_IDS.filter((screenId) => SCREENS[screenId].area === "student")) {
      assert.deepEqual(SCREENS[id].roles, ["STUDENT"]);
    }
  });

  it("opens the planner and the student card to both staff roles, has no groups, and the board with its PDF and the call to everyone", () => {
    for (const id of SCREEN_IDS.filter((screenId) => screenId.startsWith("planner."))) {
      assert.deepEqual(SCREENS[id].roles, ["TEACHER", "DEVELOPER"], id);
      assert.deepEqual(SCREENS[id].deferredRoles, [], id);
    }
    assert.equal(SCREEN_IDS.some((id) => id.startsWith("groups.")), false);
    for (const id of ["teacher.home", "teacher.students"] as const) {
      assert.deepEqual(SCREENS[id].roles, ["TEACHER"]);
      assert.deepEqual(SCREENS[id].deferredRoles, []);
    }
    // 94 R4: the developer opens the student card from «Аккаунты».
    for (const id of ["teacher.student.about", "teacher.student.review", "teacher.student.assign", "teacher.student.lessons"] as const) {
      assert.deepEqual(SCREENS[id].roles, ["TEACHER", "DEVELOPER"], id);
      assert.deepEqual(SCREENS[id].deferredRoles, [], id);
    }
    assert.deepEqual(SCREENS["content.topicEdit"].roles, ["DEVELOPER"]);
    for (const id of ["board.main", "board.pdf", "lessonCall.main"] as const) {
      assert.equal(SCREENS[id].area, "shared", id);
      for (const role of ROLES) assert.equal(isScreenRegisteredFor(id, role), true, `${id} for ${role}`);
    }
  });

  it("lists the primary sections in site order with the role home first", () => {
    assert.deepEqual(SECTIONS.STUDENT, ["student.home", "student.lesson", "student.homeworks", "student.deadlines", "student.theory", "student.info"]);
    assert.deepEqual(SECTIONS.TEACHER, ["teacher.home", "content.topics", "teacher.students", "planner.lessons", "planner.schedule"]);
    assert.deepEqual(SECTIONS.DEVELOPER, ["content.topics", "developer.accounts", "planner.lessons", "planner.schedule", "developer.panel"]);
    assert.deepEqual(HOME, { STUDENT: "student.home", TEACHER: "teacher.home", DEVELOPER: "content.topics" });
    for (const role of ROLES) assert.equal(SECTIONS[role][0], HOME[role]);
  });

  it("NAV_SECTIONS = SECTIONS + the settings gear, every screen registered for the role", () => {
    for (const role of ROLES) {
      const sections = NAV_SECTIONS[role];
      assert.deepEqual(sections.slice(0, -1).map((section) => section.screen), SECTIONS[role]);
      const gear = sections[sections.length - 1];
      assert.deepEqual(gear, {
        screen: "shell.settings",
        labelKey: `nav.${role.toLowerCase()}.settings`,
        webPath: `/${role.toLowerCase()}/settings`,
        placement: "gear",
      });
      assert.deepEqual(navSections(role, "gear"), [gear]);
      for (const section of sections) {
        assert.equal(isScreenRegisteredFor(section.screen, role), true, `${section.screen} for ${role}`);
        assert.ok(section.labelKey.startsWith(`nav.${role.toLowerCase()}.`), section.labelKey);
        assert.ok(section.webPath === `/${role.toLowerCase()}` || section.webPath.startsWith(`/${role.toLowerCase()}/`), section.webPath);
      }
    }
  });

  it("places the sections of the phone dock and the rest (92 §3: the dock per role)", () => {
    assert.deepEqual(
      navSections("STUDENT", "tab").map((section) => section.labelKey),
      ["nav.student.overview", "nav.student.lesson", "nav.student.homeworks", "nav.student.deadlines", "nav.student.theory"],
    );
    assert.deepEqual(navSections("STUDENT", "more").map((section) => section.screen), ["student.info"]);
    assert.deepEqual(
      navSections("TEACHER", "tab").map((section) => section.labelKey),
      ["nav.teacher.overview", "nav.teacher.topics", "nav.teacher.students", "nav.teacher.lessons", "nav.teacher.schedule"],
    );
    assert.deepEqual(navSections("TEACHER", "more"), []);
    assert.deepEqual(
      navSections("DEVELOPER", "tab").map((section) => section.labelKey),
      ["nav.developer.topics", "nav.developer.accounts", "nav.developer.lessons", "nav.developer.schedule", "nav.developer.panel"],
    );
    assert.deepEqual(navSections("DEVELOPER", "more"), []);
  });

  it("finds a section per role and recognises screen ids", () => {
    // Calls and statistics are pages of a section (the header switch, the panel), not sections of their own.
    assert.equal(findNavSection("TEACHER", "planner.schedule")?.labelKey, "nav.teacher.schedule");
    assert.equal(findNavSection("DEVELOPER", "planner.lessons")?.labelKey, "nav.developer.lessons");
    assert.equal(findNavSection("TEACHER", "calls.list"), null);
    assert.equal(findNavSection("DEVELOPER", "stats.main"), null);
    assert.equal(findNavSection("STUDENT", "calls.list"), null);
    assert.equal(findNavSection("TEACHER", "planner.drafts"), null);
    assert.equal(isScreenId("student.home"), true);
    assert.equal(isScreenId("student.overview"), false);
    assert.equal(isScreenId("toString"), false);
  });
});
