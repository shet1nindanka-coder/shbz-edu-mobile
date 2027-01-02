/**
 * Route table: `ScreenId` (+ params) → expo-router href, and the rule for getting there.
 * Sources: 100 §8.3 and docs/spec/96-sync-contract.md §4 on top of 94-sync-contract.md §4 and 92-sync-contract.md §4 (supersedes
 * 00 §3.1 – §3.3 and 90-addendum-2 B.4 – B.7).
 *
 * Pure: no React, no expo-router — `navigate.ts` applies the result. Unit-tested in
 * `tests/shell-routes.test.ts`, which also checks that every pattern below has a route file.
 *
 * ┌──────────────────────────────────────────────────────────────────────────────────────────────────────┐
 * │ ROUTE TABLE (files under src/app; URL = the path without the `(group)` folders)                      │
 * ├───────────────────────────┬───────────────────────────────────────────────┬──────────────────────────┤
 * │ ScreenId                  │ URL (params; `?x` = query)                    │ Lives in                 │
 * ├───────────────────────────┼───────────────────────────────────────────────┼──────────────────────────┤
 * │ auth.launch               │ /                                             │ root stack               │
 * │ auth.login                │ /login                                        │ root stack (signed out)  │
 * │ auth.terms                │ /consent                                      │ root stack, instead of the role tree (T · D) │
 * │ legal.index               │ /legal                                        │ root stack, push; signed out too │
 * │ legal.document            │ /legal/[slug]                                 │ root stack, push; signed out too │
 * │ shell.settings            │ /settings ?passwordWeak=1                     │ root stack, push         │
 * │ shell.notifications       │ /notifications                                │ root stack, sheet        │
 * │ shell.numberSearch        │ /number-search                                │ root stack, modal        │
 * │ shared.fileViewer         │ /file-viewer ?files ?index                    │ root stack, full screen  │
 * │ board.main                │ /board/[lessonId]                             │ root stack, full screen, no dock, no edge swipe │
 * │ board.pdf                 │ /board/[lessonId]/pdf                         │ root stack, full screen, no dock │
 * │ lessonCall.main           │ /call/[lessonId]                              │ root stack, full screen, no dock, no edge swipe │
 * │ (mock builds) Demo data   │ /demo                                         │ root stack               │
 * ├───────────────────────────┼───────────────────────────────────────────────┼──────────────────────────┤
 * │ student.home              │ /student                                      │ tab 1 «обзор» (stack)    │
 * │ student.lesson            │ /student/lesson ?number ?lesson               │ tab 2 «занятие»          │
 * │ student.homeworks         │ /student/homeworks ?gone=1                    │ tab 3 «дз» (stack)       │
 * │ student.deadlines         │ /student/deadlines ?day ?lesson ?signUp=1 ?top=1 │ tab 4 «расписание»    │
 * │ student.theory            │ /student/theory ?topic                        │ tab 5 «теория»           │
 * │ student.info              │ /student/info ?exam                           │ tab 6 «инфа» (tablet dock; a phone opens it from the profile) │
 * │ student.homework          │ /student/homeworks/[assignmentId] ?checked=1 ?number │ student stack, over tabs │
 * │ student.number            │ /student/numbers/[number]                     │ student stack, over tabs │
 * ├───────────────────────────┼───────────────────────────────────────────────┼──────────────────────────┤
 * │ teacher.home              │ /teacher                                      │ tab 1 «обзор»            │
 * │ content.topics            │ /teacher/topics                               │ tab 2 «темы» (stack)     │
 * │ content.topic             │ /teacher/topics/[topicId]                     │ tab 2 stack              │
 * │ teacher.students          │ /teacher/students                             │ tab 3 «ученики» (seg. 1) │
 * │ calls.list                │ /teacher/calls ?studentId ?scope=all          │ tab 3 «ученики» (seg. 2) │
 * │ planner.lessons           │ /teacher/lessons                              │ tab 4 «занятия» (seg. 1) │
 * │ planner.drafts            │ /teacher/homework-plans                       │ tab 4 «занятия» (seg. 2) │
 * │ planner.schedule          │ /teacher/schedule ?day                        │ tab 5 «расписание»       │
 * │ teacher.consents          │ /teacher/students/consents                    │ teacher stack, over tabs │
 * │ teacher.student.about     │ /teacher/students/[studentId]                 │ teacher stack, over tabs │
 * │ teacher.student.review    │ /teacher/students/[studentId]/review ?assignmentId │ teacher stack       │
 * │ teacher.student.assign    │ /teacher/students/[studentId]/assign          │ teacher stack, over tabs │
 * │ teacher.student.lessons   │ /teacher/students/[studentId]/lessons         │ teacher stack, over tabs │
 * │ planner.lessonNew         │ /teacher/lessons/new ?studentId ?kind=open ?day │ teacher stack, over tabs │
 * │ planner.lessonBoard       │ /teacher/lessons/[lessonId]                   │ teacher stack, over tabs │
 * │ planner.draftNew          │ /teacher/homework-plans/new ?lessonId ?studentId │ teacher stack         │
 * │ planner.draftBoard        │ /teacher/homework-plans/[planId]              │ teacher stack, over tabs │
 * │ content.number            │ /teacher/topics/[topicId]/numbers/[number]    │ teacher stack, over tabs │
 * ├───────────────────────────┼───────────────────────────────────────────────┼──────────────────────────┤
 * │ content.topics            │ /developer/topics                             │ tab 1 «темы» (stack)     │
 * │ content.topic             │ /developer/topics/[topicId]                   │ tab 1 stack              │
 * │ developer.accounts        │ /developer/accounts ?activity=inactive        │ tab 2 «аккаунты» (seg. 1)│
 * │ calls.list                │ /developer/calls ?studentId ?scope=all        │ tab 2 «аккаунты» (seg. 2)│
 * │ planner.lessons           │ /developer/lessons                            │ tab 3 «занятия» (seg. 1) │
 * │ planner.drafts            │ /developer/homework-plans                     │ tab 3 «занятия» (seg. 2) │
 * │ planner.schedule          │ /developer/schedule ?day                      │ tab 4 «расписание»       │
 * │ developer.panel           │ /developer/panel ?tab                         │ tab 5 «дев-панель» (seg. 1)│
 * │ developer.journal         │ /developer/panel/journal ?outcome ?days ?section ?actor │ tab 5 (seg. 2) │
 * │ stats.main                │ /developer/panel/statistics ?period ?from ?to ?sort │ tab 5 (seg. 3)     │
 * │ stats.students            │ /developer/panel/statistics/students ?topic ?q │ tab 5 stack, over seg. 3 │
 * │ planner.lessonNew / …     │ /developer/lessons/new ?studentId ?kind ?day, /lessons/[lessonId], /homework-plans/new, /[planId] │ developer stack │
 * │ teacher.consents          │ /developer/students/consents                  │ developer stack, over tabs│
 * │ teacher.student.about     │ /developer/students/[studentId]               │ developer stack, over tabs│
 * │ teacher.student.review    │ /developer/students/[studentId]/review ?assignmentId │ developer stack   │
 * │ teacher.student.assign    │ /developer/students/[studentId]/assign        │ developer stack, over tabs│
 * │ teacher.student.lessons   │ /developer/students/[studentId]/lessons       │ developer stack, over tabs│
 * │ content.topicEdit         │ /developer/topics/[topicId]/edit              │ developer stack, over tabs│
 * │ content.number            │ /developer/topics/[topicId]/numbers/[number]  │ developer stack, over tabs│
 * └───────────────────────────┴───────────────────────────────────────────────┴──────────────────────────┘
 *
 * The role folders are route groups with one real segment inside — `(student)/student/…`,
 * `(teacher)/teacher/…`, `(developer)/developer/…` — so the three trees never share a URL (the same
 * paths as the site) and each group's layout is guarded by the role. The bare `/developer` has no screen:
 * `(developer)/developer/(tabs)/index.tsx` only redirects to the role home `/developer/topics`.
 *
 * HOW A LINK IS OPENED (`placement`):
 * - `tabRoot`    — everything above the tabs is dismissed, the tab is selected, its stack returns to the root. Asked for
 *                  while it stands there already, the page scrolls to its top (`announceTabAgain`).
 * - `tabDetail`  — the same for the tab root it belongs to, then the detail is pushed over it together
 *                  with the lists in between, so "back" returns to that list (a topic). With a `segment`
 *                  the detail belongs to that page of the tab: the root is replaced by it first (96 R33).
 * - `tabSegment` — another root of the same tab (drafts, calls, journal, statistics): the tab is selected
 *                  and its root is REPLACED, never pushed over.
 * - `stack`      — pushed in the role's stack above the tabs; the originating tab stays selected, so "back" returns to the
 *                  page the link was on, with its day and its scroll. A student's homework opens this way too (test
 *                  people, round 4), as his number and every page of the staff do; the dock keeps «дз» lit by its path.
 * - `overlay`    — pushed in the root stack (settings, sheets, the lesson whiteboard, its PDF, the call); an open
 *                  bell or number-search sheet is closed first (96 R28).
 * - `auth`       — never opened by a link; the session state decides.
 *
 * A link whose screen is not registered for the current role resolves to `null` and must be rendered as
 * plain text (A2 B.2): never a tappable element that bounces home.
 */
