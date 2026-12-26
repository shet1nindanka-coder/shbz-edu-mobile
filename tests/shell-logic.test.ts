// Small pure rules of the shared layers: the wait countdown, the login error line, first-load failure
// detection, error texts, and reminders that are kept while their data is unknown.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError, errorText, retryAfterOf } from "@/api/errors";
import { isLoadFailed, isWaitingForNetwork, loadFailureOf } from "@/components/load-failure/load-state";
import { formatWait, secondsLeft } from "@/components/retry-wait/use-countdown";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { keepsPassword, loginFailureOf, loginFailureText, loginWaitMinutes, type LoginErrorTexts } from "@/screens/shell/login-error";
import { SAME_CRASH_MS, crashedAgain, planRetry, rememberRetry } from "@/screens/shell/route-retry";
import { fixedOffsetZone } from "@/domain/time-zone";
import { shell as shellStrings } from "@/i18n/mobile/shell";
import { heldText, newHomeworkIds, newsKey, studentRowTarget, studentRowText, unreadOfHomework } from "@/screens/shell/notification-row";
import { diffReminders, reminderCategoryOf, reminderIdentifier, type LocalReminder } from "@/services/notifications/reminders";

describe("wait countdown", () => {
  it("never shows more than the server's retryAfterSeconds, whatever the fraction of the second", () => {
    for (const startedAt of [1_700_000_000_000, 1_700_000_000_001, 1_700_000_000_400, 1_700_000_000_999]) {
      const until = startedAt + 420 * 1000;
      // Right after the answer and a few milliseconds later: 7 minutes, not 8.
      assert.equal(secondsLeft(until, startedAt), 420);
      assert.equal(secondsLeft(until, startedAt + 3), 420);
      assert.equal(Math.ceil(secondsLeft(until, startedAt + 3) / 60), 7);
    }
  });

  it("counts down in whole seconds and stays locked until the wait is really over", () => {
    const until = 10_000;
    assert.equal(secondsLeft(until, 9_000), 1);
    assert.equal(secondsLeft(until, 9_001), 1);
    assert.equal(secondsLeft(until, 9_999), 1);
    assert.equal(secondsLeft(until, 10_000), 0);
    assert.equal(secondsLeft(until, 25_000), 0);
    assert.equal(secondsLeft(null, 5), 0);
  });

  it("formats minutes with the site's forms and seconds with the mobile ones", () => {
    const forms = { secondForms: getMobileDictionary("ru").common.errors.secondForms, minuteForms: getDictionary("ru").login.minuteForms };
    assert.equal(formatWait(420, "ru", forms), "7 минут");
    assert.equal(formatWait(61, "ru", forms), "2 минуты");
    assert.equal(formatWait(45, "ru", forms), "45 секунд");
    assert.equal(formatWait(0, "ru", forms), "1 секунду");
    const en = { secondForms: getMobileDictionary("en").common.errors.secondForms, minuteForms: getDictionary("en").login.minuteForms };
    assert.equal(formatWait(60, "en", en), "1 minute");
  });
});

