// Pure rules of the shell services: the API guard (sessionExpired / role refusal), realtime → query
// invalidation, what the query cache may persist, local reminders, the biometric lock and the cached user.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";

import { API_MEMBERS, type ApiClient } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { GetLessonResponse, HomeworkDeadlinesResponse, ParentCallsOverviewResponse, RealtimeEvent } from "@/api/types";
import { createTestMock } from "@/mock/testing";
import { BIOMETRIC_GRACE_MS, isLockActive, shouldLockOnLaunch, shouldLockOnResume } from "@/services/biometrics/lock-policy";
import {
  MAX_SCHEDULED_REMINDERS,
  REMINDER_ID_PREFIX,
  diffReminders,
  moscowHourAhead,
  planHomeworkReminders,
  planLessonReminders,
  planParentCallReminders,
  reminderIdentifier,
  selectReminders,
  type LocalReminder,
  type ReminderTexts,
} from "@/services/notifications/reminders";
import { isPersistableQueryKey } from "@/services/query/persist-policy";
import { BELL_PREFIX, dedupePrefixes, invalidationPrefixesAfterGap, invalidationPrefixesFor, prefixId } from "@/services/realtime/invalidation";
import { createRefreshScheduler, pageAfterNavigation } from "@/services/realtime/refresh-scheduler";
import { createMemoryStorage } from "@/mock/store/persistence";
import { guardApiClient } from "@/services/session/guard-api-client";
import { createSessionCache, parseCachedLegal, parseCachedUser } from "@/services/session/session-cache";

// ───────────────────────────── API guard ─────────────────────────────

describe("guardApiClient (90-addendum-1 A.3 rules 1 – 2)", () => {
  const expired = () => new ApiError({ code: "sessionExpired", status: 401, message: "Сессия истекла. Войдите заново." });

  it("reports sessionExpired once per failed call and still rejects the caller", async () => {
    const mock = createTestMock();
    const seen: string[] = [];
    const api = guardApiClient(mock.api, { onSessionExpired: (error) => seen.push(error.code) });
    // No token installed: every authenticated call is a 401 sessionExpired.
    await assert.rejects(api.shell.getMe(), (error: unknown) => error instanceof ApiError && error.code === "sessionExpired");
    assert.deepEqual(seen, ["sessionExpired"]);
  });

  it("does not treat a wrong password as a lost session", async () => {
    const mock = createTestMock();
    const seen: string[] = [];
    const api = guardApiClient(mock.api, { onSessionExpired: (error) => seen.push(error.code) });
    await assert.rejects(api.shell.login({ login: "ilya@example.com", password: "wrong" }), (error: unknown) => {
      return error instanceof ApiError && error.code === "invalidCredentials" && error.status === 401;
    });
    assert.deepEqual(seen, []);
  });

  it("reports a role refusal separately and passes successes through", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    const expiredSeen: string[] = [];
    const roleSeen: string[] = [];
    const api = guardApiClient(mock.api, {
      onSessionExpired: (error) => expiredSeen.push(error.code),
      onRoleRefused: (error) => roleSeen.push(error.code),
    });
    const me = await api.shell.getMe();
    assert.equal(me.user.email, "teacher@example.com");
    // A teacher asks for the student-only streak: 403, the session stays.
    await assert.rejects(api.shell.getStreak(), (error: unknown) => error instanceof ApiError && error.status === 403);
    assert.deepEqual(expiredSeen, []);
    assert.equal(roleSeen.length, 1);
  });

  it("wraps every member, keeps synchronous methods synchronous and the client's own extras", () => {
    const calls: string[] = [];
    const member = (name: string) => ({
      ping: async () => {
        calls.push(name);
        return name;
      },
    });
    const fake = Object.fromEntries(API_MEMBERS.map((name) => [name, member(name)])) as unknown as ApiClient;
    (fake.shell as unknown as { subscribeRealtime: () => () => void }).subscribeRealtime = () => () => undefined;
    const extended = Object.assign(fake, { extra: 42 });
    const guarded = guardApiClient(extended, { onSessionExpired: () => undefined });
    assert.equal(guarded.extra, 42);
    for (const name of API_MEMBERS) assert.notEqual(guarded[name], fake[name]);
    const unsubscribe = guarded.shell.subscribeRealtime(() => undefined);
    assert.equal(typeof unsubscribe, "function");
  });

  it("ignores failures that are not API errors", async () => {
    const seen: unknown[] = [];
    const fake = Object.fromEntries(
      API_MEMBERS.map((name) => [
        name,
        {
          boom: async () => {
            throw new TypeError("bug");
          },
          gone: async () => {
            throw expired();
          },
        },
      ]),
    ) as unknown as ApiClient;
    const guarded = guardApiClient(fake, { onSessionExpired: (error) => seen.push(error) }) as unknown as Record<
      string,
      { boom: () => Promise<void>; gone: () => Promise<void> }
    >;
    await assert.rejects(guarded.shell!.boom(), TypeError);
    assert.equal(seen.length, 0);
    await assert.rejects(guarded.planner!.gone());
    assert.equal(seen.length, 1);
  });
});

