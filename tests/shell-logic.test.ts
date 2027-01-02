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
import { emptyFieldOf, keepsPassword, loginCheckOf, loginFailureOf, loginFailureText, loginWaitMinutes, type LoginErrorTexts } from "@/screens/shell/login-error";
import { roleWord } from "@/screens/shell/role-word";
import { SAME_CRASH_MS, crashedAgain, planRetry, rememberRetry } from "@/screens/shell/route-retry";
import { passwordFormProblem, withoutFullStop } from "@/screens/shell/settings/password-problem";
import { fixedOffsetZone, zonedDayStart } from "@/domain/time-zone";
import { common as commonStrings } from "@/i18n/mobile/common";
import { shell as shellStrings } from "@/i18n/mobile/shell";
import { student as studentStrings } from "@/i18n/mobile/student";
import { checkedHomeworkIds } from "@/domain/check-record";
import type { LessonMove } from "@/domain/lesson-move";
import { renderNotificationText } from "@/domain/notification-text";
import {
  bellHomeworkName,
  bellOrder,
  bodyFacts,
  heldText,
  heldTitle,
  homeworkChange,
  homeworkNews,
  newsKey,
  rowTime,
  staffRowText,
  studentRowTarget,
  studentRowText,
  unreadOfHomework,
  unreadOfLesson,
  unreadOfSameLesson,
  type BellHomework,
  type BellLessons,
} from "@/screens/shell/notification-row";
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
    field: getMobileDictionary(locale).shell.login,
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
    assert.equal(loginFailureText({ code: "empty" }, "en", texts("en")), "Enter the login and the password");
    assert.equal(loginFailureText(loginFailureOf(ApiError.network("нет сети")), "en", texts("en")), texts("en").network);
  });

  // Тимур, round 4: «Введите логин и пароль» with the login typed in.
  it("names the one field that is empty", () => {
    const said = (login: string, password: string, locale: "ru" | "en" = "ru") => loginFailureText({ code: emptyFieldOf(login, password) }, locale, texts(locale));
    assert.equal(said("timur@example.com", ""), "Введите пароль");
    assert.equal(said("", "student123"), "Введите логин");
    assert.equal(said("timur@example.com", "", "en"), "Enter the password");
    assert.equal(said("", "student123", "en"), "Enter the login");
    // Without a full stop, as the two beside it.
    assert.equal(said("", ""), "Введите логин и пароль");
  });

  // Алиса, Мария, Марк, round 8: a right password over a wrong login, a space at its end, Russian letters — and one sentence for all of it.
  it("says under a refusal what to look at, the first that fits, and never the password", () => {
    const refused = (login: string, password: string, refusals = 1) => ({ code: "invalidCredentials", check: loginCheckOf(login, password, refusals) });
    const second = (login: string, password: string, refusals = 1, locale: "ru" | "en" = "ru") =>
      loginFailureText(refused(login, password, refusals), locale, texts(locale)).split("\n")[1];
    assert.equal(loginFailureText(refused("alica", "kotik555"), "ru", texts("ru")), "Неверный логин или пароль.\nЛогин был «alica».");
    assert.equal(second(" Alica ", "kotik555", 1, "en"), "The login was “Alica”.");
    assert.equal(second("maria", "student123 "), "В пароле был пробел в начале или в конце.");
    assert.equal(second("mark", "синус2026"), "Пароль был набран русскими буквами.");
    assert.equal(second("mark", "cинус 2026"), "Пароль был набран русскими буквами.");
    // The lock comes with the ninth: said from the fifth on, unless there is something to see in the password.
    assert.equal(second("maria", "zebra-77", 4), "Логин был «maria».");
    assert.equal(second("maria", "zebra-77", 5), "Ещё несколько ошибок — и вход закроется на 10 минут.");
    assert.equal(second("maria", "zebra-77 ", 7), "В пароле был пробел в начале или в конце.");
    assert.equal(JSON.stringify(refused("mark", "синус2026")).includes("синус"), false);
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

  // Игорь, round 9: the bell said «1», and the one unread row lay under nine read ones.
  it("what has not been read stands first; once the sheet is open nothing jumps, and what arrives comes on top", () => {
    const row = (id: string, minutes: number, read = false) => ({ id, createdAt: new Date(Date.parse("2026-12-28T10:00:00.000Z") + minutes * 60_000).toISOString(), readAt: read ? "2026-12-28T12:00:00.000Z" : null });
    const ids = (rows: ReturnType<typeof row>[]) => rows.map((item) => item.id).join(" ");
    const server = [row("e", 50, true), row("d", 40), row("c", 30, true), row("b", 20, true), row("a", 10)];
    // The next day: nothing of it is of today.
    const today = Date.parse("2026-12-29T00:00:00.000Z");
    const opened = bellOrder(server, null, today);
    assert.equal(ids(opened), "d a e c b");
    const seen = opened.map(newsKey);
    // Read one by one, or all at once: the rows stay.
    assert.equal(ids(bellOrder(server.map((item) => ({ ...item, readAt: "2026-12-28T12:00:00.000Z" })), seen, today)), "d a e c b");
    // Two new ones and a known one raised again: on top, the newest first.
    const raised = { ...row("b", 65), readAt: null };
    assert.equal(ids(bellOrder([row("g", 70), raised, row("f", 60), ...server.filter((item) => item.id !== "b")], seen, today)), "g b f d a e c");
    // One that is gone leaves the others where they are.
    assert.equal(ids(bellOrder(server.filter((item) => item.id !== "a"), seen, today)), "d e c b");
    assert.deepEqual(bellOrder([], null, today), []);
  });

  // Илья, Кирилл, round 10: «Новое: ДЗ 1 · 6 мин назад», read, lay under unread rows of 31 and 29 December.
  it("the bell opens with what has come today, read or not; then the unread of the days before, then the rest", () => {
    const row = (id: string, at: string, read = false) => ({ id, createdAt: at, readAt: read ? "2027-01-01T12:00:00.000Z" : null });
    const server = [
      row("now", "2027-01-01T13:10:00.000Z", true),
      row("noon", "2027-01-01T09:00:00.000Z"),
      row("midnight", "2026-12-31T21:00:00.000Z", true),
      row("yesterday", "2026-12-31T20:59:00.000Z", true),
      row("unread", "2026-12-29T09:00:00.000Z"),
      row("old", "2026-12-28T09:00:00.000Z", true),
      row("older", "2026-12-24T09:00:00.000Z"),
    ];
    const today = zonedDayStart("2027-01-01", fixedOffsetZone(180)).getTime();
    assert.deepEqual(bellOrder([...server].reverse(), null, today).map((item) => item.id), ["now", "noon", "midnight", "unread", "older", "yesterday", "old"]);
  });

  it("figures do not stay alone at the end or the start of a line", () => {
    const shown = heldText("ДЗ 2 · Логарифмы · автопроверка: верно — 5, вам на проверку — 2").replaceAll("\u00a0", "_");
    assert.equal(shown, "ДЗ_2_· Логарифмы_· автопроверка: верно_—_5, вам на проверку_—_2");
    assert.equal(heldText("ДЗ · Дроби · 3 фото ждут проверки").replaceAll("\u00a0", "_"), "ДЗ_· Дроби_· 3_фото ждут проверки");
    // Полина, round 3: «Доска занятия «Открытое занятие ·» and the topic on the next line.
    const title = (text: string, narrow = true) => heldTitle(text, narrow).replaceAll("\u00a0", "_");
    assert.equal(title("Доска занятия «Открытое занятие · Производная» сохранена", false), "Доска занятия «Открытое занятие_·_Производная» сохранена");
    // On a phone the name breaks at its dot, and «Открытое» does not part from «занятие» (Артём, round 3).
    assert.equal(title("Доска занятия «Открытое занятие · Производная» сохранена"), "Доска занятия «Открытое_занятие\nПроизводная» сохранена");
    assert.equal(title("Назначено занятие: Индивидуальное · Линейные уравнения"), "Назначено занятие: Индивидуальное_·_Линейные уравнения");
    assert.equal(title("Доска сохранена: Открытое занятие · Производная"), "Доска сохранена: Открытое_занятие_·_Производная");
    assert.equal(title("Новое: ДЗ 2 · Логарифмы"), "Новое: ДЗ_2_·_Логарифмы");
    // A pair longer than a small phone's line would be torn inside a word.
    assert.equal(title("Индивидуальное · Тригонометрические уравнения"), "Индивидуальное_· Тригонометрические уравнения");
    // Under the title the line breaks between its facts.
    const facts = (text: string) => bodyFacts(text).map((fact) => fact.replaceAll("\u00a0", "_"));
    assert.deepEqual(facts("Верно: 113 · На фото не нашли: 121"), ["Верно: 113", "На фото не нашли: 121"]);
    assert.deepEqual(facts("ДЗ 2 · Логарифмы · 3 фото ждут проверки"), ["ДЗ_2_·_Логарифмы", "3_фото ждут проверки"]);
    // Кирилл, round 6: “until Sat” at the end of a line, “2 January” on the next.
    assert.deepEqual(facts("You can download the whiteboard PDF until Sat 2 January, 19:00"), ["You can download the whiteboard PDF until Sat_2_January,_19:00"]);
    assert.deepEqual(facts("Номер 204 · до сб, 2 января, 19:00"), ["Номер 204", "до сб,_2_января,_19:00"]);
    // The words of a message stay as they are written.
    assert.equal(heldText("Завтра занятия не будет, приходите в пятницу"), "Завтра занятия не будет, приходите в пятницу");
  });
});