import {
  STATS_PRESETS,
  TEACHER_SORTS,
  type DeveloperPanelTab,
  type JournalOutcome,
  type LegalDocumentSlug,
  type NavTarget,
  type ScreenId,
  type StatsPreset,
  type TeacherSort,
  type UserRole,
} from "@/api/types";
import { parseExamKind } from "@/domain/exam-kind";
import { isPlausibleFileId } from "@/domain/file-access";
import { parseJournalSections } from "@/domain/journal-query";
import { parseDayKey } from "@/domain/stats-period";
import { isLegalSlug, movedLegalSlug } from "@/lib/legal";

import { DEVELOPER_PANEL_TABS, HOME, isScreenRegisteredFor } from "./registry";

// ───────────────────────────── params ─────────────────────────────

/**
 * A file handed to the viewer: a stored file, a photo, or an already downloaded document (`localUri`).
 * `localUri` never travels in the URL: `openFiles` hands it over in memory (`viewer-handoff.ts`).
 */
export type FileViewerFile = { id: string; originalName: string; mimeType: string; size?: number; localUri?: string };

/** Period of the statistics page in a link. The default — this month — has no param; `from` / `to` only with "custom". */
export type StatsPeriodParams = { period?: Exclude<StatsPreset, "month">; from?: string; to?: string };
/** Sort of the teachers' work in a link; the default (homework issued) has no param. */
export type TeacherSortParam = Exclude<TeacherSort, "homework">;