// ───────────────────────────── realtime → invalidation ─────────────────────────────

describe("realtime invalidation (01 §5.7, 00 §2.3)", () => {
  const at = "2026-11-16T10:00:00.000Z";
  const ids = (event: RealtimeEvent, role: "STUDENT" | "TEACHER" | "DEVELOPER") => invalidationPrefixesFor(event, role).map(prefixId);

  it("the bell is not in the table: its own rule reads it", () => {
    const event: RealtimeEvent = { kind: "topic-content-changed", occurredAt: at };
    for (const role of ["STUDENT", "TEACHER", "DEVELOPER"] as const) assert.ok(!ids(event, role).includes(prefixId(BELL_PREFIX)));
  });

  it("maps a student's events to the queries the site would re-render", () => {
    assert.deepEqual(ids({ kind: "student-progress-changed", occurredAt: at, studentId: "s" }, "STUDENT"), [
      "shell/getStreak",
      "studentStudy/getNumberDetail",
      "studentWork/listHomeworks",
      "studentWork/getHomework",
      "studentStudy/getHomeworkDeadlines",
      // The home's progress card (93-sync-student R-RT3).
      "studentStudy/getProgressTopics",
    ]);
    assert.deepEqual(ids({ kind: "student-deadlines-changed", occurredAt: at, studentId: "s" }, "STUDENT"), [
      "studentWork/listHomeworks",
      "studentWork/getHomework",
      "studentStudy/getHomeworkDeadlines",
      // The number card shows the deadline that issuing / cancelling mirrors onto the number row.
      "studentStudy/getNumberDetail",
      // It is also the event of a changed answer about the AI (100 R31). The whiteboard is not read again under a drawing hand.
      "consent",
      "studentWork/getLiveLesson",
    ]);
    assert.deepEqual(ids({ kind: "lesson-activity", occurredAt: at, lessonId: "l", teacherId: "t", studentId: "s" }, "STUDENT"), [
      "studentWork/getLiveLesson",
      "studentWork/getLiveLessonState",
      // The home's next-up card (93-sync-student R-RT3).
      "studentStudy/getSchedule",
    ]);
    const content = ids({ kind: "topic-content-changed", occurredAt: at }, "STUDENT");
    // A content change reaches every student response — the open homework list too (topic titles, number
    // counts, assignments of a deleted topic), as the site re-renders whichever page is open.
    assert.deepEqual(content, ["studentStudy", "studentWork"]);
    // The streak is refreshed only by the student's own progress.
    assert.ok(!content.includes("shell/getStreak"));
  });

  it("marks every staff member stale on any event, and never the student members", () => {
    const staff = ids({ kind: "students-changed", occurredAt: at }, "TEACHER");
    assert.deepEqual(staff, ["teacherStudents", "accounts", "planner", "calls", "stats", "content", "developer", "consent"]);
    assert.ok(!staff.some((id) => id.startsWith("studentWork") || id.startsWith("studentStudy")));
  });

  it("refreshes only the schedule-bearing screens on schedule-changed (the site's SCHEDULE_PATHS)", () => {
    const event = { kind: "schedule-changed", occurredAt: at, lessonId: "l" } as const;
    assert.deepEqual(ids(event, "STUDENT"), ["studentStudy/getSchedule", "studentStudy/getHomeworkDeadlines"]);
    for (const role of ["TEACHER", "DEVELOPER"] as const) {
      assert.deepEqual(ids(event, role), ["planner/getSchedule", "planner/getPlatformSchedule", "planner/listLessons", "planner/listHomeworkPlans"]);
    }
  });

  it("invalidates everything a role shows after a gap", () => {
    assert.deepEqual(invalidationPrefixesAfterGap("STUDENT").map(prefixId), ["shell/listNotifications", "studentStudy", "studentWork", "consent", "shell/getStreak"]);
    assert.ok(invalidationPrefixesAfterGap("DEVELOPER").map(prefixId).includes("developer"));
  });

  it("drops repeats and method prefixes covered by their member", () => {
    assert.deepEqual(
      dedupePrefixes([["shell", "getStreak"], ["studentWork"], ["studentWork", "getHomework"], ["shell", "getStreak"]]).map(prefixId),
      ["shell/getStreak", "studentWork"],
    );
  });
});