describe("login error line", () => {
  const texts = (locale: "ru" | "en"): LoginErrorTexts => ({
    login: getDictionary(locale).login,
    network: getDictionary(locale).connection.offlineAny,
    serverFailed: getDictionary(locale).connection.serverFailed,
  });

  it("follows the interface language instead of the language of the failed request", () => {
    const failure = loginFailureOf(new ApiError({ code: "invalidCredentials", message: "Неверный логин или пароль.", status: 401 }));
    assert.equal(loginFailureText(failure, "ru", texts("ru")), "Неверный логин или пароль.");
    assert.equal(loginFailureText(failure, "en", texts("en")), getDictionary("en").login.errors.invalid);
    assert.equal(/[А-Яа-яЁё]/.test(loginFailureText(failure, "en", texts("en"))), false);
  });

  it("renders the rate limit from its minutes, and the client-side cases from the dictionary", () => {
    const limited = loginFailureOf(
      new ApiError({ code: "rateLimited", message: "…через 7 минут.", status: 429, params: { minutes: 7 }, retryAfterSeconds: 420 }),
    );
    assert.equal(limited.minutes, 7);
    assert.equal(loginFailureText(limited, "ru", texts("ru")), "Слишком много попыток входа. Попробуйте снова через 7 минут.");
    assert.match(loginFailureText(limited, "en", texts("en")), /7 minutes/);
    // No minutes named: the site's generic rate-limit line.
    const bare = loginFailureOf(new ApiError({ code: "rateLimited", message: "x", status: 429 }));
    assert.equal(loginFailureText(bare, "ru", texts("ru")), getDictionary("ru").login.errors.rateLimited);
    assert.equal(loginFailureText({ code: "empty" }, "en", texts("en")), getDictionary("en").login.errors.empty);
    assert.equal(loginFailureText(loginFailureOf(ApiError.network("нет сети")), "en", texts("en")), texts("en").network);
  });

  it("keeps the server's own text for a code the login has no line for", () => {
    const failure = loginFailureOf(new ApiError({ code: "serviceUnavailable", message: "Сервис временно недоступен.", status: 503 }));
    assert.equal(loginFailureText(failure, "en", texts("en")), "Сервис временно недоступен.");
    assert.equal(loginFailureText({ code: "unknown" }, "ru", texts("ru")), texts("ru").serverFailed);
  });

  it("never names a wait longer than an hour: a limit of the day ends hours later (95-sync-shell §2.2)", () => {
    assert.deepEqual([1, 60, 61, 420, 3600, 3601, 42_000].map(loginWaitMinutes), [1, 1, 2, 7, 60, 60, 60]);
    assert.equal(loginWaitMinutes(0), 1);
    const day = loginFailureOf(new ApiError({ code: "rateLimited", message: "x", status: 429, params: { minutes: 700 }, retryAfterSeconds: 42_000 }));
    assert.equal(loginFailureText(day, "ru", texts("ru")), "Слишком много попыток входа. Попробуйте снова через 60 минут.");
  });

  it("the password stays typed only when the attempt got no answer (95-sync-shell §2.6)", () => {
    assert.equal(keepsPassword(loginFailureOf(ApiError.network("нет сети"))), true);
    for (const code of ["invalidCredentials", "rateLimited", "serviceUnavailable", "internalError", "unknown"]) assert.equal(keepsPassword({ code }), false, code);
  });
});

describe("«Попробовать снова» of a crashed screen (95-sync-shell §2.6)", () => {
  it("knows the same page crashing again within a minute after a retry", () => {
    const now = 1_700_000_000_000;
    assert.equal(crashedAgain("/student", now), false);
    rememberRetry("/student", now);
    assert.equal(crashedAgain("/student", now + 1), true);
    assert.equal(crashedAgain("/student", now + SAME_CRASH_MS - 1), true);
    assert.equal(crashedAgain("/student", now + SAME_CRASH_MS), false);
    // Another page is another story, and it becomes the remembered one.
    assert.equal(crashedAgain("/student/theory", now + 1), false);
    rememberRetry("/student/theory", now + 2);
    assert.equal(crashedAgain("/student", now + 3), false);
  });

  it("re-reads first, drops the cache on the second crash, and offline only says so", () => {
    assert.equal(planRetry({ again: false, online: true }), "refresh");
    assert.equal(planRetry({ again: false, online: false }), "refresh");
    assert.equal(planRetry({ again: true, online: true }), "dropCache");
    assert.equal(planRetry({ again: true, online: false }), "offline");
  });
});

describe("words of a failure (96 R23)", () => {
  it("the launch screen says what every other screen says without a connection", () => {
    for (const locale of ["ru", "en"] as const) {
      assert.equal(getMobileDictionary(locale).shell.launch.failedBody, getDictionary(locale).connection.offlineAny);
    }
  });
});

describe("reading an error", () => {
  it("takes the server's message, else the fallback; and the wait only when one is named", () => {
    const limited = new ApiError({ code: "rateLimited", message: "Слишком много запросов.", status: 429, retryAfterSeconds: 30 });
    assert.equal(errorText(limited, "fallback"), "Слишком много запросов.");
    assert.equal(errorText(new Error("boom"), "fallback"), "fallback");
    assert.equal(errorText(null, "fallback"), "fallback");
    assert.equal(retryAfterOf(limited), 30);
    // A 503 names a wait as well (A.3 rule 4): every control that waits reacts to it.
    assert.equal(retryAfterOf(new ApiError({ code: "serviceUnavailable", message: "x", status: 503, retryAfterSeconds: 5 })), 5);
    assert.equal(retryAfterOf(new ApiError({ code: "invalidData", message: "x", status: 400 })), 0);
    assert.equal(retryAfterOf(new Error("boom")), 0);
  });
});

