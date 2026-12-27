/**
 * Screen registry: every `ScreenId`, the roles it is registered for, its site route, and each role's
 * primary sections (label key, site path, placement) in site order.
 * Sources: 100 §8.3 and docs/spec/96-sync-contract.md §4.1 on top of 94-sync-contract.md §4.1 and 92-sync-contract.md §4
 * (supersedes 90-addendum-2 B.4 – B.5 and 00 §3.1 – §3.2).
 *
 * Pure data + helpers: no React, no expo-router. The shell maps `ScreenId` → routes on top of this.
 *
 * Rules (00 §3.1, A2 B.7):
 * - A screen is mounted only in the navigator of a role it is registered for.
 * - A link / notification target / history reference whose screen is not registered for the current role is
 *   NOT offered (plain text or omitted) — never a tappable element that bounces to the home screen.
 * - A section may have several segments (`SECTION_SEGMENTS`): lessons | drafts; students | calls (TEACHER);
 *   accounts | calls (DEVELOPER); panel | journal | statistics (DEVELOPER). They share one dock item.
 */
import type { NavSection, ScreenId, UserRole } from "@/api/types";

export type { NavSection, ScreenId };

/** Which part of the app a screen belongs to: 12 shared, 8 student, 24 staff (96 §4.1, 100 §8.3). */
export type ScreenArea = "shared" | "student" | "staff";

export type ScreenDefinition = {
  id: ScreenId;
  area: ScreenArea;
  /** Roles the screen is registered for (`●` in A2 B.4). */
  roles: readonly UserRole[];
  /**
   * Roles the site guard allows but that are out of scope in v1 (`○` in A2 B.4, decisions N2 / N3):
   * the screen is NOT mounted for them.
   */
  deferredRoles: readonly UserRole[];
  /**
   * Site routes of the screen, for traceability only (`{param}` = dynamic segment). Staff routes are written
   * with the `/teacher` prefix; `/developer/…` is the same path (site rewrite). Empty = no route on the site
   * (a header control or a panel).
   */
  siteRoutes: readonly string[];
  /** Owner spec section that describes the screen. */
  owner: string;
};

const ALL_ROLES: readonly UserRole[] = ["TEACHER", "DEVELOPER", "STUDENT"];
const STUDENT_ONLY: readonly UserRole[] = ["STUDENT"];
const TEACHER_ONLY: readonly UserRole[] = ["TEACHER"];
const DEVELOPER_ONLY: readonly UserRole[] = ["DEVELOPER"];
const STAFF: readonly UserRole[] = ["TEACHER", "DEVELOPER"];
const NONE: readonly UserRole[] = [];

function screen(
  id: ScreenId,
  area: ScreenArea,
  roles: readonly UserRole[],
  siteRoutes: readonly string[],
  owner: string,
  deferredRoles: readonly UserRole[] = NONE,
): ScreenDefinition {
  return { id, area, roles, deferredRoles, siteRoutes, owner };
}