/** Route params of every screen (`undefined` = none). These are the props of the screen components. */
export type ScreenParams = {
  "auth.launch": undefined;
  "auth.login": undefined;
  "auth.terms": undefined;
  "legal.index": undefined;
  "legal.document": { slug: LegalDocumentSlug };
  "shell.notifications": undefined;
  /** `passwordWeak` — the «Имя и пароль» sheet opens with its notice (`?passwordWeak=1`, once after a sign-in). */
  "shell.settings": { passwordWeak?: true } | undefined;
  "shell.numberSearch": undefined;
  "shared.fileViewer": { files: FileViewerFile[]; initialIndex?: number; title?: string };
  /** Any non-empty id: the route param is untrusted, the API answers 404 for a lesson that is not there. */
  "board.main": { lessonId: string };
  "board.pdf": { lessonId: string };
  "lessonCall.main": { lessonId: string };
  "student.home": undefined;
  /**
   * `number` — the number of the lesson whose card is open (`?number=312`), from the page of that number. `lesson` — which of his lessons to open
   * (`?lesson=`) when two are on at once: open now, it is his choice; else the link is the plain one (102 · 4.14). Untrusted, like every param.
   */
  "student.lesson": { number?: string; lesson?: string } | undefined;
  /** `gone` — the homework the student opened was cancelled or is not his (`?gone=1`, the site's redirect). */
  "student.homeworks": { gone?: true } | undefined;
  /** `checked` — opened from a finished check (`?checked=1`): the student came for its result, not for the list of numbers. */
  /** … `number` — the number whose card is open (`?number=215`), from the page of that number. */
  "student.homework": { assignmentId: string; checked?: true; number?: string };
  /**
   * `day` — the calendar day to show («2026-12-27»), `lesson` — the lesson of that day the student came for, `signUp` — he
   * came for «Можно записаться» (`?signUp=1`), `top` — for the page itself, from its beginning, not for what the day holds (`?top=1`).
   */
  "student.deadlines": { day?: string; lesson?: string; signUp?: true; top?: true } | undefined;
  /** `topicId` — the topic's card is scrolled into view and lit for a moment (`?topic=`). */
  "student.theory": { topicId?: string } | undefined;
  /** `oge` — the title «ОГЭ» is open; ЕГЭ, the default, has no param (98 §5.1). */
  "student.info": { exam?: "oge" } | undefined;
  "student.number": { number: string };
  "teacher.home": undefined;
  "teacher.students": undefined;
  "teacher.consents": undefined;
  /** «Об ученике» — the default tab of the student card. */
  "teacher.student.about": { studentId: string };
  /** `assignmentId` — scroll the review list to that homework (history reference). */
  "teacher.student.review": { studentId: string; assignmentId?: string };
  "teacher.student.assign": { studentId: string };
  "teacher.student.lessons": { studentId: string };
  "content.topics": undefined;
  "content.topic": { topicId: string };
  "content.topicEdit": { topicId: string };
  "content.number": { topicId: string; number: string };
  "planner.lessons": undefined;
  "planner.drafts": undefined;
  /**
   * «Новое занятие»: `kind: "open"` = an open lesson with sign-up (`?kind=open`; a `studentId` beside it is only for the way back to
   * «Одному ученику»); otherwise no `studentId` = the student chooser (`planner.getLessonTargets`), with it = the individual lesson form.
   * `day` — «Составить» under an empty day of the schedule (`?day=2027-01-08`, 102 · 4.3): the form opens with that day and no hour. The page carries it
   * through its own `replace`s; a day that is over is not handed to it (`composeDayParam`).
   */
  "planner.lessonNew": { studentId?: string; kind?: "open"; day?: string };
  /**
   * `studentId` — whose window to open over the board («Нужен твой взгляд» of the overview); an unknown one changes nothing.
   * `homeworkNumberId` — on which of his numbers; it says nothing without the student.
   */
  "planner.lessonBoard": { lessonId: string; studentId?: string; homeworkNumberId?: string };
  /** Never opened without one of the two (the site answers 404). */
  /** Without params — the chooser of the student (98 §5.1). */
  "planner.draftNew": { lessonId?: string; studentId?: string };
  "planner.draftBoard": { planId: string };
  /** `day` — the calendar day to show («2026-12-27»); without it the page stays on the day it has. */
  "planner.schedule": { day?: string } | undefined;
  /**
   * `studentId` — the row is scrolled into view and flashed for 1500 ms; nothing is expanded. `scope: "all"` — the
   * list opens on «Все ученики» (the summary reminder); the default, the favourites, has no param.
   */
  "calls.list": { studentId?: string; scope?: "all" };
  /** `activity: "inactive"` — the statistics' «gone» link (`?activity=inactive`); the filter is set. */
  "developer.accounts": { activity?: "inactive" } | undefined;
  /** Period and teachers sort (`?period=prev-month`, `?period=custom&from=&to=`, `?sort=`); the defaults have no param. */
  "stats.main": StatsPeriodParams & { sort?: TeacherSortParam };
  /** The students of a topic, or a search by name; neither = «Требуют внимания». Opened from `stats.main` with `push`. */
  "stats.students": { topic?: string; q?: string };
  "developer.panel": { tab?: DeveloperPanelTab };
  /** Initial, editable filters; `section` = journal sections joined with «,» (`?section=a,b`), `actor` = a user id. */
  "developer.journal": { outcome?: JournalOutcome; days?: number; section?: string; actor?: string };
};

/** A link to any screen: `{ screen }` plus that screen's params. Every `NavTarget` is an `AppLink`. */
export type AppLink = {
  [S in ScreenId]: ScreenParams[S] extends undefined ? { screen: S } : { screen: S } & ScreenParams[S];
}[ScreenId];

/** Compile-time proof that the notification / search targets are a subset of what the app can open. */
type AssertTargetsAreLinks = NavTarget extends AppLink ? true : never;
export const NAV_TARGETS_ARE_LINKS: AssertTargetsAreLinks = true;

/** What `router.push` takes: a pattern with `[param]` segments and string params (path and query). */
export type AppHref = { pathname: string; params?: Record<string, string> };

export type RoutePlacement = "auth" | "overlay" | "tabRoot" | "tabDetail" | "tabSegment" | "stack";

export type RouteDefinition = {
  /** URL pattern, e.g. "/student/homeworks/[assignmentId]". */
  pattern: string;
  placement: RoutePlacement;
  /**
   * `tabDetail` / `tabSegment`: pattern of the root of the tab the screen lives in. The lists between the
   * root and a detail are not listed here: every stack folder declares its list as the `anchor`, and the
   * detail is pushed `withAnchor`, so expo-router puts them underneath by itself.
   */
  root?: string;
  /**
   * `tabDetail` only: pattern of the page of the tab (a `tabSegment`) the detail lies over. The root is replaced by it
   * before the detail is pushed; without it a link would push the detail over the tab's first page (96 R33).
   */
  segment?: string;
};

// ───────────────────────────── the table ─────────────────────────────

const STUDENT_ROUTES: Partial<Record<ScreenId, RouteDefinition>> = {
  "student.home": { pattern: "/student", placement: "tabRoot" },
  "student.info": { pattern: "/student/info", placement: "tabRoot" },
  "student.lesson": { pattern: "/student/lesson", placement: "tabRoot" },
  "student.homeworks": { pattern: "/student/homeworks", placement: "tabRoot" },
  "student.homework": { pattern: "/student/homeworks/[assignmentId]", placement: "stack" },
  "student.deadlines": { pattern: "/student/deadlines", placement: "tabRoot" },
  "student.theory": { pattern: "/student/theory", placement: "tabRoot" },
  "student.number": { pattern: "/student/numbers/[number]", placement: "stack" },
};