describe("first-load failure", () => {
  const network = ApiError.network("Нет связи с сервером.");

  it("treats a failed read and a read parked offline as failures, a running one as loading", () => {
    assert.equal(isLoadFailed({ isError: true, fetchStatus: "idle" }), true);
    assert.equal(isLoadFailed({ isError: false, fetchStatus: "paused" }), true);
    assert.equal(isLoadFailed({ isError: false, fetchStatus: "fetching" }), false);
    assert.deepEqual(loadFailureOf({ isError: true, error: network, fetchStatus: "idle" }), { error: network });
    assert.deepEqual(loadFailureOf({ isError: false, error: null, failureReason: network, fetchStatus: "paused" }), { error: network });
    assert.equal(loadFailureOf({ isError: false, error: null, fetchStatus: "fetching" }), null);
  });

  it("waits for the network only when nothing is cached", () => {
    assert.equal(isWaitingForNetwork({ data: undefined, fetchStatus: "paused" }), true);
    assert.equal(isWaitingForNetwork({ data: { rows: [] }, fetchStatus: "paused" }), false);
    assert.equal(isWaitingForNetwork({ data: undefined, fetchStatus: "fetching" }), false);
  });
});

describe("reminders while their data is unknown", () => {
  const reminder = (category: LocalReminder["category"], id: string): LocalReminder => ({
    id,
    category,
    fireAt: 1_800_000_000_000,
    title: "t",
    body: "b",
    link: { screen: "student.home" },
  });

  it("keeps what is scheduled for a category whose query has not answered yet", () => {
    const call = reminderIdentifier(reminder("parentCalls", "stu_1"));
    const homework = reminderIdentifier(reminder("homeworkDeadlines", "hw_1:24h"));
    const scheduled = [call, homework, "someone-else:1"];
    // Nothing planned at all (a cold start without a connection): the unknown category survives.
    assert.deepEqual(diffReminders(scheduled, [], ["parentCalls"]), { cancel: [homework], schedule: [] });
    assert.deepEqual(diffReminders(scheduled, [], ["parentCalls", "homeworkDeadlines"]), { cancel: [], schedule: [] });
    // Once the data is known the category is synced as usual.
    assert.deepEqual(diffReminders(scheduled, []).cancel, [call, homework]);
  });

  it("reads the category back from an identifier", () => {
    assert.equal(reminderCategoryOf(reminderIdentifier(reminder("lessonStart", "les_1:start"))), "lessonStart");
    assert.equal(reminderCategoryOf("someone-else:1"), null);
  });
});

describe("rows of the bell (97-sync-student-shell §2.12)", () => {
  it("a row raised again is news: the id with its time", () => {
    const row = { id: "homework-submitted:hw:usr", createdAt: "2026-12-16T10:00:00.000Z" };
    assert.notEqual(newsKey(row), newsKey({ ...row, createdAt: "2026-12-16T10:05:00.000Z" }));
    assert.equal(newsKey(row), newsKey({ ...row }));
  });

  it("figures do not stay alone at the end or the start of a line", () => {
    const shown = heldText("ДЗ 2 · Логарифмы · автопроверка: верно — 5, вам на проверку — 2").replaceAll("\u00a0", "_");
    assert.equal(shown, "ДЗ_2_· Логарифмы_· автопроверка: верно_—_5, вам на проверку_—_2");
    assert.equal(heldText("ДЗ 1 · Дроби · 3 фото ждут проверки").replaceAll("\u00a0", "_"), "ДЗ_1_· Дроби_· 3_фото ждут проверки");
    // The words of a message stay as they are written.
    assert.equal(heldText("Завтра занятия не будет, приходите в пятницу"), "Завтра занятия не будет, приходите в пятницу");
  });
});

