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
import { checkedHomeworkIds } from "@/domain/check-record";
import { bodyFacts, heldText, heldTitle, homeworkChange, homeworkNews, newsKey, studentRowTarget, studentRowText, unreadOfHomework, unreadOfLesson, type BellHomework } from "@/screens/shell/notification-row";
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
    // Полина, round 3: «Доска занятия «Открытое занятие ·» and the topic on the next line.
    const title = (text: string, narrow = true) => heldTitle(text, narrow).replaceAll("\u00a0", "_");
    assert.equal(title("Доска занятия «Открытое занятие · Производная» сохранена", false), "Доска занятия «Открытое занятие_·_Производная» сохранена");
    // On a phone the name breaks at its dot, and «Открытое» does not part from «занятие» (Артём, round 3).
    assert.equal(title("Доска занятия «Открытое занятие · Производная» сохранена"), "Доска занятия «Открытое_занятие\nПроизводная» сохранена");
    assert.equal(title("Назначено занятие: Индивидуальное · Линейные уравнения"), "Назначено занятие: Индивидуальное_·_Линейные уравнения");
    assert.equal(title("Новое: ДЗ 2 · Логарифмы"), "Новое: ДЗ_2_·_Логарифмы");
    // A pair longer than a small phone's line would be torn inside a word.
    assert.equal(title("Индивидуальное · Тригонометрические уравнения"), "Индивидуальное_· Тригонометрические уравнения");
    // Under the title the line breaks between its facts.
    const facts = (text: string) => bodyFacts(text).map((fact) => fact.replaceAll("\u00a0", "_"));
    assert.deepEqual(facts("Верно: 113 · На фото не нашли: 121"), ["Верно: 113", "На фото не нашли: 121"]);
    assert.deepEqual(facts("ДЗ 2 · Логарифмы · 3 фото ждут проверки"), ["ДЗ_2_·_Логарифмы", "3_фото ждут проверки"]);
    // The words of a message stay as they are written.
    assert.equal(heldText("Завтра занятия не будет, приходите в пятницу"), "Завтра занятия не будет, приходите в пятницу");
  });
});