const TEACHER_ROUTES: Partial<Record<ScreenId, RouteDefinition>> = {
  "teacher.home": { pattern: "/teacher", placement: "tabRoot" },
  "content.topics": { pattern: "/teacher/topics", placement: "tabRoot" },
  "content.topic": { pattern: "/teacher/topics/[topicId]", placement: "tabDetail", root: "/teacher/topics" },
  "teacher.students": { pattern: "/teacher/students", placement: "tabRoot" },
  // The second segment of «ученики» (the header switch «Звонки родителям»): it replaces the list.
  "calls.list": { pattern: "/teacher/calls", placement: "tabSegment", root: "/teacher/students" },
  "planner.lessons": { pattern: "/teacher/lessons", placement: "tabRoot" },
  "planner.drafts": { pattern: "/teacher/homework-plans", placement: "tabSegment", root: "/teacher/lessons" },
  "planner.schedule": { pattern: "/teacher/schedule", placement: "tabRoot" },
  // A file beside `[studentId]/`: a static segment wins over the dynamic one.
  "teacher.consents": { pattern: "/teacher/students/consents", placement: "stack" },
  "teacher.student.about": { pattern: "/teacher/students/[studentId]", placement: "stack" },
  "teacher.student.review": { pattern: "/teacher/students/[studentId]/review", placement: "stack" },
  "teacher.student.assign": { pattern: "/teacher/students/[studentId]/assign", placement: "stack" },
  "teacher.student.lessons": { pattern: "/teacher/students/[studentId]/lessons", placement: "stack" },
  "planner.lessonNew": { pattern: "/teacher/lessons/new", placement: "stack" },
  "planner.lessonBoard": { pattern: "/teacher/lessons/[lessonId]", placement: "stack" },
  "planner.draftNew": { pattern: "/teacher/homework-plans/new", placement: "stack" },
  "planner.draftBoard": { pattern: "/teacher/homework-plans/[planId]", placement: "stack" },
  "content.number": { pattern: "/teacher/topics/[topicId]/numbers/[number]", placement: "stack" },
};

const DEVELOPER_ROUTES: Partial<Record<ScreenId, RouteDefinition>> = {
  "content.topics": { pattern: "/developer/topics", placement: "tabRoot" },
  "content.topic": { pattern: "/developer/topics/[topicId]", placement: "tabDetail", root: "/developer/topics" },
  "developer.accounts": { pattern: "/developer/accounts", placement: "tabRoot" },
  // The second segment of «аккаунты» (read-only calls of every student).
  "calls.list": { pattern: "/developer/calls", placement: "tabSegment", root: "/developer/accounts" },
  "planner.lessons": { pattern: "/developer/lessons", placement: "tabRoot" },
  "planner.drafts": { pattern: "/developer/homework-plans", placement: "tabSegment", root: "/developer/lessons" },
  "planner.schedule": { pattern: "/developer/schedule", placement: "tabRoot" },
  "developer.panel": { pattern: "/developer/panel", placement: "tabRoot" },
  // Statistics and the journal live inside the developer panel (owner's decision): segments 2 and 3.
  "developer.journal": { pattern: "/developer/panel/journal", placement: "tabSegment", root: "/developer/panel" },
  "stats.main": { pattern: "/developer/panel/statistics", placement: "tabSegment", root: "/developer/panel" },
  "stats.students": {
    pattern: "/developer/panel/statistics/students",
    placement: "tabDetail",
    root: "/developer/panel",
    segment: "/developer/panel/statistics",
  },
  "planner.lessonNew": { pattern: "/developer/lessons/new", placement: "stack" },
  "planner.lessonBoard": { pattern: "/developer/lessons/[lessonId]", placement: "stack" },
  "planner.draftNew": { pattern: "/developer/homework-plans/new", placement: "stack" },
  "planner.draftBoard": { pattern: "/developer/homework-plans/[planId]", placement: "stack" },
  // Opened from the topic and from a content-gap row of the statistics: one screen above the tabs.
  "content.topicEdit": { pattern: "/developer/topics/[topicId]/edit", placement: "stack" },
  "content.number": { pattern: "/developer/topics/[topicId]/numbers/[number]", placement: "stack" },
  // The student card of the teachers, opened from «аккаунты» (owner 09.12.2026, 94 R4): the same screens.
  "teacher.consents": { pattern: "/developer/students/consents", placement: "stack" },
  "teacher.student.about": { pattern: "/developer/students/[studentId]", placement: "stack" },
  "teacher.student.review": { pattern: "/developer/students/[studentId]/review", placement: "stack" },
  "teacher.student.assign": { pattern: "/developer/students/[studentId]/assign", placement: "stack" },
  "teacher.student.lessons": { pattern: "/developer/students/[studentId]/lessons", placement: "stack" },
};

const SHARED_ROUTES: Partial<Record<ScreenId, RouteDefinition>> = {
  "auth.launch": { pattern: "/", placement: "auth" },
  "auth.login": { pattern: "/login", placement: "auth" },
  "auth.terms": { pattern: "/consent", placement: "auth" },
  "legal.index": { pattern: "/legal", placement: "overlay" },
  "legal.document": { pattern: "/legal/[slug]", placement: "overlay" },
  "shell.settings": { pattern: "/settings", placement: "overlay" },
  "shell.notifications": { pattern: "/notifications", placement: "overlay" },
  "shell.numberSearch": { pattern: "/number-search", placement: "overlay" },
  "shared.fileViewer": { pattern: "/file-viewer", placement: "overlay" },
  // Full screen above everything, no dock (93-sync-whiteboard §3.8.1).
  "board.main": { pattern: "/board/[lessonId]", placement: "overlay" },
  "board.pdf": { pattern: "/board/[lessonId]/pdf", placement: "overlay" },
  // The page of the call; its picture is drawn by `CallHost` in the root layout (96 R1).
  "lessonCall.main": { pattern: "/call/[lessonId]", placement: "overlay" },
};

const ROLE_ROUTES: Record<UserRole, Partial<Record<ScreenId, RouteDefinition>>> = {
  STUDENT: STUDENT_ROUTES,
  TEACHER: TEACHER_ROUTES,
  DEVELOPER: DEVELOPER_ROUTES,
};

/** Routes that are not registered screens: the mock-only "Demo data". */
export const EXTRA_ROUTES = {
  demoData: "/demo",
} as const;

/** Folder name of the tab navigator inside every role tree (a segment of `useSegments()`). */
export const TABS_SEGMENT = "(tabs)";