// ───────────────────────────── realtime → when to read ─────────────────────────────

describe("the refresh scheduler (95-sync-shell §2.8, 96 R35)", () => {
  const at = "2026-12-22T10:00:00.000Z";
  type Role = "STUDENT" | "TEACHER" | "DEVELOPER";

  /** A scheduler on a page, with timers and a clock of the test. `random` 0: the spread adds nothing. */
  function harness(t: TestContext, role: Role, path: string, random = 0) {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let clock = 1_000_000;
    const page = { path };
    const read: string[] = [];
    const stale: string[] = [];
    const scheduler = createRefreshScheduler({
      role,
      userId: "me",
      pathname: () => page.path,
      refresh: (prefix) => read.push(prefixId(prefix)),
      markStale: (prefix) => stale.push(prefixId(prefix)),
      now: () => clock,
      random: () => random,
    });
    const pass = (ms: number) => {
      clock += ms;
      t.mock.timers.tick(ms);
    };
    const take = () => read.splice(0);
    return { scheduler, page, stale, pass, take };
  }

  it("an event the open page does not show is only marked stale, nothing is read", (t) => {
    const { scheduler, stale, pass, take } = harness(t, "DEVELOPER", "/developer/panel/statistics");
    scheduler.event({ kind: "student-progress-changed", occurredAt: at, studentId: "s" });
    assert.ok(stale.includes("stats") && stale.includes("teacherStudents"));
    pass(60_000);
    assert.deepEqual(take(), []);
  });

  it("the board of a lesson follows its own lesson, not another one", (t) => {
    const { scheduler, pass, take } = harness(t, "TEACHER", "/teacher/lessons/les_1");
    scheduler.event({ kind: "lesson-activity", occurredAt: at, lessonId: "les_2", teacherId: "me" });
    pass(5_000);
    assert.deepEqual(take(), []);
    scheduler.event({ kind: "lesson-activity", occurredAt: at, lessonId: "les_1", teacherId: "me" });
    pass(1_499);
    assert.deepEqual(take(), []);
    pass(1);
    assert.ok(take().includes("planner"));
  });

  it("an overview page is read at most once in ten seconds", (t) => {
    const { scheduler, pass, take } = harness(t, "TEACHER", "/teacher/students");
    const event = { kind: "students-changed", occurredAt: at } as const;
    scheduler.event(event);
    pass(1_500);
    assert.ok(take().includes("teacherStudents"));
    scheduler.event(event);
    scheduler.event(event);
    pass(9_999);
    assert.deepEqual(take(), []);
    pass(1);
    assert.equal(take().filter((id) => id === "teacherStudents").length, 1);
  });

  it("only an earlier moment moves the refresh that waits, and it takes everything along", (t) => {
    // The bank edit is spread over up to 30 s; the student's own homework comes in 1.5 s.
    const { scheduler, pass, take } = harness(t, "STUDENT", "/student/homeworks", 0.5);
    scheduler.event({ kind: "topic-content-changed", occurredAt: at });
    scheduler.event({ kind: "student-deadlines-changed", occurredAt: at, studentId: "me" });
    pass(1_500);
    const now = take();
    assert.ok(now.includes("studentWork") && now.includes("studentStudy"));
    pass(60_000);
    assert.deepEqual(take(), []);
  });

  it("a student's bell is read 1.5 s after every delivered event, once for a burst", (t) => {
    const { scheduler, pass, take } = harness(t, "STUDENT", "/student/info");
    scheduler.event({ kind: "topic-content-changed", occurredAt: at });
    scheduler.event({ kind: "schedule-changed", occurredAt: at });
    pass(1_500);
    assert.deepEqual(take(), ["shell/listNotifications"]);
  });

  it("photos of a homework ring the teacher's bell once for the whole burst, a second after the first (98 R23)", (t) => {
    const { scheduler, stale, pass, take } = harness(t, "TEACHER", "/teacher/students");
    const event = { kind: "notifications-changed", occurredAt: at, userId: "me" } as const;
    scheduler.event(event);
    pass(600);
    scheduler.event(event);
    pass(399);
    assert.deepEqual(take(), []);
    pass(1);
    // The page under the bell is neither read nor marked stale: the event says nothing about it.
    assert.deepEqual(take(), ["shell/listNotifications"]);
    pass(60_000);
    assert.deepEqual([take(), stale], [[], []]);
    scheduler.event(event);
    pass(1_000);
    assert.deepEqual(take(), ["shell/listNotifications"]);
    // A sign-out forgets the bell that waits.
    scheduler.event(event);
    scheduler.cancel();
    pass(60_000);
    assert.deepEqual(take(), []);
  });

  it("the staff bell follows no event of a page: only its own, a gap and the return to the app", (t) => {
    const { scheduler, page, pass, take } = harness(t, "TEACHER", "/teacher");
    scheduler.event({ kind: "lesson-activity", occurredAt: at, lessonId: "l", teacherId: "me" });
    pass(20_000);
    assert.ok(!take().includes("shell/listNotifications"));
    scheduler.gap();
    pass(1_500);
    assert.ok(take().includes("shell/listNotifications"));
    page.path = "/teacher/topics";
    scheduler.returned();
    pass(299);
    assert.deepEqual(take(), []);
    pass(1);
    assert.ok(take().includes("shell/listNotifications"));
  });

  it("after a gap a live lesson waits less than the other pages", (t) => {
    const { scheduler, page, pass, take } = harness(t, "STUDENT", "/student/lesson", 1);
    scheduler.gap();
    pass(3_500);
    assert.ok(take().includes("studentWork"));
    page.path = "/student/theory";
    scheduler.gap();
    pass(3_500);
    assert.deepEqual(take(), []);
    pass(10_000);
    assert.ok(take().includes("studentStudy"));
  });

  it("nothing that waits survives `cancel` (the background, a sign-out)", (t) => {
    const { scheduler, pass, take } = harness(t, "STUDENT", "/student");
    scheduler.event({ kind: "student-deadlines-changed", occurredAt: at, studentId: "me" });
    scheduler.cancel();
    pass(60_000);
    assert.deepEqual(take(), []);
  });

  it("with a call or a board on top the plan is the one of the page below", (t) => {
    let page = pageAfterNavigation(null, "/student/lesson");
    for (const overlay of ["/call/les_live", "/board/les_live", "/board/les_live/pdf", "/settings", "/notifications", "/number-search", "/file-viewer", "/demo"]) {
      page = pageAfterNavigation(page, overlay);
      assert.equal(page, "/student/lesson", overlay);
    }
    const { scheduler, pass, take } = harness(t, "STUDENT", page);
    scheduler.event({ kind: "lesson-activity", occurredAt: at, lessonId: "les_live", teacherId: "t", studentId: "me" });
    pass(1_500);
    assert.ok(take().includes("studentWork/getLiveLesson"));
    assert.equal(pageAfterNavigation(page, "/student/theory"), "/student/theory");
    // Opened by a link to a board: no page is known yet.
    assert.equal(pageAfterNavigation(null, "/board/les_live"), "/");
  });
});