/** The 44 registered screens (96 §4.1, 100 §8.3). */
export const SCREENS: Readonly<Record<ScreenId, ScreenDefinition>> = {
  // ── shell and shared ──
  "auth.launch": screen("auth.launch", "shared", ALL_ROLES, ["/", "/dashboard"], "01 §1.1"),
  "auth.login": screen("auth.login", "shared", ALL_ROLES, ["/login"], "01 §1.2"),
  // The rules of the platform a teacher and a developer accept once: it stands instead of the role's tree (100 §8.1).
  "auth.terms": screen("auth.terms", "shared", STAFF, ["/consent"], "100-consent §2.2"),
  // The four legal documents: every role and signed out.
  "legal.index": screen("legal.index", "shared", ALL_ROLES, ["/legal"], "100-consent §2.3"),
  "legal.document": screen("legal.document", "shared", ALL_ROLES, ["/legal/{slug}"], "100-consent §2.3"),
  "shell.notifications": screen("shell.notifications", "shared", ALL_ROLES, [], "01 §1.4"),
  "shell.settings": screen(
    "shell.settings",
    "shared",
    ALL_ROLES,
    ["/teacher/settings", "/developer/settings", "/student/settings"],
    "01 §1.5, 08 §9.2",
  ),
  "shell.numberSearch": screen("shell.numberSearch", "shared", ALL_ROLES, [], "01 §3.9"),
  "shared.fileViewer": screen("shared.fileViewer", "shared", ALL_ROLES, ["/files/{fileId}"], "09 §5.2"),
  // The lesson whiteboard: a root-stack overlay, full screen, no dock (93-sync-whiteboard §3.8.1).
  "board.main": screen("board.main", "shared", ALL_ROLES, ["/board/{lessonId}"], "93-whiteboard §3.8"),
  // The PDF of a closed board, kept for 7 days: every entry opens this screen (96 R27).
  "board.pdf": screen("board.pdf", "shared", ALL_ROLES, ["/board/{lessonId}/pdf"], "95-whiteboard §3.8"),
  // The lesson's video call. `calls.*` are the parent calls (96 R6).
  "lessonCall.main": screen("lessonCall.main", "shared", ALL_ROLES, ["/call/{lessonId}"], "95-lesson-call §3.8"),

  // ── STUDENT ──
  "student.home": screen("student.home", "student", STUDENT_ONLY, ["/student"], "02 S1"),
  "student.lesson": screen("student.lesson", "student", STUDENT_ONLY, ["/student/lesson"], "03 L1 / L2"),
  "student.homeworks": screen("student.homeworks", "student", STUDENT_ONLY, ["/student/homeworks"], "03 H1"),
  "student.homework": screen("student.homework", "student", STUDENT_ONLY, ["/student/homeworks/{assignmentId}"], "03 H2 – H4"),
  "student.deadlines": screen("student.deadlines", "student", STUDENT_ONLY, ["/student/deadlines"], "02 S4"),
  "student.theory": screen("student.theory", "student", STUDENT_ONLY, ["/student/theory"], "02 S2"),
  "student.info": screen("student.info", "student", STUDENT_ONLY, ["/student/info"], "02 S5"),
  "student.number": screen("student.number", "student", STUDENT_ONLY, ["/student/numbers/{number}"], "02 S3"),

  // ── TEACHER and DEVELOPER ──
  "teacher.home": screen("teacher.home", "staff", TEACHER_ONLY, ["/teacher"], "04 S1"),
  "content.topics": screen("content.topics", "staff", STAFF, ["/teacher/topics"], "07 §1.1, §1.4, §1.5"),
  "content.topic": screen("content.topic", "staff", STAFF, ["/teacher/topics/{topicId}"], "07 §1.2"),
  "content.topicEdit": screen("content.topicEdit", "staff", DEVELOPER_ONLY, ["/teacher/topics/{topicId}/edit"], "07 §1.3, §1.5"),
  "content.number": screen("content.number", "staff", STAFF, ["/teacher/topics/{topicId}/numbers/{number}"], "07 §1.4b"),
  "teacher.students": screen("teacher.students", "staff", TEACHER_ONLY, ["/teacher/students"], "91-teacher S2"),
  // The developer opens the student card too (owner 09.12.2026, 94 R4): `/developer/students/{id}`, a stack
  // screen above «аккаунты».
  "teacher.student.about": screen("teacher.student.about", "staff", STAFF, ["/teacher/students/{studentId}"], "91-teacher S3, 94 R4"),
  "teacher.student.review": screen("teacher.student.review", "staff", STAFF, ["/teacher/students/{studentId}/review"], "04 S3, S4, S8, 94 R4"),
  "teacher.student.assign": screen("teacher.student.assign", "staff", STAFF, ["/teacher/students/{studentId}/assign"], "04 S5, 94 R4"),
  "teacher.student.lessons": screen("teacher.student.lessons", "staff", STAFF, ["/teacher/students/{studentId}/lessons"], "04 S6, 94 R4"),
  // «Согласия родителей»: who has got the link and who has answered.
  "teacher.consents": screen("teacher.consents", "staff", STAFF, ["/teacher/students/consents"], "100-consent §2.9"),
  "planner.lessons": screen("planner.lessons", "staff", STAFF, ["/teacher/lessons"], "05 §1.1"),
  "planner.drafts": screen("planner.drafts", "staff", STAFF, ["/teacher/homework-plans"], "05 §1.5"),
  "planner.lessonNew": screen("planner.lessonNew", "staff", STAFF, ["/teacher/lessons/new", "/teacher/students/{studentId}/lessons/new"], "05 §1.2 (= 04 S7)"),
  "planner.lessonBoard": screen("planner.lessonBoard", "staff", STAFF, ["/teacher/lessons/{lessonId}"], "05 §1.3, §1.4"),
  "planner.draftNew": screen("planner.draftNew", "staff", STAFF, ["/teacher/homework-plans/new"], "05 §1.6"),
  "planner.draftBoard": screen("planner.draftBoard", "staff", STAFF, ["/teacher/homework-plans/{planId}"], "05 §1.7"),
  "planner.schedule": screen("planner.schedule", "staff", STAFF, ["/teacher/schedule"], "91-lessons §2"),
  "calls.list": screen("calls.list", "staff", STAFF, ["/teacher/calls"], "06 §1.4, 91-teacher §2.8"),
  "developer.accounts": screen("developer.accounts", "staff", DEVELOPER_ONLY, ["/teacher/accounts"], "04 S9, 91-developer"),
  "stats.main": screen("stats.main", "staff", DEVELOPER_ONLY, ["/teacher/panel/statistics"], "95-developer §3.6.1"),
  // On the site the students' list is a part of the same page (`?q=`, `?topic=`, `?filter=attention`).
  "stats.students": screen("stats.students", "staff", DEVELOPER_ONLY, ["/teacher/panel/statistics"], "95-developer §3.6.2"),
  "developer.panel": screen("developer.panel", "staff", DEVELOPER_ONLY, ["/teacher/panel"], "07 §1.9"),
  "developer.journal": screen("developer.journal", "staff", DEVELOPER_ONLY, ["/teacher/panel/journal"], "07 §1.10, 91-developer"),
};