/** First path segment of the routes that sit in the root stack above a role's tree. */
export const OVERLAY_SEGMENTS: readonly string[] = ["settings", "notifications", "number-search", "file-viewer", "board", "call", "legal", "demo"];

/**
 * The overlays presented as a `transparentModal`. A card pushed over one of them lands under it on iOS, and «back» ends
 * on an empty sheet: such a route is closed before anything else is opened (96 R28).
 */
export const SHEET_SEGMENTS: readonly string[] = ["notifications", "number-search"];

/** Mounted for everybody: signed out, and before the rules of the platform are accepted (100 §8.2). */
const OPEN_SCREENS: readonly ScreenId[] = ["legal.index", "legal.document"];

/**
 * The route of a screen for `role`; null when the screen is not mounted in that role's navigator. `role: null` — no role tree is mounted: only the
 * legal documents are there.
 */
export function routeFor(screen: ScreenId, role: UserRole | null): RouteDefinition | null {
  const shared = SHARED_ROUTES[screen];
  if (role === null) return OPEN_SCREENS.includes(screen) ? (shared ?? null) : null;
  if (shared) return shared;
  if (!isScreenRegisteredFor(screen, role)) return null;
  return ROLE_ROUTES[role][screen] ?? null;
}

/** Every `[pattern, placement]` of the table, for the route-file completeness test. */
export function allRoutePatterns(): string[] {
  const patterns = new Set<string>(Object.values(EXTRA_ROUTES));
  for (const table of [SHARED_ROUTES, STUDENT_ROUTES, TEACHER_ROUTES, DEVELOPER_ROUTES]) {
    for (const route of Object.values(table)) if (route) patterns.add(route.pattern);
  }
  return [...patterns].sort();
}

// ───────────────────────────── link → href ─────────────────────────────

function paramsOf(link: AppLink): Record<string, string> {
  const params: Record<string, string> = {};
  switch (link.screen) {
    case "shared.fileViewer":
      // References only: a `localUri` in a URL would let any deep link choose what the viewer shows.
      params.files = JSON.stringify(link.files.map(({ localUri: _handedOverInMemory, ...reference }) => reference));
      if (link.initialIndex !== undefined && link.initialIndex > 0) params.index = String(Math.floor(link.initialIndex));
      // `title` is not a URL param either (it would be shown in the app's own chrome): `viewer-handoff.ts`.
      break;
    case "legal.document":
      params.slug = link.slug;
      break;
    case "shell.settings":
      if (link.passwordWeak) params.passwordWeak = "1";
      break;
    case "board.main":
    case "board.pdf":
    case "lessonCall.main":
      params.lessonId = link.lessonId;
      break;
    case "student.lesson":
      if (link.number) params.number = link.number;
      if (link.lesson) params.lesson = link.lesson;
      break;
    case "student.homeworks":
      if (link.gone) params.gone = "1";
      break;
    case "student.theory":
      if (link.topicId) params.topic = link.topicId;
      break;
    case "student.info":
      if (link.exam) params.exam = link.exam;
      break;
    case "student.homework":
      params.assignmentId = link.assignmentId;
      if (link.checked) params.checked = "1";
      if (link.number) params.number = link.number;
      break;
    case "student.deadlines": {
      const day = dayParam(link.day);
      if (day) params.day = day;
      if (link.lesson) params.lesson = link.lesson;
      if (link.signUp) params.signUp = "1";
      if (link.top) params.top = "1";
      break;
    }
    case "planner.schedule": {
      // A link comes from the data of a screen or from outside: what is no day is no param.
      const day = dayParam(link.day);
      if (day) params.day = day;
      break;
    }
    case "student.number":
      params.number = link.number;
      break;
    case "teacher.student.review":
      params.studentId = link.studentId;
      if (link.assignmentId) params.assignmentId = link.assignmentId;
      break;
    case "teacher.student.about":
    case "teacher.student.assign":
    case "teacher.student.lessons":
      params.studentId = link.studentId;
      break;
    case "content.topic":
    case "content.topicEdit":
      params.topicId = link.topicId;
      break;
    case "content.number":
      params.topicId = link.topicId;
      params.number = link.number;
      break;
    case "planner.lessonNew": {
      // SPEC-GAP: an open lesson has no student, and the site's kind switch drops `studentId` (93-sync-lessons §2.5.1). Here it is carried
      // along, ignored by the open form: a look at «Открытое» and back asked the teacher again whom the lesson is for (round 10).
      if (link.kind === "open") params.kind = "open";
      if (link.studentId) params.studentId = link.studentId;
      const day = dayParam(link.day);
      if (day) params.day = day;
      break;
    }
    case "planner.lessonBoard":
      params.lessonId = link.lessonId;
      if (link.studentId) {
        params.studentId = link.studentId;
        if (link.homeworkNumberId) params.homeworkNumberId = link.homeworkNumberId;
      }
      break;
    case "planner.draftNew":
      if (link.lessonId) params.lessonId = link.lessonId;
      if (link.studentId) params.studentId = link.studentId;
      break;
    case "planner.draftBoard":
      params.planId = link.planId;
      break;
    case "calls.list":
      // A student's row already opens the list on «Все ученики»: `scope` adds nothing to it (96 §4.5).
      if (link.studentId) params.studentId = link.studentId;
      else if (link.scope === "all") params.scope = link.scope;
      break;
    case "developer.panel":
      // "status" is the default tab: no query, like the site's bare `/developer/panel`.
      if (link.tab && link.tab !== "status") params.tab = link.tab;
      break;
    case "developer.accounts":
      if (link.activity === "inactive") params.activity = link.activity;
      break;
    case "stats.main":
      // The defaults have no query, like the site's `statsSelectionQuery`; dates belong to «Свои даты» alone.
      if (link.period) params.period = link.period;
      if (link.period === "custom" && link.from) params.from = link.from;
      if (link.period === "custom" && link.to) params.to = link.to;
      if (link.sort) params.sort = link.sort;
      break;
    case "stats.students":
      if (link.topic) params.topic = link.topic;
      if (link.q) params.q = link.q;
      break;
    case "developer.journal":
      if (link.outcome) params.outcome = link.outcome;
      if (link.days !== undefined) params.days = String(link.days);
      if (link.section) params.section = link.section;
      if (link.actor) params.actor = link.actor;
      break;
    default:
      break;
  }
  return params;
}