// Софья, round 6: yesterday was a date in the bell alone.
describe("a solution in the bell of a teacher (Анна, Игорь, round 7)", () => {
  const params = { name: "Софья Орлова", gender: "female", title: "", order: 3, topics: "Логарифмы", photos: 0, correct: 3, incorrect: 0, uncertain: 0 };
  const row = (extra: Record<string, string | number | boolean | null> | null, type = "homework-submitted") => ({
    type,
    title: "Софья Орлова прислала решение",
    body: "ДЗ 3 · Логарифмы · автопроверка: верно — 3",
    params: extra === null ? null : { ...params, ...extra },
  });
  const said = (extra: Parameters<typeof row>[0], type?: string, locale: "ru" | "en" = "ru") =>
    staffRowText(row(extra, type), { ...shellStrings[locale].notifications, topicMore: getDictionary(locale).planner.lessonBoard.topicMore }, locale);

  it("says «засчитано», as the homework it opens: a right answer to a red number makes it yellow", () => {
    assert.deepEqual(said({}), { title: "Софья Орлова прислала решение", body: "ДЗ 3 · Логарифмы · автопроверка: засчитано — 3" });
    assert.equal(said({ correct: 2, incorrect: 1, uncertain: 1 }).body, "ДЗ 3 · Логарифмы · автопроверка: засчитано — 2, не решено — 1, на проверку — 1");
    assert.equal(said({ correct: 0, uncertain: 1 }).body, "ДЗ 3 · Логарифмы · автопроверка: на проверку — 1");
    assert.equal(said({ correct: 3, incorrect: 1, uncertain: 1 }, undefined, "en").body, "Homework 3 · Логарифмы · AI check: counted — 3, not solved — 1, to review — 1");
    // A homework the teacher has named himself keeps its name.
    assert.match(said({ title: "Повторение", correct: 1 }).body ?? "", /^Повторение.* · автопроверка: засчитано — 1$/);
  });

  // Анна, round 9: «Полина Морозова прислала решение · Большое повторение: 40 номеров» and both of its topics, five lines.
  it("one topic after the teacher's own name of a homework, photos or a check", () => {
    const own = { title: "Большое повторение: 40 номеров", topics: "Совместная работа, Логарифмические и показательные уравнения, сводящиеся к квадратным" };
    const name = "Большое повторение: 40 номеров · Совместная работа и ещё 1";
    assert.equal(said({ ...own, photos: 2 }).body, `${name} · 2 фото ждут проверки`);
    assert.equal(said({ ...own, correct: 1 }).body, `${name} · автопроверка: засчитано — 1`);
    assert.equal(said({ ...own, correct: 0, reviewed: true }).body, `${name} · проверено учителем`);
    // A numbered one is called by its topics, and one topic stays as it is.
    assert.equal(said({ topics: "Логарифмы, Дроби" }).body, "ДЗ 3 · Логарифмы, Дроби · автопроверка: засчитано — 3");
    assert.equal(said({ title: "Повторение" }).body, "Повторение · Логарифмы · автопроверка: засчитано — 3");
  });

  it("leaves every other row as the server has written it", () => {
    const written = "ДЗ 3 · Логарифмы · автопроверка: верно — 3";
    assert.equal(said({ photos: 2 }).body, written, "photos wait: nothing is said of the check before them");
    assert.equal(said({ nothingFound: true }).body, written);
    assert.equal(said({ correct: 0, reviewed: true }).body, written);
    assert.equal(said(null).body, written);
    assert.equal(said({}, "homework-checked").body, written);
  });
});