// ───────────────────────────── persisted cache ─────────────────────────────

describe("persisted query cache policy", () => {
  it("keeps what makes the app readable offline", () => {
    assert.equal(isPersistableQueryKey(["studentStudy", "getTheoryLibrary"]), true);
    assert.equal(isPersistableQueryKey(["studentStudy", "getNumberDetail", "010203"]), true);
    assert.equal(isPersistableQueryKey(["studentWork", "listHomeworks"]), true);
    assert.equal(isPersistableQueryKey(["studentWork", "getHomework", "hw_1"]), true);
    assert.equal(isPersistableQueryKey(["content", "getTopic", "t1"]), true);
    // What of a lesson the teacher has looked at: without it a solution handed in again after the app was closed was no new one (Игорь).
    assert.equal(isPersistableQueryKey(["planner", "seenSolutions", "les_1"]), true);
    assert.equal(isPersistableQueryKey(["shell", "listNotifications"]), true);
  });

  it("never writes personal data, developer tooling or polled states to disk", () => {
    assert.equal(isPersistableQueryKey(["calls", "getParentCallsOverview"]), false);
    assert.equal(isPersistableQueryKey(["calls", "getParentCallHistory", "usr_ilya"]), false);
    assert.equal(isPersistableQueryKey(["developer", "getJournal"]), false);
    assert.equal(isPersistableQueryKey(["accounts", "getAccounts"]), false);
    assert.equal(isPersistableQueryKey(["studentWork", "getLatestHomeworkCheck", "hw_1"]), false);
    assert.equal(isPersistableQueryKey(["studentWork", "getLiveLessonState", "l"]), false);
    assert.equal(isPersistableQueryKey(["planner", "getLessonStatus", "l"]), false);
    assert.equal(isPersistableQueryKey(["shell", "getMe"]), false);
  });

  it("the people of a video call and the address of a generated board PDF stay in memory (96 R40)", () => {
    assert.equal(isPersistableQueryKey(["lessonCalls", "getCall", "les_live"]), false);
    assert.equal(isPersistableQueryKey(["board", "downloadPdf", "les_open_past"]), false);
    // The board itself and the calendars are readable offline as before.
    assert.equal(isPersistableQueryKey(["planner", "getPlatformSchedule", {}]), true);
  });

  it("ignores keys that do not come from the API layer", () => {
    assert.equal(isPersistableQueryKey(["something"]), false);
    assert.equal(isPersistableQueryKey([1, 2]), false);
    assert.equal(isPersistableQueryKey([]), false);
  });
});