/** The href of a link for `role`; null when the role cannot open it. */
export function hrefFor(link: AppLink, role: UserRole | null): AppHref | null {
  const route = routeFor(link.screen, role);
  if (!route) return null;
  const params = paramsOf(link);
  return Object.keys(params).length > 0 ? { pathname: route.pattern, params } : { pathname: route.pattern };
}

/** Whether `role` can open `link` — render it as plain text otherwise. */
export function canOpen(link: AppLink | null | undefined, role: UserRole | null): link is AppLink {
  return link != null && routeFor(link.screen, role) !== null && routeFor(link.screen, role)?.placement !== "auth";
}

/** Where the role lands after sign-in and where "home" buttons lead. */
export function homeHref(role: UserRole): AppHref {
  const route = routeFor(HOME[role], role);
  // HOME is registered for its role by construction; the fallback only satisfies the type.
  return { pathname: route?.pattern ?? "/" };
}

/**
 * Where «back» of a lesson's full-screen route leads when a link opened it by itself (96 §4.2): the screen the role
 * finds the lesson on. The PDF of a past lesson is in the student's schedule, its call on the running lesson — that very one of two (102 · 4.14).
 */
export function lessonParentLink(screen: "board.pdf" | "lessonCall.main", role: UserRole, lessonId: string): AppLink {
  if (role !== "STUDENT") return { screen: "planner.lessonBoard", lessonId };
  return screen === "board.pdf" ? { screen: "student.deadlines" } : { screen: "student.lesson", lesson: lessonId };
}

export type NavigationPlan =
  /**
   * A screen inside a tab: go to the tab's `root`; then `replaceRoot` swaps it for a sibling root (a
   * segment), or `detail` is pushed over it together with its anchor lists. Both: the detail lies over that sibling.
   */
  | { kind: "tab"; root: AppHref; replaceRoot?: AppHref; detail?: AppHref }
  /** Push in the role's stack above the tabs (closing an open sheet / modal first). */
  | { kind: "stack"; href: AppHref }
  /** Push in the root stack. */
  | { kind: "overlay"; href: AppHref };

/** How to open `link` as `role`; null = not offered to this role (or an auth screen). */
export function planNavigation(link: AppLink, role: UserRole | null): NavigationPlan | null {
  const route = routeFor(link.screen, role);
  const href = hrefFor(link, role);
  if (!route || !href) return null;
  switch (route.placement) {
    case "auth":
      return null;
    case "stack":
    case "overlay":
      return { kind: route.placement, href };
    case "tabRoot":
      return { kind: "tab", root: href };
    case "tabSegment":
      return route.root ? { kind: "tab", root: { pathname: route.root }, replaceRoot: href } : null;
    case "tabDetail":
      if (!route.root) return null;
      return {
        kind: "tab",
        root: { pathname: route.root },
        ...(route.segment ? { replaceRoot: { pathname: route.segment } } : {}),
        detail: href,
      };
  }
}

/**
 * Tabs whose stack has several possible roots (`tabSegment`, 92 §4): the tab root pattern → every segment
 * that can be the bottom of its stack, with its route name in the tab's stack. A segment switch REPLACES the
 * root, so the stack may start with any of them; a link into the tab must land on the root that is there.
 * A detail of a tab without an anchor list is one of them too: opened by a link it is alone in the stack.
 */
const TAB_SEGMENTS: Readonly<Record<string, readonly { pattern: string; routeName: string }[]>> = {
  "/teacher/lessons": [
    { pattern: "/teacher/lessons", routeName: "lessons" },
    { pattern: "/teacher/homework-plans", routeName: "homework-plans" },
  ],
  "/teacher/students": [
    { pattern: "/teacher/students", routeName: "students" },
    { pattern: "/teacher/calls", routeName: "calls" },
  ],
  "/developer/lessons": [
    { pattern: "/developer/lessons", routeName: "lessons" },
    { pattern: "/developer/homework-plans", routeName: "homework-plans" },
  ],
  "/developer/accounts": [
    { pattern: "/developer/accounts", routeName: "accounts" },
    { pattern: "/developer/calls", routeName: "calls" },
  ],
  "/developer/panel": [
    { pattern: "/developer/panel", routeName: "index" },
    { pattern: "/developer/panel/journal", routeName: "journal" },
    { pattern: "/developer/panel/statistics", routeName: "statistics" },
    { pattern: "/developer/panel/statistics/students", routeName: "statistics/students" },
  ],
};

/** The segment patterns of a tab root (the root alone when the tab has no segments). */
export function tabSegmentPatterns(tabRoot: string): readonly string[] {
  return TAB_SEGMENTS[tabRoot]?.map((segment) => segment.pattern) ?? [tabRoot];
}

/**
 * The href that selects the tab of `tabRoot` without pushing inside its stack: the segment that is the
 * stack's first route now (`firstRouteName` = the route name in the tab's stack), else the tab root itself
 * (a tab without segments, or a stack that has not been created yet).
 */
export function tabLandingHref(tabRoot: AppHref, firstRouteName: string | null | undefined): AppHref {
  const segments = TAB_SEGMENTS[tabRoot.pathname];
  if (!segments || !firstRouteName) return tabRoot;
  const current = segments.find((segment) => segment.routeName === firstRouteName);
  return current ? { pathname: current.pattern } : tabRoot;
}

/**
 * The page a tab's stack begins with: `routeName` of its first route → the screen («calls» of «(students)» is «Звонки»). null
 * for a tab without such pages, and for a detail a link has left alone in the stack: that one is no root.
 */
export function tabSegmentScreen(tabRoot: string, routeName: string, role: UserRole): ScreenId | null {
  const segment = TAB_SEGMENTS[tabRoot]?.find((candidate) => candidate.routeName === routeName);
  if (!segment) return null;
  for (const [screen, route] of Object.entries(ROLE_ROUTES[role])) {
    if (route?.pattern === segment.pattern) return route.placement === "tabDetail" ? null : (screen as ScreenId);
  }
  return null;
}

/**
 * Where the user is, from `useSegments()`: inside a tab ("tabs") or on a screen that sits above the tabs
 * ("above": a role-stack screen, settings, a sheet or a modal). Getting to a tab differs between the two.
 */