describe("when a row of the bell has come", () => {
  const zone = fixedOffsetZone(180);
  const NOW = Date.parse("2026-12-27T13:30:00.000Z");
  const said = (minutesAgo: number, locale: "ru" | "en" = "ru") => {
    const dict = getDictionary(locale);
    return rowTime(new Date(NOW - minutesAgo * 60_000).toISOString(), NOW, dict.student.notifications, dict.planner.common.days, locale, zone).replaceAll("\u00a0", " ");
  };
  it("within the hour in minutes, then today, yesterday, a short date", () => {
    assert.deepEqual([said(0), said(5), said(59)], ["только что", "5 мин назад", "59 мин назад"]);
    assert.deepEqual([said(120), said(21 * 60 + 30), said(3 * 1440)], ["сегодня, 14:30", "вчера, 19:00", "24 дек., 16:30"]);
    assert.deepEqual([said(5, "en"), said(120, "en"), said(21 * 60 + 30, "en")], ["5 min ago", "today, 14:30", "yesterday, 19:00"]);
  });
});

// Тимур, Вера, round 6: «Новый пароль: минимум 8 символов…» of an empty «Текущий пароль».
describe("the form of a new password", () => {
  const owner = { name: "Вера Гусева", login: "vera.g@example.com" };
  const problem = (currentPassword: string, newPassword: string, confirmPassword: string) => passwordFormProblem({ currentPassword, newPassword, confirmPassword }, owner);
  it("names the first thing that is wrong, in the order of the fields", () => {
    assert.deepEqual(problem("", "vera2013", "vera2013"), { field: "current", reason: "currentEmpty" });
    assert.deepEqual(problem("x", "vera2013", "vera2013"), { field: "new", reason: "fromName" });
    assert.deepEqual(problem("x", "", ""), { field: "new", reason: "tooShort" });
    assert.deepEqual(problem("x", "abcdefgh", ""), { field: "new", reason: "noDigit" });
    assert.deepEqual(problem("x", "qwerty12", ""), { field: "new", reason: "common" });
    assert.deepEqual(problem("x", "zebra-orbit-77", ""), { field: "repeat", reason: "repeatEmpty" });
    assert.deepEqual(problem("x", "zebra-orbit-77", "zebra-orbit-7"), { field: "repeat", reason: "mismatch" });
    assert.equal(problem("x", "zebra-orbit-77", "zebra-orbit-77"), null);
  });
  // Мария, round 8: «luna7kotik » was accepted, and the next sign-in was not. Полина: the current password again, «Пароль обновлён».
  it("a space at an end and the current password again are no new password", () => {
    assert.deepEqual(problem("x", "luna7kotik ", "luna7kotik "), { field: "new", reason: "edgeSpace" });
    assert.deepEqual(problem("x", " luna7", ""), { field: "new", reason: "edgeSpace" });
    assert.equal(problem("x", "luna 7 kotik", "luna 7 kotik"), null);
    assert.deepEqual(problem("luna7kotik", "luna7kotik", ""), { field: "new", reason: "same" });
    assert.deepEqual(problem("", "luna7kotik ", ""), { field: "current", reason: "currentEmpty" });
  });
  it("one sentence of the site has no full stop beside the app's own words", () => {
    assert.equal(withoutFullStop("Новый пароль и подтверждение не совпадают."), "Новый пароль и подтверждение не совпадают");
    assert.equal(withoutFullStop("Не удалось обновить пароль. Повторите попытку."), "Не удалось обновить пароль. Повторите попытку.");
  });
});

describe("who a person is, beside his name", () => {
  const word = (name: string, role: "STUDENT" | "TEACHER" = "STUDENT", locale: "ru" | "en" = "ru") => roleWord({ name, role }, getDictionary(locale).roles, shellStrings[locale].settings.roleStudentFemale);
  it("«ученица» of a girl; a name that does not say it keeps «ученик»", () => {
    assert.deepEqual([word("Полина Морозова"), word("Тимур Новиков"), word("Саша")], ["ученица", "ученик", "ученик"]);
    assert.deepEqual([word("Анна Петрова", "TEACHER"), word("Полина Морозова", "STUDENT", "en")], ["учитель", "student"]);
  });
});