// Round 1 of the test people (26.12.2026): «верно — 1, перерешать — 0. Обновлено статусов: 1» named no homework.
describe("rows of a student's bell", () => {
  const texts = shellStrings.ru.notifications;
  const homeworks = new Map([
    ["hw_1", { label: "ДЗ 1 · Квадратные функции", named: false }],
    ["hw_2", { label: "Логарифмы: повторить ошибки", named: true }],
  ]);
  type Row = Parameters<typeof studentRowText>[0] & { readAt: string | null };
  const row = (type: string, params: Row["params"], assignmentId: string | null = "hw_1", readAt: string | null = null): Row => ({
    type,
    params,
    title: "Заголовок сервера",
    body: "Текст сервера",
    target: assignmentId === null ? null : { screen: "student.homework", assignmentId },
    readAt,
  });
  const said = (item: Row) => {
    const { title, body } = studentRowText(item, homeworks, texts);
    return [title, body];
  };

  it("a finished check names the homework and what came of it, without zeros", () => {
    assert.deepEqual(said(row("homework-checked", { correct: 1, incorrect: 1, uncertain: 1, applied: 2 })), [
      "ДЗ 1 · Квадратные функции",
      "Проверено: верно 1, перерешать 1, проверит учитель 1",
    ]);
    assert.deepEqual(said(row("homework-checked", { correct: 2, incorrect: 0, uncertain: 0, applied: 0 }))[1], "Проверено: верно 2");
    assert.equal(said(row("homework-checked", { correct: 0, incorrect: 0, uncertain: 0, applied: 0 }))[1], texts.checkedNothing);
  });

  it("a new homework is told by its name; an edited one and the rest stay the server's words", () => {
    assert.deepEqual(said(row("homework-assigned", { variant: "assigned" })), ["Новое: ДЗ 1 · Квадратные функции", "Текст сервера"]);
    assert.deepEqual(said(row("homework-assigned", { variant: "assigned" }, "hw_2")), ["Новое ДЗ: Логарифмы: повторить ошибки", "Текст сервера"]);
    for (const kept of [
      row("homework-assigned", { variant: "edited" }),
      row("homework-assigned", { variant: "deadline" }),
      // A homework the app does not know, an old row without params, another kind of news.
      row("homework-checked", { correct: 1 }, "hw_gone"),
      row("homework-checked", null),
      row("lesson-scheduled", { startsAt: "2026-12-27T14:00:00.000Z" }, null),
    ]) {
      assert.deepEqual(said(kept), ["Заголовок сервера", "Текст сервера"]);
    }
  });

  it("leads to the result of the check and to the day of the lesson", () => {
    const zone = fixedOffsetZone(180);
    assert.deepEqual(studentRowTarget(row("homework-checked", {}), zone), { screen: "student.homework", assignmentId: "hw_1", checked: true });
    assert.deepEqual(studentRowTarget(row("homework-assigned", {}), zone), { screen: "student.homework", assignmentId: "hw_1" });
    const lesson = { type: "lesson-scheduled", params: { startsAt: "2026-12-27T22:30:00.000Z" }, target: { screen: "student.deadlines" as const } };
    assert.deepEqual(studentRowTarget(lesson, zone), { screen: "student.deadlines", day: "2026-12-28" });
    assert.deepEqual(studentRowTarget({ ...lesson, params: null }, zone), { screen: "student.deadlines" });
  });

  it("knows which homeworks are new and which rows an open homework answers", () => {
    const rows = [
      row("homework-assigned", { variant: "assigned" }, "hw_1"),
      row("homework-assigned", { variant: "edited" }, "hw_2"),
      row("homework-assigned", { variant: "assigned" }, "hw_3", "2026-12-26T10:00:00.000Z"),
      row("homework-checked", { correct: 1 }, "hw_1"),
    ];
    // Артём, 26.12.2026: «новое · 1/4» — it has been checked already.
    assert.deepEqual([...newHomeworkIds(rows)], []);
    assert.deepEqual([...newHomeworkIds(rows.filter((item) => item.type !== "homework-checked"))], ["hw_1"]);
    assert.deepEqual(unreadOfHomework(rows, "hw_1").map((item) => item.type), ["homework-assigned", "homework-checked"]);
    assert.deepEqual(unreadOfHomework(rows, "hw_3"), []);
  });
});