export function positionOf(segments: readonly string[]): "tabs" | "above" {
  return segments.includes(TABS_SEGMENT) && !OVERLAY_SEGMENTS.includes(segments[0] ?? "") ? "tabs" : "above";
}

/** Fills the `[param]` segments and appends the rest as a query — the concrete URL (tests, logs, web links). */
export function hrefToPath(href: AppHref): string {
  const rest = { ...(href.params ?? {}) };
  const path = href.pathname.replace(/\[([^\]]+)\]/g, (_match, name: string) => {
    const value = rest[name] ?? "";
    delete rest[name];
    return encodeURIComponent(value);
  });
  const query = Object.entries(rest)
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join("&");
  return query ? `${path}?${query}` : path;
}

// ───────────────────────────── params → props (route files) ─────────────────────────────

type RawParam = string | string[] | undefined;

/** A single string out of an expo-router param (arrays come from repeated query keys). */
export function stringParam(value: RawParam): string | undefined {
  const single = Array.isArray(value) ? value[0] : value;
  return typeof single === "string" && single.length > 0 ? single : undefined;
}

/** Like `stringParam`, but "" when missing — for required path params (the screen then shows "not found"). */
export function requiredParam(value: RawParam): string {
  return stringParam(value) ?? "";
}

export function panelTabParam(value: RawParam): DeveloperPanelTab {
  const raw = stringParam(value);
  return (DEVELOPER_PANEL_TABS as readonly string[]).includes(raw ?? "") ? (raw as DeveloperPanelTab) : "status";
}

/** A calendar day «2026-12-01» out of a param; anything that is not a day → undefined. */
export function dayParam(value: RawParam): string | undefined {
  const day = stringParam(value)?.trim();
  return day && parseDayKey(day) ? day : undefined;
}

/**
 * `day` of «Новое занятие» (102 · 4.3): a day a lesson can still be given on. One that is over — an old link, a tab of the browser left open since
 * yesterday — is dropped: the form is then the plain one. `today` — the day of the device (`zonedDayKey`), the clock the day was picked on.
 */
export function composeDayParam(value: RawParam, today: string): string | undefined {
  const day = dayParam(value);
  return day !== undefined && day >= today ? day : undefined;
}

/**
 * `period`, `from`, `to` of the statistics page: a known preset but the default, and the dates only with "custom" and
 * only as valid days. Anything else — the old `30d` included — gives no params, i.e. this month (96 §4.3). The dates are
 * put in order and clamped by the page's `parseStatsSelection`, not here.
 */