// Round 1 of the test people (26.12.2026): «верно — 1, перерешать — 0. Обновлено статусов: 1» named no homework.
describe("rows of a student's bell", () => {
  const homeworks = new Map<string, BellHomework>([
    ["hw_1", { label: "ДЗ · Квадратные функции", named: false }],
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
  const nothing: BellLessons = { lessons: undefined, moves: [], now: NOON };
  const textsOf = (locale: "ru" | "en") => ({
    ...shellStrings[locale].notifications,
    individual: studentStrings[locale].schedule.individual,
    leftOf: commonStrings[locale].numbers.leftOf,
    topicMore: getDictionary(locale).planner.lessonBoard.topicMore,
  });
  const said = (item: Row, rows: Row[] = [item], locale: "ru" | "en" = "ru", known = homeworks, lessons = nothing) => {
    const { title, body } = studentRowText(item, { rows, homeworks: known, ...lessons, texts: textsOf(locale), locale, zone });
    return [title, body];
  };

  it("a finished check names the homework and counts what came of it, without zeros", () => {
    // Round 2: «верно 1» was read as «№ 1» and as «only one is right». Софья, round 9: and it is «с ошибками» on the page.
    const mixed = row("homework-checked", { correct: 1, incorrect: 1, uncertain: 1, applied: 2 });
    assert.deepEqual(said(mixed), ["ДЗ · Квадратные функции", "Проверено: 1 номер засчитан, 1 перерешать, 1 проверит учитель"]);
    assert.equal(said(mixed, [mixed], "en")[1], "Checked: 1 problem done, 1 to redo, 1 for the teacher");
    assert.equal(said(row("homework-checked", { correct: 2, incorrect: 0, uncertain: 0, applied: 0 }))[1], "Проверено: 2 номера засчитано");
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
    const known = (...checks: { at: string; summary: string | null; completed: boolean }[]) => new Map(homeworks).set("hw_1", { label: "ДЗ · Квадратные функции", named: false, checks });
    const body = (item: Row, facts: Map<string, BellHomework>, locale: "ru" | "en" = "ru") => said(item, rows, locale, facts)[1];
    const both = known({ at: at(0), summary: "Верно: 121", completed: true }, { at: at(-20), summary: "Верно: 113 · На фото не нашли: 121", completed: false });
    assert.equal(body(last, both), "Верно: 121 · ДЗ выполнено");
    assert.equal(body(older, both), "Верно: 113 · На фото не нашли: 121");
    assert.equal(body(last, known({ at: at(0), summary: "Correct: 121", completed: true }), "en"), "Correct: 121 · homework done");
    // Another check, nothing to name: the server's figures.
    assert.equal(body(older, known({ at: at(0), summary: "Верно: 121", completed: true })), "Проверено: 1 номер засчитан");
    assert.equal(body(last, known({ at: at(0), summary: null, completed: false })), "Проверено: 1 номер засчитан");
    assert.deepEqual(checkedHomeworkIds(rows), ["hw_2", "hw_1"]);
  });

  // Полина, round 10: «Засчитано не с первого раза: 010208» of two of ten, and not a word of the other eight.
  it("the newest result that does not name all that is left says how much is", () => {
    const result = { correct: 1, incorrect: 0, uncertain: 0, applied: 1 };
    const older = row("homework-checked", result, "hw_1", null, -20);
    const last = row("homework-checked", result);
    const check = (minutes: number, unnamed: boolean, completed = false) => ({ at: at(minutes), summary: "Верно: 010208", completed, unnamed });
    const body = (item: Row, checks: BellHomework["checks"], rows: Row[] = [last, older], left = { left: 8, total: 10 }) =>
      studentRowText(item, { rows, homeworks: new Map([["hw_1", { label: "ДЗ", named: false, checks, left }]]), homeworksAsOf: NOON + 60_000, ...nothing, texts: textsOf("ru"), locale: "ru", zone }).body;
    assert.equal(body(last, [check(0, true), check(-20, true)]), "Верно: 010208 · осталось 8 из 10");
    assert.equal(body(older, [check(0, true), check(-20, true)]), "Верно: 010208");
    assert.equal(body(last, [check(0, false)]), "Верно: 010208");
    assert.equal(body(last, [check(0, false, true)], undefined, { left: 0, total: 10 }), "Верно: 010208 · ДЗ выполнено");
    // The teacher has looked since: his row says it.
    assert.equal(body(last, [check(0, true)], [row("homework-reviewed", { solved: 3, mistakes: 0, unsolved: 0 }, "hw_1", null, 30), last]), "Верно: 010208");
  });

  // Илья, round 10: the row names a number and no homework, and it opened the bare list of them.
  it("«Назначен срок» of one number leads to the page of it", () => {
    const target = (params: Row["params"]) => {
      const item: Row = { ...row("homework-assigned", params, null), target: { screen: "student.homeworks" } };
      return studentRowTarget(item, [item], nothing, zone);
    };
    assert.deepEqual(target({ variant: "deadline", numbers: "120" }), { screen: "student.number", number: "120" });
    assert.deepEqual(target({ variant: "deadline", numbers: "120, 121" }), { screen: "student.homeworks" });
    assert.deepEqual(target({ variant: "deadline" }), { screen: "student.homeworks" });
  });

  it("a new homework is told by its name, the rest stay the server's words", () => {
    assert.deepEqual(said(row("homework-assigned", { variant: "assigned" })), ["Новое: ДЗ · Квадратные функции", "Текст сервера"]);
    assert.deepEqual(said(row("homework-assigned", { variant: "assigned" }, "hw_2")), ["Новое ДЗ: Логарифмы: повторить ошибки", "Текст сервера"]);
    for (const kept of [
      row("homework-assigned", { variant: "deadline" }),
      // A homework the app does not know, an old row without params, another kind of news.
      row("homework-assigned", { variant: "edited", addedNumbers: "121" }, "hw_gone"),
      row("homework-checked", { correct: 1 }, "hw_gone"),
      row("homework-checked", null),
      // Nothing to build a row about a lesson from.
      row("lesson-scheduled", null, null),
      row("lesson-cancelled", { variant: "assigned" }, null),
      row("lesson-join-decided", { decision: "decline", startsAt: "2026-12-27T14:00:00.000Z" }, null),
    ]) {
      assert.deepEqual(said(kept), ["Заголовок сервера", "Текст сервера"]);
    }
  });

  // Даша, round 2: «срок 28 декабря, 20:00» in the row about № 121 read as a new deadline.
  it("a changed homework says what has been changed, the deadline only when it is another one", () => {
    const set = row("homework-assigned", { variant: "assigned", numbers: "112, 113", deadlineAt: "2026-12-28T17:00:00.000Z" }, "hw_1", null, -600);
    const edit = (params: Row["params"], assignmentId = "hw_1") => row("homework-assigned", { variant: "edited", deadlineAt: "2026-12-28T17:00:00.000Z", ...params }, assignmentId);
    const added = edit({ addedNumbers: "121" });
    assert.deepEqual(said(added, [added, set]), ["Изменено: ДЗ · Квадратные функции", "Добавлен № 121"]);
    assert.deepEqual(said(added, [added, set], "en"), ["Changed: ДЗ · Квадратные функции", "Added No. 121"]);
    const both = edit({ addedNumbers: "121", removedNumbers: "010205", deadlineAt: "2026-12-30T17:00:00.000Z" });
    // Полина, round 4: «срок 30 декабря в 20:00» here, «до среды, 20:00» everywhere else.
    assert.equal(said(both, [both, set])[1], "Добавлен № 121 · убран № 010205 · новый срок — до ср, 30 декабря, 20:00");
    assert.equal(said(both, [both, set], "en")[1], "Added No. 121 · removed No. 010205 · new deadline: Wed 30 December, 20:00");
    const deadline = edit({ deadlineAt: "2026-12-30T17:00:00.000Z" });
    assert.equal(said(deadline, [deadline, set])[1], "Новый срок — до ср, 30 декабря, 20:00");
    // The app does not know what was told before: nothing is kept back, and nothing is called new.
    const named = edit({ addedNumbers: "121" }, "hw_2");
    assert.deepEqual(said(named, [named, set]), ["Изменено ДЗ: Логарифмы: повторить ошибки", "Добавлен № 121 · до пн, 28 декабря, 20:00"]);
  });

  it("the deadline of a homework and of the PDF of a whiteboard are written as in the lists", () => {
    const params = { variant: "assigned", numbers: "204, 207", count: 2, deadlineAt: "2026-12-30T17:00:00.000Z" };
    const set = row("homework-assigned", params);
    assert.deepEqual(said(set), ["Новое: ДЗ · Квадратные функции", "Номера 204, 207 · до ср, 30 декабря, 20:00"]);
    assert.equal(said(set, [set], "en")[1], "Problems 204, 207 · due Wed 30 December, 20:00");
    assert.equal(said(row("homework-assigned", { ...params, numbers: "204", count: 1, deadlineAt: null }))[1], "Номер 204");
    // Its deadline has been set later: the title is the server's.
    assert.deepEqual(said(row("homework-assigned", { ...params, variant: "deadline" })), ["Заголовок сервера", "Номера 204, 207 · до ср, 30 декабря, 20:00"]);
    const pdf = row("whiteboard-pdf", { until: "2027-01-01T16:00:00.000Z" }, null);
    assert.deepEqual(said(pdf), ["Заголовок сервера", "PDF доски можно скачать до пт, 1 января, 19:00"]);
    assert.equal(said(pdf, [pdf], "en")[1], "You can download the whiteboard PDF until Fri 1 January, 19:00");
  });

  // Артём, round 9: forty numbers in eight lines over the deadline.
  it("more than six numbers are counted, set or changed", () => {
    const list = (length: number) => Array.from({ length }, (_, index) => String(101 + index)).join(", ");
    const until = { deadlineAt: "2027-01-10T17:00:00.000Z" };
    const body = (params: Row["params"], locale: "ru" | "en" = "ru") => said(row("homework-assigned", { ...until, ...params }), undefined, locale)[1];
    assert.equal(body({ variant: "assigned", numbers: list(40), count: 40 }), "40 номеров · до вс, 10 января, 20:00");
    assert.equal(body({ variant: "assigned", numbers: list(40), count: 40 }, "en"), "40 problems · due Sun 10 January, 20:00");
    assert.equal(body({ variant: "assigned", numbers: list(6), count: 6 }), `Номера ${list(6)} · до вс, 10 января, 20:00`);
    const edited = body({ variant: "edited", addedNumbers: list(12), removedNumbers: "207" }) ?? "";
    assert.match(edited, /12/);
    assert.match(edited, /убран № 207/);
    assert.doesNotMatch(edited, /101/);
  });

  // Артём, round 9: «Большое повторение: 40 номеров» and the names of its six topics.
  it("a homework the teacher has named shows one topic after its name", () => {
    const name = (patch: Partial<Parameters<typeof bellHomeworkName>[0]>, locale: "ru" | "en" = "ru") =>
      bellHomeworkName({ title: null, orderInTopic: 2, mainTopicTitle: "Логарифмы", topicTitle: "Логарифмы", ...patch }, getDictionary(locale).planner.lessonBoard.topicMore, locale);
    assert.deepEqual(name({}), { label: "ДЗ 2 · Логарифмы", named: false });
    const own = { title: "Большое повторение: 40 номеров", topicTitle: "Логарифмы, Дроби, Производная" };
    assert.deepEqual(name(own), { label: "Большое повторение: 40 номеров · Логарифмы и ещё 2", named: true });
    assert.equal(name(own, "en").label, "Большое повторение: 40 номеров · Логарифмы and 2 more");
    assert.equal(name({ title: "Повторение" }).label, "Повторение · Логарифмы");
    // Its topics are the name of a numbered one.
    assert.equal(name({ topicTitle: "Логарифмы, Дроби" }).label, "ДЗ 2 · Логарифмы, Дроби");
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

  it("leads to the result of the check", () => {
    const target = (item: Row) => studentRowTarget(item, [item], nothing, zone);
    assert.deepEqual(target(row("homework-checked", {})), { screen: "student.homework", assignmentId: "hw_1", checked: true });
    assert.deepEqual(target(row("homework-assigned", {})), { screen: "student.homework", assignmentId: "hw_1" });
  });

  // Round 4: Кирилл pressed «Назначено занятие: Математика» about Friday 18:00, which had been moved to Saturday, and came to a bare
  // Friday with a stranger's «Математика» to sign up for; the row of the move said the new time twice and the old one never.
  describe("about a lesson", () => {
    const FRIDAY = "2027-01-01T15:00:00.000Z";
    const SATURDAY = "2027-01-02T09:00:00.000Z";
    type Lesson = NonNullable<BellLessons["lessons"]>[number];
    const lesson = (patch: Partial<Lesson> = {}): Lesson => ({
      id: "les_1",
      startsAt: SATURDAY,
      durationMinutes: 60,
      enrolled: true,
      isOpen: false,
      title: "Математика, суббота 12:00",
      autoTitle: true,
      nameNearTime: "Математика",
      teacherNames: ["Анна Петрова"],
      topicTitles: [],
      ...patch,
    });
    const about = (type: string, params: Row["params"], minutes = 0, readAt: string | null = null): Row => ({
      ...row(type, params && { title: "Математика, пятница 18:00", autoTitle: true, subject: "MATH", ...params }, null, readAt, minutes),
      target: { screen: "student.deadlines" },
    });
    const set = about("lesson-scheduled", { startsAt: FRIDAY }, -60);
    const moved = about("lesson-scheduled", { startsAt: SATURDAY, variant: "moved" });
    const rows = [moved, set];
    const seen: LessonMove = { lessonId: "les_1", from: FRIDAY, to: SATURDAY, at: at(0) };
    /** The schedule was read after every row had come. */
    const know = (lessons: Lesson[] | undefined, moves: LessonMove[] = []): BellLessons => ({ lessons, moves, now: NOON, asOf: lessons && NOON + 10 * 60_000 });
    const told = (item: Row, known: BellLessons, all: Row[] = rows, locale: "ru" | "en" = "ru") => said(item, all, locale, homeworks, known).map((text) => text?.replaceAll("\u00a0", " "));
    const leads = (item: Row, known: BellLessons, all: Row[] = rows) => studentRowTarget(item, all, known, zone);
    const there = { screen: "student.deadlines", day: "2027-01-02", lesson: "les_1" };

    it("a new one: when, who leads it, what about", () => {
      const fresh = [set];
      const known = know([lesson({ startsAt: FRIDAY, topicTitles: ["Квадратные функции", "Дроби"] })]);
      assert.deepEqual(told(set, known, fresh), ["Назначено занятие: Индивидуальное · Математика", "Пт, 1 января, 18:00–19:00 · Анна Петрова · Квадратные функции и ещё 1"]);
      assert.deepEqual(told(set, know([lesson({ startsAt: FRIDAY, nameNearTime: "Mathematics" })]), fresh, "en"), ["Lesson scheduled: One-to-one lesson · Mathematics", "Fri 1 January, 18:00–19:00 · Анна Петрова"]);
      assert.deepEqual(leads(set, known, fresh), { screen: "student.deadlines", day: "2027-01-01", lesson: "les_1" });
      // The name says one of the topics.
      const partly = know([lesson({ startsAt: FRIDAY, nameNearTime: "Индивидуальное · Дроби", topicTitles: ["Дроби", "Логарифмы"] })]);
      assert.equal(told(set, partly, fresh)[1], "Пт, 1 января, 18:00–19:00 · Анна Петрова · Ещё тема: Логарифмы");
      // The server names nobody (the lesson is led by a developer): neither does the row.
      assert.equal(told(set, know([lesson({ startsAt: FRIDAY, teacherNames: [] })]), fresh)[1], "Пт, 1 января, 18:00–19:00");
      // The teacher's own name of it is not touched.
      const named = { title: "Индивидуальное · Дроби", nameNearTime: "Индивидуальное · Дроби", autoTitle: false };
      const own = about("lesson-scheduled", { startsAt: FRIDAY, title: named.title, autoTitle: false });
      assert.equal(told(own, know([lesson({ startsAt: FRIDAY, ...named })]), [own])[0], "Назначено занятие: Индивидуальное · Дроби");
    });

    it("a moved one: where it stood and where it stands, by what the phone has seen or by the row before it", () => {
      const both = ["Перенесено: Индивидуальное · Математика", "Было: пт, 1 января, 18:00 · Стало: сб, 2 января, 12:00–13:00 · Анна Петрова"];
      assert.deepEqual(told(moved, know([lesson()], [seen]), [moved]), both);
      assert.deepEqual(told(moved, know([lesson()])), both);
      assert.deepEqual(told(moved, know([lesson({ nameNearTime: "Mathematics" })]), rows, "en"), ["Moved: One-to-one lesson · Mathematics", "Was: Fri 1 January, 18:00 · Now: Sat 2 January, 12:00–13:00 · Анна Петрова"]);
      // An open lesson he signed up for: nobody told him of it, and this phone was off.
      assert.deepEqual(told(moved, know([lesson({ isOpen: true })]), [moved]), ["Перенесено: Математика", "Новое время: сб, 2 января, 12:00–13:00 · Анна Петрова"]);
      // Two lessons of one name have been moved: which of them stood there is not known, and it is not guessed.
      const other = about("lesson-scheduled", { startsAt: "2027-01-03T09:00:00.000Z", variant: "moved" }, 5);
      const two = know([lesson(), lesson({ id: "les_2", startsAt: "2027-01-03T09:00:00.000Z" })]);
      assert.equal(told(moved, two, [other, moved, set])[1], "Новое время: сб, 2 января, 12:00–13:00 · Анна Петрова");
      assert.deepEqual(leads(moved, know([lesson()])), there);
    });

    it("the old row about it says where it has gone, and leads to its window, not to a stranger's lesson", () => {
      const stranger = lesson({ id: "les_open", startsAt: FRIDAY, enrolled: false, isOpen: true });
      const known = know([stranger, lesson()], [seen]);
      assert.deepEqual(told(set, known), ["Назначено занятие: Индивидуальное · Математика", "Перенесено на сб, 2 января, 12:00 · Анна Петрова"]);
      assert.equal(told(set, known, rows, "en")[1], "Moved to Sat 2 January, 12:00 · Анна Петрова");
      assert.deepEqual(leads(set, known), there);
      // One press answers both.
      assert.deepEqual(unreadOfSameLesson(set, rows, known), [moved]);
      assert.deepEqual(unreadOfSameLesson(moved, [moved, { ...set, readAt: at(1) }], known), []);
      assert.deepEqual(unreadOfSameLesson(row("homework-assigned", {}), rows, known), []);
    });

    // Кирилл, Тимур, round 8: the same lesson had two names in two rows of one bell.
    it("the board of a lesson the schedule knows is called by its name there, with the day it was on", () => {
      const pdf: Row = { ...row("whiteboard-pdf", { until: "2027-01-08T16:00:00.000Z" }, null), target: { screen: "board.pdf", lessonId: "les_1" } };
      const known = know([lesson({ startsAt: FRIDAY })]);
      assert.deepEqual(told(pdf, known, [pdf]), ["Доска сохранена: Индивидуальное · Математика", "Пт, 1 января, 18:00 · PDF до пт, 8 января, 19:00"]);
      assert.deepEqual(told(pdf, know([lesson({ startsAt: FRIDAY, nameNearTime: "Mathematics" })]), [pdf], "en"), ["Board saved: One-to-one lesson · Mathematics", "Fri 1 January, 18:00 · PDF until Fri 8 January, 19:00"]);
      // Not in the schedule, or that is not read: as it was.
      for (const unknown of [know([]), know(undefined)]) assert.deepEqual(told(pdf, unknown, [pdf]), ["Заголовок сервера", "PDF доски можно скачать до пт, 8 января, 19:00"]);
    });

    it("one that is not in the schedule any more says so, and no day of others is opened", () => {
      const stranger = lesson({ id: "les_open", startsAt: FRIDAY, enrolled: false, isOpen: true });
      assert.deepEqual(told(set, know([stranger]), [set]), ["Назначено занятие: Индивидуальное · Математика", "Пт, 1 января, 18:00 · Сейчас его в расписании нет"]);
      assert.equal(told(set, know([stranger]), [set], "en")[1], "Fri 1 January, 18:00 · It is not in the schedule now");
      assert.deepEqual(leads(set, know([stranger]), [set]), { screen: "student.deadlines" });
      // It has been held, or the schedule has not been read: its day.
      const later = { ...know([stranger]), now: Date.parse(FRIDAY) + 1 };
      for (const known of [later, know(undefined)]) {
        assert.equal(told(set, known, [set])[1], "Пт, 1 января, 18:00");
        assert.deepEqual(leads(set, known, [set]), { screen: "student.deadlines", day: "2027-01-01" });
      }
      assert.deepEqual(leads({ ...set, params: null }, know([stranger]), [set]), { screen: "student.deadlines" });
    });

    // Round 4 again: the bell is read by itself, and the schedule under it may be older than the row.
    it("of a lesson set after the schedule was read nothing is said that is not known", () => {
      const older: BellLessons = { ...know([]), asOf: Date.parse(set.createdAt) - 1 };
      assert.deepEqual(told(set, older, [set]), ["Назначено занятие: Индивидуальное · Математика", "Пт, 1 января, 18:00"]);
      assert.deepEqual(leads(set, older, [set]), { screen: "student.deadlines", day: "2027-01-01" });
      assert.deepEqual(unreadOfSameLesson(set, rows, older), []);
    });

    // Артём, round 4 again: he had cancelled his own sign-up, and the bell said that there is no such lesson.
    it("an open lesson he has given his place up at is there, without him; the row leads to its window", () => {
      const open = lesson({ id: "les_open", enrolled: false, isOpen: true });
      const gone = ["Перенесено: Математика", "Новое время: сб, 2 января, 12:00 · Сейчас тебя нет в списке"];
      for (const known of [know([open]), know([open], [{ ...seen, lessonId: "les_open" }])]) {
        assert.deepEqual(told(moved, known, [moved]), gone);
        assert.deepEqual(leads(moved, known, [moved]), { screen: "student.deadlines", day: "2027-01-02", lesson: "les_open" });
      }
      assert.equal(told(moved, know([open]), [moved], "en")[1], "New time: Sat 2 January, 12:00 · You are not on the list now");
      // The teacher has taken his lesson away, and a stranger's one of the same name stands at that hour.
      const cancelled = about("lesson-cancelled", { startsAt: SATURDAY, variant: "assigned" }, 2);
      assert.equal(told(moved, know([open]), [cancelled, moved, set])[1], "Новое время: сб, 2 января, 12:00 · Сейчас его в расписании нет");
      assert.deepEqual(leads(moved, know([open]), [cancelled, moved, set]), { screen: "student.deadlines" });
    });

    // Кирилл, round 4 again: four rows about one lesson that is no more, with two names and four dots.
    it("the rows of a lesson that is gone are called alike and go out with «Отменено»", () => {
      const again = about("lesson-scheduled", { startsAt: "2027-01-03T09:00:00.000Z", variant: "moved" }, 5);
      const cancelled = about("lesson-cancelled", { startsAt: "2027-01-03T09:00:00.000Z", variant: "assigned" }, 8);
      const story = [cancelled, again, moved, set];
      const known = know([lesson({ id: "les_other", title: "Разбор пробника", autoTitle: false, nameNearTime: "Разбор пробника", startsAt: "2027-01-04T09:00:00.000Z" })]);
      assert.deepEqual(
        story.map((item) => told(item, known, story)[0]),
        ["Отменено: Индивидуальное · Математика", "Перенесено: Индивидуальное · Математика", "Перенесено: Индивидуальное · Математика", "Назначено занятие: Индивидуальное · Математика"],
      );
      assert.deepEqual(unreadOfSameLesson(cancelled, story, known), [again, moved, set]);
      // The cancellation itself is news until it is pressed.
      assert.deepEqual(unreadOfSameLesson(set, story, known), [again, moved]);
      // Two lessons of one name are gone: only what is surely the same goes together — one hour, or a move this phone has seen.
      const second = about("lesson-cancelled", { startsAt: FRIDAY, variant: "assigned" }, 9);
      const both = [second, ...story];
      assert.deepEqual(unreadOfSameLesson(cancelled, both, known), [again]);
      assert.deepEqual(unreadOfSameLesson(second, both, known), [set]);
      const seenAgain: LessonMove = { lessonId: "les_1", from: SATURDAY, to: "2027-01-03T09:00:00.000Z", at: at(5) };
      assert.deepEqual(unreadOfSameLesson(cancelled, both, { ...known, moves: [seenAgain] }), [again, moved]);
    });

    // Артём, round 4: «Выбери другое занятие в расписании», and the press opened the page where it had been left.
    it("a cancelled open lesson and a refused request lead to those one can sign up for", () => {
      const open = about("lesson-cancelled", { startsAt: FRIDAY });
      const signUp = { screen: "student.deadlines", signUp: true };
      assert.deepEqual(told(open, know([])), ["Отменено: Математика", "Было: пт, 1 января, 18:00 · Выбери другое занятие"]);
      assert.deepEqual(told(open, know([]), rows, "en"), ["Cancelled: Maths", "Was: Fri 1 January, 18:00 · Pick another lesson"]);
      assert.deepEqual(leads(open, know([])), signUp);
      const assigned = about("lesson-cancelled", { startsAt: FRIDAY, variant: "assigned" });
      assert.deepEqual(told(assigned, know([])), ["Отменено: Индивидуальное · Математика", "Было: пт, 1 января, 18:00"]);
      assert.deepEqual(leads(assigned, know([])), { screen: "student.deadlines", day: "2027-01-01" });
      assert.deepEqual(leads(about("lesson-join-decided", { decision: "decline" }), know([])), signUp);
      const letIn = { ...about("lesson-join-decided", { decision: "approve" }), target: { screen: "student.lesson" as const } };
      assert.deepEqual(leads(letIn, know([])), { screen: "student.lesson" });
    });

    // Two of his lessons at one hour (102 · 4.14): the tab opened the one that had begun first, whatever the row was about.
    it("«Тебя пустили» leads into that very lesson, when the phone knows which it is", () => {
      const letIn = { ...about("lesson-join-decided", { decision: "approve", startsAt: FRIDAY }), target: { screen: "student.lesson" as const } };
      const mine = lesson({ startsAt: FRIDAY });
      const beside = lesson({ id: "les_2", startsAt: FRIDAY, title: "Информатика", autoTitle: false, nameNearTime: "Информатика" });
      assert.deepEqual(leads(letIn, know([beside, mine]), [letIn]), { screen: "student.lesson", lesson: "les_1" });
      // The schedule is not read, or has two of that name at that hour: the plain tab, which asks itself.
      assert.deepEqual(leads(letIn, know(undefined), [letIn]), { screen: "student.lesson" });
      assert.deepEqual(leads(letIn, know([mine, { ...mine, id: "les_3" }]), [letIn]), { screen: "student.lesson" });
    });
  });

  // Саша, round 5: Игорь had taken the homework back, and the bell went on calling to «Номер 226 · до ср, 30 декабря, 20:00».
  it("a homework that has been cancelled is called so, by a list that is younger than the row", () => {
    const text = (item: Row, homeworksAsOf: number | undefined, locale: "ru" | "en" = "ru") =>
      studentRowText(item, { rows: [item], homeworks, homeworksAsOf, ...nothing, texts: textsOf(locale), locale, zone });
    const params = { count: 1, numbers: "226", deadlineAt: "2026-12-30T17:00:00.000Z" };
    const after = NOON + 60_000;
    for (const variant of ["assigned", "edited", "deadline"]) {
      const gone = row("homework-assigned", { ...params, variant }, "hw_gone");
      assert.deepEqual(text(gone, after), { title: "Заголовок сервера", body: "ДЗ отменено", over: true });
      assert.equal(text(gone, after, "en").body, "Homework cancelled");
    }
    const told = row("homework-assigned", { ...params, variant: "assigned" }, "hw_gone");
    // Read before the row was written, or not read at all: nothing is claimed.
    for (const asOf of [NOON - 1, undefined]) assert.equal(text(told, asOf).body, "Номер 226 · до ср, 30 декабря, 20:00");
    // It is there; a row that names no deadline; the result of a check.
    assert.equal(text(row("homework-assigned", { ...params, variant: "assigned" }), after).over, undefined);
    assert.equal(text(row("homework-assigned", { variant: "assigned" }, "hw_gone"), after).over, undefined);
    assert.equal(text(row("homework-checked", { ...params, correct: 1 }, "hw_gone"), after).over, undefined);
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
    assert.deepEqual([...homeworkNews(rows)], [
      ["hw_2", { isNew: false, isChanged: true, isChecked: false }],
      ["hw_1", { isNew: false, isChanged: false, isChecked: true }],
    ]);
    assert.deepEqual([...homeworkNews(rows.filter((item) => item.type !== "homework-checked"))], [
      ["hw_1", { isNew: true, isChanged: false, isChecked: false }],
      ["hw_2", { isNew: false, isChanged: true, isChecked: false }],
    ]);
    const both = [row("homework-assigned", { variant: "edited" }), row("homework-assigned", { variant: "assigned" })];
    assert.deepEqual([...homeworkNews(both)], [["hw_1", { isNew: true, isChanged: true, isChecked: false }]]);
    // Read, the result is no news any more.
    assert.equal(homeworkNews([row("homework-checked", { correct: 1 }, "hw_1", at(0))]).size, 0);
    assert.deepEqual(unreadOfHomework(rows, "hw_1").map((item) => item.type), ["homework-assigned", "homework-checked"]);
    assert.deepEqual(unreadOfHomework(rows, "hw_3"), []);
  });

  // 100 §7.4: the teacher has checked what was sent without the AI.
  it("«Учитель проверил ДЗ» is a result like that of the AI: the words of the site, news of its homework, and it opens the homework itself", () => {
    const params = { title: null, order: 2, topics: "Логарифмы", solved: 2, mistakes: 0, unsolved: 1 };
    const told = renderNotificationText("homework-reviewed", params, "ru")!;
    const reviewed: Row = { ...row("homework-reviewed", params, "hw_1"), title: told.title, body: told.body };
    const shown = studentRowText(reviewed, { rows: [reviewed], homeworks, ...nothing, texts: textsOf("ru"), locale: "ru", zone });
    assert.deepEqual([shown.title, shown.body], ["Учитель проверил ДЗ", "ДЗ 2 · Логарифмы: решено — 2, не решено — 1"]);
    assert.deepEqual(bodyFacts(shown.body!), ["ДЗ\u00a02\u00a0·\u00a0Логарифмы: решено\u00a0—\u00a02, не решено\u00a0—\u00a01"]);
    // Without `checked`: there is no line of a check on that page.
    assert.deepEqual(studentRowTarget(reviewed, [reviewed], nothing, zone), { screen: "student.homework", assignmentId: "hw_1" });
    const set = row("homework-assigned", { variant: "assigned" }, "hw_1");
    assert.deepEqual([...homeworkNews([reviewed, set])], [["hw_1", { isNew: false, isChanged: false, isChecked: true }]]);
    assert.deepEqual(unreadOfHomework([reviewed, set], "hw_1"), [reviewed, set]);
  });

  // Софья, round 9: both topics in this row, and «Совместная работа и ещё 1» in the one above it.
  it("«Учитель проверил ДЗ» of a homework with the teacher's own name shows one topic after it", () => {
    const params = { title: "Логарифмы: повторить ошибки", order: 2, topics: "Логарифмы, Дроби, Производная", solved: 2, mistakes: 0, unsolved: 0 };
    const reviewed: Row = { ...row("homework-reviewed", params, "hw_2"), body: "как написал сервер" };
    const body = (locale: "ru" | "en") => studentRowText(reviewed, { rows: [reviewed], homeworks, ...nothing, texts: textsOf(locale), locale, zone }).body;
    assert.equal(body("ru"), "Логарифмы: повторить ошибки · Логарифмы и ещё 2: решено — 2");
    assert.match(body("en") ?? "", /· Логарифмы and 2 more: /);
  });

  // Софья, round 9: «с ошибками — 1», and nothing of the number that was not done.
  it("«Учитель проверил ДЗ» says what is left while something is", () => {
    const told = (minutes: number): Row => ({ ...row("homework-reviewed", { solved: 0, mistakes: 1, unsolved: 0 }, "hw_1", null, minutes), body: "ДЗ · Квадратные функции: с ошибками — 1" });
    const last = told(0);
    const body = (item: Row, left: BellHomework["left"] | undefined, homeworksAsOf: number | undefined = NOON + 60_000, locale: "ru" | "en" = "ru") =>
      studentRowText(item, { rows: [last, told(-60)], homeworks: new Map([["hw_1", { label: "ДЗ", named: false, left }]]), homeworksAsOf, ...nothing, texts: textsOf(locale), locale, zone }).body;
    assert.equal(body(last, { left: 1, total: 2 }), "ДЗ · Квадратные функции: с ошибками — 1 · осталось 1 из 2");
    assert.equal(body(last, { left: 1, total: 2 }, undefined, "en"), "ДЗ · Квадратные функции: с ошибками — 1 · 1 of 2 left");
    for (const silent of [body(last, { left: 0, total: 2 }), body(last, undefined), body(last, { left: 1, total: 2 }, NOON - 1), body(told(-60), { left: 1, total: 2 })])
      assert.equal(silent, "ДЗ · Квадратные функции: с ошибками — 1", "done, not read, read before the teacher had looked, an older row of it");
    // Саша, round 10: his own new result came after it, and the old row took the figure of now.
    const since = studentRowText(last, { rows: [row("homework-checked", { correct: 1 }, "hw_1", null, 1), last], homeworks: new Map([["hw_1", { label: "ДЗ", named: false, left: { left: 1, total: 2 } }]]), homeworksAsOf: NOON + 3_600_000, ...nothing, texts: textsOf("ru"), locale: "ru", zone });
    assert.equal(since.body, "ДЗ · Квадратные функции: с ошибками — 1");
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