// ───────────────────────────── local reminders ─────────────────────────────

const TEXTS: ReminderTexts = {
  homeworkTitle: "Скоро срок",
  homeworkBody: "{homework} · {topic} — сдать до {deadline}",
  lessonSoonTitle: "Занятие через 10 минут",
  lessonStartTitle: "Занятие началось",
  lessonSoonBody: "{title}. Вход откроется в {time}",
  lessonBody: "{title}",
  parentCallTitleForms: ["Пора позвонить: {n} ученик", "Пора позвонить: {n} ученика", "Пора позвонить: {n} учеников"],
  parentCallBody: "С их родителями не говорили 30 дней и дольше.",
};
const FORMATTERS = {
  homeworkLabel: (homework: { title: string | null; orderInTopic: number }) => homework.title ?? `ДЗ ${homework.orderInTopic}`,
  dateTime: (iso: string) => iso.slice(0, 16),
  // Moscow, like the lessons below.
  time: (at: Date) => new Date(at.getTime() + 3 * 3_600_000).toISOString().slice(11, 16),
};
const HOUR = 3_600_000;
const NOW = Date.parse("2026-11-16T09:00:00.000Z"); // 12:00 Moscow

function deadlines(items: Partial<HomeworkDeadlinesResponse["items"][number]>[]): HomeworkDeadlinesResponse {
  return {
    serverNow: new Date(NOW).toISOString(),
    today: "2026-11-16",
    aiMode: "on",
    items: items.map((item, index) => ({
      id: `hw_${index}`,
      title: null,
      orderInTopic: index + 1,
      mainTopicTitle: "Линейные уравнения",
      topicTitle: "Линейные уравнения",
      deadlineAt: null,
      totalNumbers: 4,
      solvedCount: 0,
      mistakesCount: 0,
      handedIn: false,
      ...item,
    })),
  };
}