/** Every `ScreenId`, in registry order. */
export const SCREEN_IDS = Object.keys(SCREENS) as readonly ScreenId[];

/** True when `value` is a registered `ScreenId`. */
export function isScreenId(value: string): value is ScreenId {
  return Object.prototype.hasOwnProperty.call(SCREENS, value);
}

/** True when the screen is mounted in the navigator of `role`. */
export function isScreenRegisteredFor(screenId: ScreenId, role: UserRole): boolean {
  return SCREENS[screenId].roles.includes(role);
}

/** The screens registered for `role`, in registry order. */
export function screensForRole(role: UserRole): readonly ScreenId[] {
  return SCREEN_IDS.filter((id) => isScreenRegisteredFor(id, role));
}

// ───────────────────────────── primary sections ─────────────────────────────

/** Primary sections of each role's root navigator, in site order (without the settings gear). */
export const SECTIONS: Readonly<Record<UserRole, readonly ScreenId[]>> = {
  STUDENT: ["student.home", "student.lesson", "student.homeworks", "student.deadlines", "student.theory", "student.info"],
  TEACHER: ["teacher.home", "content.topics", "teacher.students", "planner.lessons", "planner.schedule"],
  DEVELOPER: ["content.topics", "developer.accounts", "planner.lessons", "planner.schedule", "developer.panel"],
};

/** Role home: where the app lands after sign-in and where the logo leads. */
export const HOME: Readonly<Record<UserRole, ScreenId>> = {
  STUDENT: "student.home",
  TEACHER: "teacher.home",
  DEVELOPER: "content.topics",
};

/**
 * The navigation model of each role: its primary sections in site order, then the settings gear.
 * `labelKey` is a path under `dict` (the lower-case `dict.nav.<role>.<item>` strings); `placement` is where
 * the section sits on a PHONE (docs/design/glass-over-paper.md §5): "tab" — in the dock; "more" — not in
 * the phone dock (the student's info is in the profile); a tablet shows every section in the dock.
 * Docks (owner's decision, 92 §4): STUDENT обзор · урок · дз · расписание · теория (+ инфа on a tablet);
 * TEACHER обзор · темы · ученики · занятия · расписание; DEVELOPER темы · аккаунты · занятия · расписание ·
 * дев-панель. No «ещё»: calls, the journal and the statistics are segments of a section.
 */