// Round 1 of the test people (26.12.2026): «верно — 1, перерешать — 0. Обновлено статусов: 1» named no homework.
describe("rows of a student's bell", () => {
  const homeworks = new Map<string, BellHomework>([
    ["hw_1", { label: "ДЗ 1 · Квадратные функции", named: false }],
    ["hw_2", { label: "Логарифмы: повторить ошибки", named: true }],
  ]);
  const zone = fixedOffsetZone(180);
  const NOON = Date.parse("2026-12-26T09:00:00.000Z");
  const at = (minutes: number) => new Date(NOON + minutes * 60_000).toISOString();
  type Row = Parameters<typeof studentRowText>[0] & { readAt: string | null };
  const row = (type: string, params: Row["params"], assignmentId: string | null = "hw_1", readAt: string | null = null, minutes = 0): Row => ({
    type,
    params,
    title: "Заголовок сервера",
    body: "Текст сервера",
    target: assignmentId === null ? null : { screen: "student.homework", assignmentId },
    readAt,
    createdAt: at(minutes),
  });
  const said = (item: Row, rows: Row[] = [item], locale: "ru" | "en" = "ru", known = homeworks) => {
    const { title, body } = studentRowText(item, { rows, homeworks: known, texts: shellStrings[locale].notifications, locale, zone });
    return [title, body];
  };

  it("a finished check names the homework and counts what came of it, without zeros", () => {
    // Round 2: «верно 1» was read as «№ 1» and as «only one is right».
    const mixed = row("homework-checked", { correct: 1, incorrect: 1, uncertain: 1, applied: 2 });
    assert.deepEqual(said(mixed), ["ДЗ 1 · Квадратные функции", "Проверено: 1 номер верно, 1 перерешать, 1 проверит учитель"]);
    assert.equal(said(mixed, [mixed], "en")[1], "Checked: 1 problem correct, 1 to redo, 1 for the teacher");
    assert.equal(said(row("homework-checked", { correct: 2, incorrect: 0, uncertain: 0, applied: 0 }))[1], "Проверено: 2 номера верно");
    assert.equal(said(row("homework-checked", { correct: 0, incorrect: 5, uncertain: 0, applied: 0 }))[1], "Проверено: 5 номеров перерешать");
    assert.equal(said(row("homework-checked", { correct: 0, incorrect: 0, uncertain: 0, applied: 0 }))[1], shellStrings.ru.notifications.checkedNothing);
  });

  // Саша, Даша, round 2 again: the row that had named the numbers became «Проверено: 1 номер верно» after the next hand-in.
  it("every result names its own numbers, as long as the device has the record of its check", () => {
    const result = { correct: 1, incorrect: 0, uncertain: 0, applied: 1 };
    const older = row("homework-checked", result, "hw_1", null, -20);
    const last = row("homework-checked", result);
    const other = row("homework-checked", result, "hw_2", null, 5);
    const rows = [other, last, older];
    const known = (...checks: { at: string; summary: string | null; completed: boolean }[]) => new Map(homeworks).set("hw_1", { label: "ДЗ 1 · Квадратные функции", named: false, checks });
    const body = (item: Row, facts: Map<string, BellHomework>, locale: "ru" | "en" = "ru") => said(item, rows, locale, facts)[1];
    const both = known({ at: at(0), summary: "Верно: 121", completed: true }, { at: at(-20), summary: "Верно: 113 · На фото не нашли: 121", completed: false });
    assert.equal(body(last, both), "Верно: 121 · ДЗ выполнено");
    assert.equal(body(older, both), "Верно: 113 · На фото не нашли: 121");
    assert.equal(body(last, known({ at: at(0), summary: "Correct: 121", completed: true }), "en"), "Correct: 121 · homework done");
    // Another check, nothing to name: the server's figures.
    assert.equal(body(older, known({ at: at(0), summary: "Верно: 121", completed: true })), "Проверено: 1 номер верно");
    assert.equal(body(last, known({ at: at(0), summary: null, completed: false })), "Проверено: 1 номер верно");
    assert.deepEqual(checkedHomeworkIds(rows), ["hw_2", "hw_1"]);
  });

  it("a new homework is told by its name, the rest stay the server's words", () => {
    assert.deepEqual(said(row("homework-assigned", { variant: "assigned" })), ["Новое: ДЗ 1 · Квадратные функции", "Текст сервера"]);
    assert.deepEqual(said(row("homework-assigned", { variant: "assigned" }, "hw_2")), ["Новое ДЗ: Логарифмы: повторить ошибки", "Текст сервера"]);
    for (const kept of [
      row("homework-assigned", { variant: "deadline" }),
      // A homework the app does not know, an old row without params, another kind of news.
      row("homework-assigned", { variant: "edited", addedNumbers: "121" }, "hw_gone"),
      row("homework-checked", { correct: 1 }, "hw_gone"),
      row("homework-checked", null),
      row("lesson-scheduled", { startsAt: "2026-12-27T14:00:00.000Z" }, null),
    ]) {
      assert.deepEqual(said(kept), ["Заголовок сервера", "Текст сервера"]);
    }
  });

  // Даша, round 2: «срок 28 декабря, 20:00» in the row about № 121 read as a new deadline.
  it("a changed homework says what has been changed, the deadline only when it is another one", () => {
    const set = row("homework-assigned", { variant: "assigned", numbers: "112, 113", deadlineAt: "2026-12-28T17:00:00.000Z" }, "hw_1", null, -600);
    const edit = (params: Row["params"], assignmentId = "hw_1") => row("homework-assigned", { variant: "edited", deadlineAt: "2026-12-28T17:00:00.000Z", ...params }, assignmentId);
    const added = edit({ addedNumbers: "121" });
    assert.deepEqual(said(added, [added, set]), ["Изменено: ДЗ 1 · Квадратные функции", "Добавлен № 121"]);
    assert.deepEqual(said(added, [added, set], "en"), ["Changed: ДЗ 1 · Квадратные функции", "Added No. 121"]);
    const both = edit({ addedNumbers: "121", removedNumbers: "010205", deadlineAt: "2026-12-30T17:00:00.000Z" });
    assert.equal(said(both, [both, set])[1], "Добавлен № 121 · убран № 010205 · срок 30 декабря в 20:00");
    // The app does not know what was told before: nothing is kept back.
    const named = edit({ addedNumbers: "121" }, "hw_2");
    assert.deepEqual(said(named, [named, set]), ["Изменено ДЗ: Логарифмы: повторить ошибки", "Добавлен № 121 · срок 28 декабря в 20:00"]);
  });

  it("the page of a homework tells of its last change for a day, read or not", () => {
    const edit = (params: Row["params"], minutes = 0) => row("homework-assigned", { variant: "edited", deadlineAt: "2026-12-28T17:00:00.000Z", ...params }, "hw_1", at(1), minutes);
    const rows = [edit({ addedNumbers: "121", removedNumbers: "010205" }), edit({ addedNumbers: "118" }, -60), row("homework-assigned", { variant: "assigned" }, "hw_1", null, 5)];
    const change = (items: Row[], id = "hw_1", minutes = 1) => homeworkChange(items, id, NOON + minutes * 60_000, "ru", zone);
    assert.deepEqual(change(rows), { text: "добавлен № 121 · убран № 010205", at: at(0) });
    assert.deepEqual(change([edit({ added: 0, removed: 0 })]), { text: null, at: at(0) });
    assert.equal(homeworkChange(rows, "hw_1", NOON, "en", zone)?.text, "added No. 121 · removed No. 010205");
    assert.equal(change(rows, "hw_2"), null);
    assert.notEqual(change(rows, "hw_1", 24 * 60), null);
    assert.equal(change(rows, "hw_1", 24 * 60 + 1), null);
  });

  it("leads to the result of the check and to the day of the lesson", () => {
    assert.deepEqual(studentRowTarget(row("homework-checked", {}), zone), { screen: "student.homework", assignmentId: "hw_1", checked: true });
    assert.deepEqual(studentRowTarget(row("homework-assigned", {}), zone), { screen: "student.homework", assignmentId: "hw_1" });
    const lesson = { type: "lesson-scheduled", params: { startsAt: "2026-12-27T22:30:00.000Z" }, target: { screen: "student.deadlines" as const } };
    assert.deepEqual(studentRowTarget(lesson, zone), { screen: "student.deadlines", day: "2026-12-28" });
    assert.deepEqual(studentRowTarget({ ...lesson, params: null }, zone), { screen: "student.deadlines" });
  });

  // Вера, round 3: «Назначено занятие» opened a day with three rows; which one is it?
  it("… and to that very lesson, when the schedule of the phone has one own lesson at that moment", () => {
    const at = "2026-12-27T14:00:00.000Z";
    const item = { type: "lesson-scheduled", params: { startsAt: at }, target: { screen: "student.deadlines" as const } };
    const own = { id: "les_1", startsAt: "2026-12-27T17:00:00.000+03:00", enrolled: true };
    const target = (...lessons: (typeof own)[]) => studentRowTarget(item, zone, lessons);
    const day = { screen: "student.deadlines", day: "2026-12-27" };
    assert.deepEqual(target(own, { ...own, id: "les_open", enrolled: false }, { ...own, id: "les_2", startsAt: "2026-12-27T15:00:00.000Z" }), { ...day, lesson: "les_1" });
    assert.deepEqual(target(own, { ...own, id: "les_3" }), day);
    assert.deepEqual(target({ ...own, startsAt: "2026-12-28T14:00:00.000Z" }), day);
    assert.deepEqual(target(), day);
  });

  // Мария, round 3: she has been let in, she is at the lesson, and the bell still calls her there.
  it("knows which rows call to the lesson that is open", () => {
    const start = "2026-12-26T13:05:00.000Z";
    const lessonRow = (type: string, params: Row["params"], readAt: string | null = null) => row(type, params, null, readAt);
    const rows = [
      lessonRow("lesson-join-decided", { decision: "approve", startsAt: "2026-12-26T16:05:00.000+03:00" }),
      lessonRow("lesson-scheduled", { startsAt: start, variant: "moved" }),
      lessonRow("lesson-join-decided", { decision: "decline", startsAt: start }),
      lessonRow("lesson-join-decided", { decision: "approve", startsAt: "2026-12-26T15:05:00.000Z" }),
      lessonRow("lesson-scheduled", { startsAt: start }, at(0)),
      lessonRow("lesson-cancelled", { startsAt: start }),
      lessonRow("lesson-join-decided", { decision: "approve" }),
      row("homework-assigned", { variant: "assigned" }),
    ];
    assert.deepEqual(unreadOfLesson(rows, start), rows.slice(0, 2));
  });

  it("knows which homeworks are new or changed and which rows an open homework answers", () => {
    const rows = [
      row("homework-assigned", { variant: "assigned" }, "hw_1"),
      row("homework-assigned", { variant: "edited" }, "hw_2"),
      row("homework-assigned", { variant: "assigned" }, "hw_3", "2026-12-26T10:00:00.000Z"),
      row("homework-assigned", { variant: "edited" }, "hw_3", "2026-12-26T10:00:00.000Z"),
      row("homework-checked", { correct: 1 }, "hw_1"),
    ];
    // Артём, 26.12.2026: «новое · 1/4» — it has been checked already.
    assert.deepEqual([...homeworkNews(rows)], [["hw_2", { isNew: false, isChanged: true }]]);
    assert.deepEqual([...homeworkNews(rows.filter((item) => item.type !== "homework-checked"))], [
      ["hw_1", { isNew: true, isChanged: false }],
      ["hw_2", { isNew: false, isChanged: true }],
    ]);
    const both = [row("homework-assigned", { variant: "edited" }), row("homework-assigned", { variant: "assigned" })];
    assert.deepEqual([...homeworkNews(both)], [["hw_1", { isNew: true, isChanged: true }]]);
    assert.deepEqual(unreadOfHomework(rows, "hw_1").map((item) => item.type), ["homework-assigned", "homework-checked"]);
    assert.deepEqual(unreadOfHomework(rows, "hw_3"), []);
  });

  // Анна, round 2: she marked the homework, and «Даша прислала решение» still called her to it.
  it("a teacher's row about a sent solution is found by its homework, and keeps the server's words", () => {
    const sent = (assignmentId?: string): Row => ({
      ...row("homework-submitted", { photos: 2 }, null),
      target: assignmentId ? { screen: "teacher.student.review", studentId: "usr_dasha", assignmentId } : { screen: "teacher.student.review", studentId: "usr_dasha" },
    });
    const rows = [sent("hw_1"), sent("hw_2"), sent()];
    assert.deepEqual(unreadOfHomework(rows, "hw_1"), [rows[0]]);
    assert.deepEqual(unreadOfHomework([{ ...sent("hw_1"), readAt: at(0) }], "hw_1"), []);
    assert.deepEqual(said(rows[0]), ["Заголовок сервера", "Текст сервера"]);
    assert.equal(homeworkNews(rows).size, 0);
  });
});