describe("local reminders", () => {
  it("plans 24 h and 2 h before the deadline of an unfinished homework", () => {
    const deadlineAt = new Date(NOW + 30 * HOUR).toISOString();
    const reminders = planHomeworkReminders(deadlines([{ deadlineAt, title: "Проценты" }]), NOW, TEXTS, FORMATTERS);
    assert.deepEqual(
      reminders.map((reminder) => [reminder.id, reminder.fireAt - NOW]),
      [
        ["hw_0:24h", 6 * HOUR],
        ["hw_0:2h", 28 * HOUR],
      ],
    );
    assert.equal(reminders[0]?.title, "Скоро срок");
    assert.equal(reminders[0]?.body, `Проценты · Линейные уравнения — сдать до ${deadlineAt.slice(0, 16)}`);
    assert.deepEqual(reminders[0]?.link, { screen: "student.homework", assignmentId: "hw_0" });
  });

  it("skips lead times that have passed, finished homeworks and homeworks without a deadline", () => {
    const soon = new Date(NOW + 3 * HOUR).toISOString();
    const reminders = planHomeworkReminders(
      deadlines([
        { deadlineAt: soon },
        { deadlineAt: new Date(NOW + 48 * HOUR).toISOString(), solvedCount: 4 },
        { deadlineAt: null },
        { deadlineAt: new Date(NOW - HOUR).toISOString() },
        { deadlineAt: "not a date" },
      ]),
      NOW,
      TEXTS,
      FORMATTERS,
    );
    assert.deepEqual(
      reminders.map((reminder) => reminder.id),
      ["hw_0:2h"],
    );
    assert.deepEqual(planHomeworkReminders(undefined, NOW, TEXTS, FORMATTERS), []);
  });

  it("announces the upcoming lesson 10 minutes ahead and at its start", () => {
    const lesson = (startsIn: number): GetLessonResponse => ({
      serverNow: new Date(NOW).toISOString(),
      limits: { maxPhotosPerSubmission: 3 },
      aiMode: "on",
      active: null,
      pendingJoinRequest: null,
      openBoardLessonId: null,
      upcoming: {
        lessonId: "les_1",
        title: "Занятие от 16 ноября",
        autoTitle: false,
        nameNearTime: "Занятие от 16 ноября",
        startsAt: new Date(NOW + startsIn).toISOString(),
        durationMinutes: 60,
        teacherNames: [],
        topicTitles: [],
      },
    });
    const plan = (live: GetLessonResponse) => planLessonReminders({ schedule: undefined, live }, NOW, TEXTS, FORMATTERS);
    const both = plan(lesson(HOUR));
    assert.deepEqual(
      both.map((reminder) => [reminder.id, reminder.title, reminder.fireAt - NOW]),
      [
        ["les_1:soon", "Занятие через 10 минут", 50 * 60_000],
        ["les_1:start", "Занятие началось", HOUR],
      ],
    );
    // 13:00 Moscow time: the student can go in five minutes before it.
    assert.equal(both[0]?.body, "Занятие от 16 ноября. Вход откроется в 12:55");
    assert.equal(both[1]?.body, "Занятие от 16 ноября");
    // To this very lesson: another one of his may be on at the same hour (102 · 4.14).
    assert.deepEqual(both.map((reminder) => reminder.link), [{ screen: "student.lesson", lesson: "les_1" }, { screen: "student.lesson", lesson: "les_1" }]);
    // Less than ten minutes left: only the start is announced.
    const late = plan(lesson(5 * 60_000));
    assert.deepEqual(
      late.map((reminder) => reminder.id),
      ["les_1:start"],
    );
    assert.equal(late[0]?.body, "Занятие от 16 ноября");
    assert.deepEqual(plan({ ...lesson(HOUR), upcoming: null }), []);
  });

  it("reminds a student of every lesson of his that is ahead, not of the nearest one alone (round 4)", () => {
    const row = (id: string, startsAt: string, enrolled = true) => ({ id, title: `Занятие ${id}`, startsAt, enrolled });
    // Tomorrow and on Wednesday; an open lesson he has not signed up for, one that is over.
    const tomorrow = row("les_t", "2026-11-17T14:00:00.000Z");
    const wednesday = row("les_w", "2026-11-18T15:00:00.000Z");
    const others = [row("les_open", "2026-11-17T10:00:00.000Z", false), row("les_past", "2026-11-15T10:00:00.000Z")];
    const plan = (lessons: (typeof tomorrow)[]) => planLessonReminders({ schedule: { lessons }, live: undefined }, NOW, TEXTS, FORMATTERS);
    const planned = plan([...others, tomorrow, wednesday]);
    assert.deepEqual(
      planned.map((reminder) => reminder.id),
      ["les_t:soon", "les_t:start", "les_w:soon", "les_w:start"],
    );
    assert.ok(planned[0]?.body.endsWith("Вход откроется в 16:55"), planned[0]?.body);
    assert.deepEqual(planned.map((reminder) => reminder.link.lesson), ["les_t", "les_t", "les_w", "les_w"]);
    // Wednesday is cancelled: its reminders go with it.
    assert.deepEqual(
      plan([...others, tomorrow]).map((reminder) => reminder.id),
      ["les_t:soon", "les_t:start"],
    );
    // Many lessons: the soonest are kept, whatever their number (`selectReminders`).
    const enabled = { homeworkDeadlines: true, lessonStart: true, parentCalls: true };
    const month = Array.from({ length: 30 }, (_, index) => row(`les_${String(index).padStart(2, "0")}`, new Date(NOW + (index + 1) * 24 * HOUR).toISOString()));
    const kept = selectReminders(plan(month), enabled);
    assert.equal(kept.length, 24);
    assert.equal(kept.at(-1)?.id, "les_11:start");
  });

  it("reminds the developer once a day at 10:00 Moscow time, whatever the number of students", () => {
    const student = (id: string, state: "ok" | "due" | "overdue", daysUntilDue: number) => ({
      studentId: id,
      studentName: `Ученик ${id}`,
      reminder: { state, daysSinceAnchor: 30 - daysUntilDue, daysUntilDue, hasReachedCall: true },
    });
    const overview = {
      students: [student("b", "due", 0), student("e", "overdue", -15), student("a", "ok", 3), student("d", "ok", 1), student("f", "ok", 3), student("c", "ok", 40)],
    } as unknown as ParentCallsOverviewResponse;
    const reminders = planParentCallReminders(overview, NOW, TEXTS, "ru");
    // 16 Nov 12:00 MSK: one student tomorrow, two in three days; who is due already is in the bell's summary.
    assert.deepEqual(
      reminders.map(({ id, title, body, fireAt }) => ({ id, title, body, at: new Date(fireAt).toISOString() })),
      [
        { id: "calls:2026-11-17:due", title: "Пора позвонить: 1 ученик", body: "С их родителями не говорили 30 дней и дольше.", at: "2026-11-17T07:00:00.000Z" },
        { id: "calls:2026-11-19:due", title: "Пора позвонить: 2 ученика", body: "С их родителями не говорили 30 дней и дольше.", at: "2026-11-19T07:00:00.000Z" },
      ],
    );
    // No name in it, and the tap opens the whole list.
    assert.deepEqual(reminders[0]?.link, { screen: "calls.list", scope: "all" });
    assert.deepEqual(planParentCallReminders(undefined, NOW, TEXTS, "ru"), []);
    // A student more is another text, so the device replaces the notification.
    const more = planParentCallReminders({ students: [...overview.students, student("g", "ok", 1)] } as unknown as ParentCallsOverviewResponse, NOW, TEXTS, "ru");
    assert.equal(more[0]?.id, reminders[0]?.id);
    assert.notEqual(reminderIdentifier(more[0]!), reminderIdentifier(reminders[0]!));
  });

  it("computes Moscow clock times without the device time zone", () => {
    // 23:30 UTC on the 15th is already the 16th in Moscow.
    const lateEvening = Date.parse("2026-11-15T23:30:00.000Z");
    assert.equal(new Date(moscowHourAhead(lateEvening, 0, 10)).toISOString(), "2026-11-16T07:00:00.000Z");
    assert.equal(new Date(moscowHourAhead(lateEvening, 1, 10)).toISOString(), "2026-11-17T07:00:00.000Z");
  });

  const reminder = (id: string, fireAt: number, category: LocalReminder["category"] = "homeworkDeadlines"): LocalReminder => ({
    id,
    category,
    fireAt,
    title: "t",
    body: "b",
    link: { screen: "student.lesson" },
  });

  it("keeps only enabled categories, soonest first, within the device budget", () => {
    const all = [reminder("b", 200), reminder("a", 100), reminder("c", 50, "lessonStart"), reminder("d", 10, "parentCalls")];
    const enabled = { homeworkDeadlines: true, lessonStart: true, parentCalls: false };
    assert.deepEqual(
      selectReminders(all, enabled).map((item) => item.id),
      ["c", "a", "b"],
    );
    assert.deepEqual(
      selectReminders(all, enabled, 1).map((item) => item.id),
      ["c"],
    );
    const many = Array.from({ length: 80 }, (_, index) => reminder(`r${index}`, index));
    assert.equal(selectReminders(many, enabled).length, MAX_SCHEDULED_REMINDERS);
  });

  it("cancels what is no longer wanted, schedules what is missing and leaves foreign notifications alone", () => {
    const keep = reminder("keep", 100);
    const moved = reminder("moved", 200);
    const fresh = reminder("fresh", 300);
    const scheduled = [reminderIdentifier(keep), reminderIdentifier({ ...moved, fireAt: 150 }), "someone-else:1"];
    const plan = diffReminders(scheduled, [keep, moved, fresh]);
    assert.deepEqual(plan.cancel, [reminderIdentifier({ ...moved, fireAt: 150 })]);
    assert.deepEqual(
      plan.schedule.map((item) => item.id),
      ["moved", "fresh"],
    );
    assert.ok(reminderIdentifier(keep).startsWith(`${REMINDER_ID_PREFIX}:`));
    // A language switch changes the text, hence the identifier: the old notification is replaced.
    assert.notEqual(reminderIdentifier(keep), reminderIdentifier({ ...keep, title: "other" }));
    assert.deepEqual(diffReminders(scheduled, []), { cancel: scheduled.slice(0, 2), schedule: [] });
  });
});