export const NAV_SECTIONS: Readonly<Record<UserRole, readonly NavSection[]>> = {
  STUDENT: [
    { screen: "student.home", labelKey: "nav.student.overview", webPath: "/student", placement: "tab" },
    { screen: "student.lesson", labelKey: "nav.student.lesson", webPath: "/student/lesson", placement: "tab" },
    { screen: "student.homeworks", labelKey: "nav.student.homeworks", webPath: "/student/homeworks", placement: "tab" },
    { screen: "student.deadlines", labelKey: "nav.student.deadlines", webPath: "/student/deadlines", placement: "tab" },
    { screen: "student.theory", labelKey: "nav.student.theory", webPath: "/student/theory", placement: "tab" },
    { screen: "student.info", labelKey: "nav.student.info", webPath: "/student/info", placement: "more" },
    { screen: "shell.settings", labelKey: "nav.student.settings", webPath: "/student/settings", placement: "gear" },
  ],
  TEACHER: [
    { screen: "teacher.home", labelKey: "nav.teacher.overview", webPath: "/teacher", placement: "tab" },
    { screen: "content.topics", labelKey: "nav.teacher.topics", webPath: "/teacher/topics", placement: "tab" },
    { screen: "teacher.students", labelKey: "nav.teacher.students", webPath: "/teacher/students", placement: "tab" },
    { screen: "planner.lessons", labelKey: "nav.teacher.lessons", webPath: "/teacher/lessons", placement: "tab" },
    { screen: "planner.schedule", labelKey: "nav.teacher.schedule", webPath: "/teacher/schedule", placement: "tab" },
    { screen: "shell.settings", labelKey: "nav.teacher.settings", webPath: "/teacher/settings", placement: "gear" },
  ],
  DEVELOPER: [
    { screen: "content.topics", labelKey: "nav.developer.topics", webPath: "/developer/topics", placement: "tab" },
    { screen: "developer.accounts", labelKey: "nav.developer.accounts", webPath: "/developer/accounts", placement: "tab" },
    { screen: "planner.lessons", labelKey: "nav.developer.lessons", webPath: "/developer/lessons", placement: "tab" },
    { screen: "planner.schedule", labelKey: "nav.developer.schedule", webPath: "/developer/schedule", placement: "tab" },
    { screen: "developer.panel", labelKey: "nav.developer.panel", webPath: "/developer/panel", placement: "tab" },
    { screen: "shell.settings", labelKey: "nav.developer.settings", webPath: "/developer/settings", placement: "gear" },
  ],
};

/** Sections of `role` with the given placement, in site order. */
export function navSections(role: UserRole, placement?: NavSection["placement"]): readonly NavSection[] {
  const sections = NAV_SECTIONS[role];
  return placement === undefined ? sections : sections.filter((section) => section.placement === placement);
}

/** The section entry of `screenId` for `role`, or null when the screen is not a primary section of that role. */
export function findNavSection(role: UserRole, screenId: ScreenId): NavSection | null {
  return NAV_SECTIONS[role].find((section) => section.screen === screenId) ?? null;
}

/**
 * Screens that belong to one primary section although only the first is listed in `SECTIONS` (92 §4): a
 * section with segments is one tab whose root is REPLACED on a segment switch (`tabSegment`), like the site's
 * header switches. `calls.list` is the second segment of «ученики» for a TEACHER and of «аккаунты» for a
 * DEVELOPER — read it with `sectionSegments(role, section)`.
 */
export const SECTION_SEGMENTS: Readonly<Record<UserRole, Readonly<Partial<Record<ScreenId, readonly ScreenId[]>>>>> = {
  STUDENT: {},
  TEACHER: {
    "planner.lessons": ["planner.lessons", "planner.drafts"],
    "teacher.students": ["teacher.students", "calls.list"],
  },
  DEVELOPER: {
    "planner.lessons": ["planner.lessons", "planner.drafts"],
    "developer.accounts": ["developer.accounts", "calls.list"],
    "developer.panel": ["developer.panel", "developer.journal", "stats.main"],
  },
};

/** The segments of a section for `role` (the section alone when it has none). */
export function sectionSegments(role: UserRole, section: ScreenId): readonly ScreenId[] {
  return SECTION_SEGMENTS[role][section] ?? [section];
}

/** The primary section a segment screen belongs to for `role`, or null. */
export function sectionOfSegment(role: UserRole, screen: ScreenId): ScreenId | null {
  for (const [section, segments] of Object.entries(SECTION_SEGMENTS[role]) as [ScreenId, readonly ScreenId[]][]) {
    if (segments.includes(screen)) return section;
  }
  return null;
}

/** Tabs of `developer.panel`, in site order; an unknown value falls back to the first ("status"). */
export const DEVELOPER_PANEL_TABS = ["status", "actions", "broadcast", "settings"] as const;