export function statsPeriodParams(raw: { period?: RawParam; from?: RawParam; to?: RawParam }): StatsPeriodParams {
  const preset = STATS_PRESETS.find((candidate) => candidate === stringParam(raw.period));
  if (!preset || preset === "month") return {};
  if (preset !== "custom") return { period: preset };
  const from = dayParam(raw.from);
  const to = dayParam(raw.to);
  return { period: preset, ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

/**
 * `sort` of the teachers' work, like the site's `parseTeacherSort`: a known column is kept; anything else — the old
 * `lessons` and "homework", the default — is undefined.
 */
export function teacherSortParam(value: RawParam): TeacherSortParam | undefined {
  const raw = stringParam(value);
  const sort = TEACHER_SORTS.find((candidate) => candidate === raw);
  return sort === "homework" ? undefined : sort;
}

/** `q` of the students' progress, trimmed like the site's; blank → undefined (no search). */
export function statsSearchParam(value: RawParam): string | undefined {
  return stringParam(value)?.trim() || undefined;
}

/** `scope` of «Звонки»: only "all" is kept; the favourites are the default (96 R34). */
export function callsScopeParam(value: RawParam): "all" | undefined {
  return stringParam(value) === "all" ? "all" : undefined;
}

/** `exam` of «ЕГЭ · ОГЭ» (`parseExamKind`): only "oge" is kept, ЕГЭ is the default and has no param (98 §5.1). */
export function examParam(value: RawParam): "oge" | undefined {
  return parseExamKind(stringParam(value)) === "oge" ? "oge" : undefined;
}

/** `passwordWeak` of the settings: only "1" is true. */
export function passwordWeakParam(value: RawParam): true | undefined {
  return stringParam(value) === "1" ? true : undefined;
}

/** The document an address names: a slug, or an old address of the site («parent-consent» is «consent» now); null — there is no such document. */
export function legalSlugParam(value: RawParam): LegalDocumentSlug | null {
  const slug = stringParam(value) ?? "";
  return isLegalSlug(slug) ? slug : movedLegalSlug(slug);
}

/**
 * `section` of the journal (`?section=a,b`): through `parseJournalSections` (unknown and repeated sections
 * dropped, in the site's order), joined back with «,»; nothing left → undefined (all sections).
 */
export function journalSectionParam(value: RawParam): string | undefined {
  const sections = parseJournalSections(stringParam(value));
  return sections.length > 0 ? sections.join(",") : undefined;
}

/** `actor` of the journal: a user id, trimmed like the site (`params.actor?.trim() || null`); blank → undefined. */
export function journalActorParam(value: RawParam): string | undefined {
  const actor = stringParam(value)?.trim();
  return actor ? actor : undefined;
}

/** `kind` of «Новое занятие»: "open" or nothing (any other value is the individual lesson). */
export function lessonKindParam(value: RawParam): "open" | undefined {
  return stringParam(value) === "open" ? "open" : undefined;
}

/** `gone` of the homework list: only "1" (the site's `?gone=1`) is true. */
export function goneParam(value: RawParam): true | undefined {
  return stringParam(value) === "1" ? true : undefined;
}

/** `signUp` of the student's schedule: only "1" is true. */
export function signUpParam(value: RawParam): true | undefined {
  return stringParam(value) === "1" ? true : undefined;
}

/** `top` of the student's schedule: only "1" is true. */
export function topParam(value: RawParam): true | undefined {
  return stringParam(value) === "1" ? true : undefined;
}

/** `checked` of a homework: only "1" is true. */
export function checkedParam(value: RawParam): true | undefined {
  return stringParam(value) === "1" ? true : undefined;
}

/** `activity` of the accounts list: only "inactive" is kept (the statistics' «gone» link). */
export function accountsActivityParam(value: RawParam): "inactive" | undefined {
  return stringParam(value) === "inactive" ? "inactive" : undefined;
}

/** `outcome` is honoured only when it equals "failed" or "broken" (A2 B.6 rule 2, 99 R17). */
export function journalOutcomeParam(value: RawParam): JournalOutcome | undefined {
  const outcome = stringParam(value);
  return outcome === "failed" || outcome === "broken" ? outcome : undefined;
}

/** A finite number in 0..365 (floored); anything else → undefined (the screen applies its default of 7). */
export function journalDaysParam(value: RawParam): number | undefined {
  const raw = stringParam(value);
  if (raw === undefined) return undefined;
  const days = Number(raw);
  return Number.isFinite(days) && days >= 0 && days <= 365 ? Math.floor(days) : undefined;
}

/**
 * Parses the `files` param of the viewer route; anything malformed yields an empty list. A `localUri` in
 * the param is ignored on purpose (the param is untrusted input, see `viewer-handoff.ts`).
 */
export function fileViewerFilesParam(value: RawParam): FileViewerFile[] {
  const raw = stringParam(value);
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const files: FileViewerFile[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const { id, originalName, mimeType, size } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof originalName !== "string" || typeof mimeType !== "string") continue;
    // The site's `/files/[fileId]` check: no control characters, a sane length (the API would 404 anyway).
    if (!isPlausibleFileId(id)) continue;
    const file: FileViewerFile = { id, originalName, mimeType };
    if (typeof size === "number" && Number.isFinite(size)) file.size = size;
    files.push(file);
  }
  return files;
}

export function indexParam(value: RawParam): number {
  const index = Number(stringParam(value));
  return Number.isInteger(index) && index > 0 ? index : 0;
}

// ───────────────────────────── untrusted link → AppLink ─────────────────────────────

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Validates a link that crossed a boundary as plain data (the payload of a tapped local reminder).
 * Unknown screens and missing required params yield null.
 */
export function parseAppLink(raw: unknown): AppLink | null {
  if (typeof raw !== "object" || raw === null) return null;
  const data = raw as Record<string, unknown>;
  switch (data.screen) {
    case "student.home":
    case "teacher.home":
    case "teacher.students":
    case "content.topics":
    case "planner.lessons":
    case "planner.drafts":
    case "shell.settings":
    case "shell.notifications":
      return { screen: data.screen };
    case "student.lesson": {
      const lesson = text(data.lesson);
      return lesson ? { screen: "student.lesson", lesson } : { screen: "student.lesson" };
    }
    case "student.homeworks":
      return data.gone === true ? { screen: "student.homeworks", gone: true } : { screen: "student.homeworks" };
    case "student.info":
      return data.exam === "oge" ? { screen: "student.info", exam: "oge" } : { screen: "student.info" };
    case "student.theory": {
      const topicId = text(data.topicId);
      return topicId ? { screen: "student.theory", topicId } : { screen: "student.theory" };
    }
    case "developer.accounts":
      return data.activity === "inactive" ? { screen: "developer.accounts", activity: "inactive" } : { screen: "developer.accounts" };
    case "student.homework": {
      const assignmentId = text(data.assignmentId);
      if (!assignmentId) return null;
      return data.checked === true ? { screen: "student.homework", assignmentId, checked: true } : { screen: "student.homework", assignmentId };
    }
    case "student.deadlines": {
      const day = dayParam(text(data.day));
      const lesson = text(data.lesson);
      return { screen: "student.deadlines", ...(day ? { day } : {}), ...(lesson ? { lesson } : {}), ...(data.signUp === true ? { signUp: true } : {}) };
    }
    case "planner.schedule": {
      const day = dayParam(text(data.day));
      return day ? { screen: "planner.schedule", day } : { screen: "planner.schedule" };
    }
    case "student.number": {
      const number = text(data.number);
      return number ? { screen: "student.number", number } : null;
    }
    case "content.number": {
      const topicId = text(data.topicId);
      const number = text(data.number);
      return topicId && number ? { screen: "content.number", topicId, number } : null;
    }
    case "calls.list": {
      const studentId = text(data.studentId);
      if (studentId) return { screen: "calls.list", studentId };
      return data.scope === "all" ? { screen: "calls.list", scope: "all" } : { screen: "calls.list" };
    }
    case "board.pdf":
    case "lessonCall.main": {
      const lessonId = text(data.lessonId);
      return lessonId ? { screen: data.screen, lessonId } : null;
    }
    case "planner.lessonBoard": {
      const lessonId = text(data.lessonId);
      const studentId = text(data.studentId);
      const homeworkNumberId = studentId ? text(data.homeworkNumberId) : undefined;
      return lessonId
        ? { screen: "planner.lessonBoard", lessonId, ...(studentId ? { studentId } : {}), ...(homeworkNumberId ? { homeworkNumberId } : {}) }
        : null;
    }
    case "teacher.student.about": {
      const studentId = text(data.studentId);
      return studentId ? { screen: "teacher.student.about", studentId } : null;
    }
    case "teacher.student.review": {
      const studentId = text(data.studentId);
      if (!studentId) return null;
      const assignmentId = text(data.assignmentId);
      return assignmentId ? { screen: "teacher.student.review", studentId, assignmentId } : { screen: "teacher.student.review", studentId };
    }
    case "stats.main": {
      const sort = teacherSortParam(text(data.sort));
      return {
        screen: "stats.main",
        ...statsPeriodParams({ period: text(data.period), from: text(data.from), to: text(data.to) }),
        ...(sort ? { sort } : {}),
      };
    }
    case "stats.students": {
      const topic = text(data.topic);
      const q = statsSearchParam(text(data.q));
      return { screen: "stats.students", ...(topic ? { topic } : {}), ...(q ? { q } : {}) };
    }
    case "developer.panel":
      return { screen: "developer.panel", tab: panelTabParam(text(data.tab)) };
    case "developer.journal": {
      const link: AppLink = { screen: "developer.journal" };
      const outcome = journalOutcomeParam(text(data.outcome));
      if (outcome) link.outcome = outcome;
      if (typeof data.days === "number" && Number.isFinite(data.days)) link.days = Math.floor(data.days);
      const section = journalSectionParam(text(data.section));
      if (section) link.section = section;
      const actor = journalActorParam(text(data.actor));
      if (actor) link.actor = actor;
      return link;
    }
    default:
      return null;
  }
}