// ───────────────────────────── biometric lock ─────────────────────────────

describe("biometric lock policy", () => {
  const on = { enabled: true, available: true, signedIn: true };

  it("locks a restored session only when the lock is on and usable", () => {
    assert.equal(shouldLockOnLaunch(on), true);
    assert.equal(shouldLockOnLaunch({ ...on, enabled: false }), false);
    // Nothing enrolled any more: the switch is ignored rather than locking the user out.
    assert.equal(shouldLockOnLaunch({ ...on, available: false }), false);
    assert.equal(isLockActive({ ...on, signedIn: false }), false);
  });

  it("locks again only after the grace period in the background", () => {
    const left = 1_000_000;
    assert.equal(shouldLockOnResume(on, left, left + BIOMETRIC_GRACE_MS - 1), false);
    assert.equal(shouldLockOnResume(on, left, left + BIOMETRIC_GRACE_MS), true);
    assert.equal(shouldLockOnResume(on, null, left), false);
    assert.equal(shouldLockOnResume({ ...on, enabled: false }, left, left + 10 * BIOMETRIC_GRACE_MS), false);
    // A clock that went backwards must not keep the app open.
    assert.equal(shouldLockOnResume(on, left, left - 5000), true);
  });
});

// ───────────────────────────── cached user ─────────────────────────────

describe("cached session user", () => {
  it("accepts only a complete, well-typed snapshot", () => {
    const user = { id: "usr_ilya", name: "Илья Смирнов", email: "ilya@example.com", role: "STUDENT", createdAt: "2026-09-01T00:00:00.000Z" };
    assert.deepEqual(parseCachedUser(JSON.stringify(user)), user);
    assert.deepEqual(parseCachedUser(JSON.stringify({ ...user, extra: 1 })), user);
    assert.equal(parseCachedUser(JSON.stringify({ ...user, role: "ADMIN" })), null);
    assert.equal(parseCachedUser(JSON.stringify({ ...user, id: "" })), null);
    assert.equal(parseCachedUser(JSON.stringify({ ...user, createdAt: 5 })), null);
    assert.equal(parseCachedUser("nope"), null);
    assert.equal(parseCachedUser(null), null);
    assert.equal(parseCachedUser("[]"), null);
  });

  it("remembers whether the rules of the platform were accepted; an older snapshot lets him in (100 §8.1)", async () => {
    const storage = createMemoryStorage();
    const cache = createSessionCache(storage);
    const user = { id: "usr_svetlana", name: "Светлана Громова", email: "teacher4@example.com", role: "TEACHER" as const, createdAt: "2026-11-16T09:00:00.000Z" };
    await cache.write(user, { gate: "accept", termsAcceptedAt: null });
    assert.deepEqual(await cache.read(), { user, legal: { gate: "accept", termsAcceptedAt: null } });
    for (const raw of [JSON.stringify(user), JSON.stringify({ ...user, legal: "yes" }), JSON.stringify({ ...user, legal: { gate: 5 } }), null, "nope"]) {
      assert.deepEqual(parseCachedLegal(raw), { gate: "ok", termsAcceptedAt: null });
    }
    await cache.clear();
    assert.equal(await cache.read(), null);
  });
});
