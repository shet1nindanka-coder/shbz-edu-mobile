// Node's test runner and assert are typed by referencing only their declaration files: the project does not
// load `@types/node` globally (it would change DOM / React Native globals such as the timer return types).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { API_MEMBERS, API_METHODS, API_METHOD_COUNT } from "../src/api/client";
import { ApiError, isNetworkError, isSessionExpired } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { NotificationItem, RealtimeConnectionState, RealtimeEvent } from "../src/api/types";
import { META_LIMITS } from "../src/api/types";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { DEVICE_ZONE, parseLocalDateTimeInput } from "../src/domain/time-zone";
import { DEMO_PERSONAS, createMockApiClient } from "../src/mock";
import { createManualClock } from "../src/mock/clock";
import { createMemoryStorage } from "../src/mock/store/persistence";
import { latencyFor } from "../src/mock/rules";
import { storableArgument } from "../src/mock/storable-arguments";
import { TEST_T0, createTestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);

/** Awaits a rejection and returns the `ApiError`, asserting its code and status. */
async function rejects(promise: Promise<unknown>, code: AnyApiErrorCode, status: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return error;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

/** Lets queued microtasks (realtime delivery, saves) run. */
async function settle(): Promise<void> {
  for (let index = 0; index < 5; index += 1) await Promise.resolve();
}

describe("MockApiClient: composition", () => {
  it("implements exactly the 145 methods of the thirteen members (100 §7.1)", () => {
    const { api } = createTestMock();
    const seen = new Map<string, string[]>();
    let total = 0;
    for (const member of API_MEMBERS) {
      const implementation = api[member] as unknown as Record<string, unknown>;
      assert.deepEqual(Object.keys(implementation).sort(), [...API_METHODS[member]].sort(), member);
      for (const name of Object.keys(implementation)) {
        assert.equal(typeof implementation[name], "function", `${member}.${name}`);
        seen.set(name, [...(seen.get(name) ?? []), member]);
        total += 1;
      }
    }
    assert.equal(API_MEMBERS.length, 13);
    assert.equal(total, API_METHOD_COUNT);
    assert.equal(total, 145);
    // Two names are deliberately shared by a student and a staff member (the same page of the site, two roles).
    const shared = [...seen].filter(([, members]) => members.length > 1).map(([name, members]) => `${name}: ${members.join(", ")}`);
    assert.deepEqual(shared.sort(), ["downloadHomeworkPdf: studentWork, teacherStudents", "getSchedule: studentStudy, planner"]);
  });

  it("never resolves synchronously and applies the deterministic latency", async () => {
    assert.deepEqual([1, 2, 3, 4].map((call) => latencyFor(call, { minMs: 200, maxMs: 600 })), [337, 474, 210, 347]);
    assert.equal(latencyFor(7, { minMs: 0, maxMs: 0 }), 0);
    for (let call = 0; call < 500; call += 1) {
      const delay = latencyFor(call, { minMs: 200, maxMs: 600 });
      assert.ok(delay >= 200 && delay <= 600);
    }

    const fast = createTestMock();
    let resolved = false;
    const pending = fast.api.shell.getMeta().then(() => { resolved = true; });
    assert.equal(resolved, false);
    await pending;

    // With the default range the first call takes 337 ms of mock time.
    const slow = createTestMock({ latency: { minMs: 200, maxMs: 600 } });
    await slow.api.ready();
    let done = false;
    const call = slow.api.shell.getMeta().then(() => { done = true; });
    await settle();
    slow.clock.advance(336);
    await settle();
    assert.equal(done, false);
    slow.clock.advance(1);
    await call;
    assert.equal(done, true);
  });
});

describe("shell: meta, sign-in, session", () => {
  it("serves the public meta without a session", async () => {
    const { api } = createTestMock();
    const meta = await api.shell.getMeta();
    assert.deepEqual(meta, { serverNow: TEST_T0, timeZone: "Europe/Moscow", locales: ["ru", "en"], loginHelpContact: "@shbz_teacher", limits: META_LIMITS });
  });

  it("signs in with a normalised login and returns an opaque token with a 30-day session", async () => {
    const mock = createTestMock();
    const result = await mock.api.shell.login({ login: "  Ilya@Example.COM ", password: "student123" });
    assert.match(result.token, /^[0-9a-f]{64}$/);
    assert.equal(result.expiresAt, new Date(T0 + 30 * DAY_MS).toISOString());
    assert.deepEqual(result.user, { id: "usr_ilya", name: "Илья Смирнов", email: "ilya@example.com", role: "STUDENT", createdAt: mock.store.users.get("usr_ilya")!.createdAt });
    assert.equal("password" in result.user, false);

    // The client does not switch the token by itself.
    assert.equal(mock.api.getSessionToken(), null);
    await rejects(mock.api.shell.getMe(), "sessionExpired", 401);
    mock.api.setSessionToken(result.token);
    assert.deepEqual(await mock.api.shell.getMe(), { user: result.user, sessionExpiresAt: result.expiresAt, legal: result.legal });
    // A student accepts no rules of the platform.
    assert.deepEqual(result.legal, { gate: "ok", termsAcceptedAt: null });

    const journal = mock.store.auditLogs.filter((row) => row.action === "auth.login" && row.createdAt === TEST_T0);
    assert.equal(journal.length, 1);
    assert.equal(journal[0]!.actorId, "usr_ilya");
    assert.equal(journal[0]!.outcome, "ok");

    // Every demo account signs in with its documented password.
    for (const [login, password] of [["teacher@example.com", "teacher123"], ["maria@example.com", "student123"], ["dev@example.com", "developer123"]] as const) {
      assert.equal((await mock.api.shell.login({ login, password })).user.email, login);
    }
  });

  it("lets every demo persona sign in with the listed password", async () => {
    const mock = createTestMock();
    assert.equal(DEMO_PERSONAS.length, 20);
    for (const persona of DEMO_PERSONAS) {
      if (persona.role === null) {
        await rejects(mock.api.shell.login({ login: persona.login, password: persona.password }), "rateLimited", 429);
        continue;
      }
      const { user, passwordWeak } = await mock.api.shell.login({ login: persona.login, password: persona.password });
      assert.deepEqual([user.role, user.name], [persona.role, persona.name], persona.login);
      // One persona shows the request to change a password made from the name (95-sync-shell §2.3).
      assert.equal(passwordWeak, persona.login === "lev@example.com" ? true : undefined, persona.login);
    }
  });

  it("refuses empty input and wrong credentials with the site's texts", async () => {
    const mock = createTestMock();
    const empty = await rejects(mock.api.shell.login({ login: "   ", password: "x" }), "empty", 400);
    assert.equal(empty.message, "Введите логин и пароль.");
    await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "" }), "empty", 400);
    await rejects(mock.api.shell.login({ login: "a".repeat(255), password: "student123" }), "empty", 400);
    // Validation consumes no limiter slot.
    assert.equal(mock.store.limiterBuckets.size, 0);

    const wrong = await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "Student123" }), "invalidCredentials", 401);
    assert.equal(wrong.message, "Неверный логин или пароль.");
    assert.equal(isSessionExpired(wrong), false);
    // An unknown login gets the same answer (no account enumeration).
    const unknown = await rejects(mock.api.shell.login({ login: "nobody@example.com", password: "student123" }), "invalidCredentials", 401);
    assert.equal(unknown.message, wrong.message);

    const failed = mock.store.auditLogs.filter((row) => row.createdAt === TEST_T0 && row.outcome === "failed");
    assert.equal(failed.length, 2);
    assert.equal(failed[0]!.summary, "Неудачный вход: ilya@example.com");
    // A login that is nobody's may be a password typed into the wrong field: masked in the journal.
    assert.equal(failed[1]!.summary, "Неудачный вход: no…");
    assert.deepEqual([failed[1]!.meta?.login, failed[1]!.meta?.reason], ["no…", "invalid_credentials"]);
    assert.equal(JSON.stringify(failed).includes("nobody"), false);
    assert.equal(mock.store.sessions.size, 0);

    mock.setLocale("en");
    assert.equal((await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "nope" }), "invalidCredentials", 401)).message, "Wrong login or password.");
  });

  it("expires a session 30 days after the last visit and signs out only the session that logs out", async () => {
    const mock = createTestMock();
    const first = await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    mock.clock.advance(DAY_MS + 1);
    const second = await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    assert.notEqual(first.token, second.token);
    assert.equal(mock.store.sessions.by("userId", "usr_ilya").length, 2);

    // Unknown token.
    mock.api.setSessionToken("f".repeat(64));
    await rejects(mock.api.shell.getMe(), "sessionExpired", 401);

    // Logout deletes this one session; the other device stays signed in.
    mock.api.setSessionToken(second.token);
    await mock.api.shell.logout();
    const expired = await rejects(mock.api.shell.getMe(), "sessionExpired", 401);
    assert.equal(expired.message, "Сессия истекла. Войдите заново.");
    mock.api.setSessionToken(first.token);
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_ilya");
    assert.equal(mock.store.auditLogs.filter((row) => row.action === "auth.logout" && row.actorId === "usr_ilya").length, 1);

    // The visit of a day later has extended it (owner 22.12.2026) — the term runs from there, without a day more.
    const extended = new Date(T0 + 31 * DAY_MS + 1).toISOString();
    assert.equal(mock.store.sessions.findUnique("token", first.token)!.expiresAt, extended);
    mock.clock.set(T0 + 31 * DAY_MS + 1);
    await rejects(mock.api.shell.getMe(), "sessionExpired", 401);
    assert.equal(mock.store.sessions.findUnique("token", first.token), undefined);
  });

  it("slides the term at most once a day, whatever call it is, and keeps the token", async () => {
    const mock = createTestMock();
    const { token, expiresAt } = await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    mock.api.setSessionToken(token);
    const stored = () => mock.store.sessions.findUnique("token", token)!.expiresAt;
    mock.clock.advance(DAY_MS - 1);
    assert.equal((await mock.api.shell.getMe()).sessionExpiresAt, expiresAt);
    // More than a day since the last extension: any authenticated call moves it to now + 30 days.
    mock.clock.advance(2);
    await mock.api.shell.getStreak();
    assert.equal(stored(), new Date(T0 + 31 * DAY_MS + 1).toISOString());
    mock.clock.advance(HOUR_MS);
    await mock.api.shell.getStreak();
    assert.equal(stored(), new Date(T0 + 31 * DAY_MS + 1).toISOString());
    // A user who opens the app every two weeks never signs in again.
    for (let visit = 0; visit < 6; visit += 1) {
      mock.clock.advance(14 * DAY_MS);
      assert.equal((await mock.api.shell.getMe()).user.id, "usr_ilya");
    }
  });

  it("keeps 20 sessions of a user: a new sign-in closes the longest unused one and his own expired ones", async () => {
    const mock = createTestMock();
    const tokens: string[] = [];
    for (let device = 0; device < 20; device += 1) {
      tokens.push((await mock.api.shell.login({ login: "ilya@example.com", password: "student123" })).token);
      mock.clock.advance(HOUR_MS);
    }
    // The first device is used again a day later: its term is the newest now.
    mock.clock.advance(DAY_MS);
    mock.api.setSessionToken(tokens[0]!);
    await mock.api.shell.getMe();
    const newest = (await mock.api.shell.login({ login: "ilya@example.com", password: "student123" })).token;
    const alive = new Set(mock.store.sessions.by("userId", "usr_ilya").map((session) => session.token));
    assert.equal(alive.size, 20);
    assert.deepEqual([alive.has(tokens[0]!), alive.has(tokens[1]!), alive.has(tokens[2]!), alive.has(newest)], [true, false, true, true]);

    // Somebody else's sign-in deletes nobody's expired sessions; the own sign-in deletes the own ones.
    mock.clock.advance(40 * DAY_MS);
    await mock.api.shell.login({ login: "maria@example.com", password: "student123" });
    assert.equal(mock.store.sessions.by("userId", "usr_ilya").length, 20);
    await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    assert.equal(mock.store.sessions.by("userId", "usr_ilya").length, 1);
  });

  it("answers 403 (not 401) for a wrong role and keeps the session", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    const error = await rejects(mock.api.shell.getStreak(), "unauthorized", 403);
    assert.equal(error.message, "Нет доступа.");
    assert.equal((await mock.api.shell.getMe()).user.role, "TEACHER");
    mock.signOut();
    await rejects(mock.api.shell.getStreak(), "sessionExpired", 401);
  });
});

describe("shell: login rate limits (90-addendum-6 §7)", () => {
  it("refuses the 9th attempt for one login within 10 minutes, also with the correct password", async () => {
    const mock = createTestMock();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "wrong" }), "invalidCredentials", 401);
      mock.clock.advance(10_000);
    }
    // 9th attempt at t1 + 80 s: the oldest hit leaves the window in 520 s → "in 9 minutes".
    const refused = await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "student123" }), "rateLimited", 429);
    assert.equal(refused.retryAfterSeconds, 520);
    assert.deepEqual(refused.params, { minutes: 9 });
    assert.equal(refused.message, "Слишком много попыток входа. Попробуйте снова через 9 минут.");

    // Eight journal rows for the wrong passwords, none for the refused attempt, no session.
    assert.equal(mock.store.auditLogs.filter((row) => row.action === "auth.login" && row.outcome === "failed" && row.createdAt >= TEST_T0).length, 8);
    assert.equal(mock.store.sessions.size, 0);
    // Another login from the same device is not affected.
    assert.equal((await mock.api.shell.login({ login: "maria@example.com", password: "student123" })).user.id, "usr_maria");

    // login.unlock: one slot frees 10 minutes after the first attempt; success clears the per-login buckets.
    mock.clock.set(T0 + 10 * MINUTE_MS);
    const ok = await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    assert.equal(ok.user.id, "usr_ilya");
    assert.equal(mock.store.limiterBuckets.get("login:ip-login|mock-device:ilya@example.com"), undefined);
    for (const scope of ["login:login", "login:login-day"]) assert.equal(mock.store.limiterBuckets.get(`${scope}|ilya@example.com`), undefined, scope);
    assert.equal(mock.store.limiterBuckets.get("login:address-day|mock-device|ilya@example.com"), undefined);
    // The address remembers what was not a correct sign-in: seven wrong passwords (the first is out of the window) and
    // the refused attempt; both correct ones gave their hit back.
    assert.equal(mock.store.limiterBuckets.get("login:ip|mock-device")!.stamps.length, 8);
  });

  it("counts failures only: a class of correct sign-ins never locks the address, 60 failures do (95-sync-shell §2.2)", async () => {
    const mock = createTestMock();
    for (let attempt = 0; attempt < 100; attempt += 1) {
      await mock.api.shell.login({ login: attempt % 2 ? "maria@example.com" : "ilya@example.com", password: "student123" });
      mock.clock.advance(20_000);
    }
    assert.equal(mock.store.limiterBuckets.get("login:ip|mock-device"), undefined);

    for (let attempt = 0; attempt < 60; attempt += 1) {
      await rejects(mock.api.shell.login({ login: `nobody${attempt}@example.com`, password: "wrong" }), "invalidCredentials", 401);
    }
    const locked = await rejects(mock.api.shell.login({ login: "polina@example.com", password: "student123" }), "rateLimited", 429);
    assert.equal(locked.retryAfterSeconds, 600);
    mock.clock.advance(10 * MINUTE_MS);
    assert.equal((await mock.api.shell.login({ login: "polina@example.com", password: "student123" })).user.id, "usr_polina");
  });

  it("holds slow guessing by the day: 40 failures from the device, 400 for the login; the minutes shown stay ≤ 60", async () => {
    const mock = createTestMock();
    const login = (password: string) => mock.api.shell.login({ login: "maria@example.com", password });
    for (let failure = 0; failure < 40; failure += 1) {
      await rejects(login("wrong"), "invalidCredentials", 401);
      mock.clock.advance(5 * MINUTE_MS);
    }
    const day = await rejects(login("student123"), "rateLimited", 429);
    // 12:00 + 200 min = 15:20 Moscow; the day ends at 00:00 UTC (03:00 Moscow).
    assert.equal(day.retryAfterSeconds, (11 * 60 + 40) * 60);
    assert.deepEqual(day.params, { minutes: 60 });

    // A new password set by the teacher forgets the failures of the login, but not the count of this address …
    await mock.signIn("teacher@example.com");
    await mock.api.teacherStudents.resetStudentPassword("usr_maria", "Novyi-parol-472x");
    for (const scope of ["login:login", "login:login-day"]) assert.equal(mock.store.limiterBuckets.get(`${scope}|maria@example.com`), undefined, scope);
    await rejects(login("Novyi-parol-472x"), "rateLimited", 429);
    // … which ends with the day.
    mock.clock.advance((11 * 60 + 40) * MINUTE_MS);
    assert.equal((await login("Novyi-parol-472x")).user.id, "usr_maria");

    mock.api.controls.exhaust("login:login-day", "maria@example.com");
    await rejects(login("Novyi-parol-472x"), "rateLimited", 429);
  });

  it("past 20 sign-ins into one account in 10 minutes a success stops clearing the counters", async () => {
    const mock = createTestMock();
    const login = (password: string) => mock.api.shell.login({ login: "ilya@example.com", password });
    for (let attempt = 0; attempt < 20; attempt += 1) await login("student123");
    await rejects(login("wrong"), "invalidCredentials", 401);
    await login("student123");
    assert.equal(mock.store.limiterBuckets.get("login:ip-login|mock-device:ilya@example.com")!.stamps.length, 2);
    assert.equal(mock.store.limiterBuckets.get("login:login|ilya@example.com")!.hits, 2);
  });

  it("asks to change a password made from the name or the login, never one of the shared demo passwords (§2.3)", async () => {
    const mock = createTestMock();
    assert.equal("passwordWeak" in (await mock.api.shell.login({ login: "teacher@example.com", password: "teacher123" })), false);
    mock.store.users.update("usr_ilya", { password: "ilya-2026" });
    assert.equal((await mock.api.shell.login({ login: "ilya@example.com", password: "ilya-2026" })).passwordWeak, true);
    mock.store.users.update("usr_ilya", { password: "Gorod-zima-81" });
    assert.equal("passwordWeak" in (await mock.api.shell.login({ login: "ilya@example.com", password: "Gorod-zima-81" })), false);
  });

  it("always refuses the pinned pseudo-login, in the request language", async () => {
    const mock = createTestMock();
    const ru = await rejects(mock.api.shell.login({ login: "locked@example.com", password: "anything1" }), "rateLimited", 429);
    assert.equal(ru.retryAfterSeconds, 420);
    assert.equal(ru.message, "Слишком много попыток входа. Попробуйте снова через 7 минут.");
    mock.clock.advance(HOUR_MS);
    mock.setLocale("en");
    const en = await rejects(mock.api.shell.login({ login: "LOCKED@example.com", password: "anything1" }), "rateLimited", 429);
    assert.equal(en.message, "Too many sign-in attempts. Try again in 7 minutes.");
    // The pin survives "clear limiters".
    mock.api.controls.clearLimiters();
    await rejects(mock.api.shell.login({ login: "locked@example.com", password: "anything1" }), "rateLimited", 429);
  });

  it("locks the whole device and one login in its fixed window through the controls", async () => {
    const mock = createTestMock();
    mock.api.controls.exhaust("login:ip", "mock-device");
    const device = await rejects(mock.api.shell.login({ login: "maria@example.com", password: "student123" }), "rateLimited", 429);
    assert.equal(device.retryAfterSeconds, 600);
    assert.deepEqual(device.params, { minutes: 10 });
    mock.api.controls.clearLimiters();

    mock.api.controls.exhaust("login:login", "maria@example.com");
    // The fixed window is aligned to the epoch: 12:00 → the window ends at 12:15.
    const perLogin = await rejects(mock.api.shell.login({ login: "maria@example.com", password: "student123" }), "rateLimited", 429);
    assert.equal(perLogin.retryAfterSeconds, 900);
    assert.equal((await mock.api.shell.login({ login: "ilya@example.com", password: "student123" })).user.id, "usr_ilya");
    mock.clock.advance(15 * MINUTE_MS);
    assert.equal((await mock.api.shell.login({ login: "maria@example.com", password: "student123" })).user.id, "usr_maria");
  });

  it("journals a blocked sign-in once per 10 minutes per address or login, the repeats as a count (93-sync-shell §2.10)", async () => {
    const mock = createTestMock();
    // The fixtures seed a journal row of this kind before the test clock starts: count only this test's rows.
    const blocked = () =>
      mock.store.auditLogs.filter((row) => row.action === "auth.login_blocked" && Date.parse(row.createdAt) >= Date.parse(TEST_T0));

    // The per-login address limit (8 in 10 minutes): the 9th, 10th and 11th attempts are refused.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "wrong" }), "invalidCredentials", 401);
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "wrong" }), "rateLimited", 429);
    }
    assert.equal(blocked().length, 1);
    const [first] = blocked();
    assert.equal(first!.category, "AUTH");
    assert.equal(first!.outcome, "failed");
    assert.deepEqual([first!.actorId, first!.actorName, first!.actorRole], [null, null, null]);
    assert.equal(first!.summary, "Вход заблокирован: слишком много попыток для ilya@example.com, ещё 10 мин");
    assert.deepEqual(first!.meta, {
      login: "ilya@example.com",
      limit: "address",
      suppressed: 0,
      i18n: { key: "auth.login.blocked", params: { login: "ilya@example.com", minutes: 10 } },
    });

    // The account limit has its own key; the address key stays throttled for another login of the device.
    mock.api.controls.exhaust("login:login", "maria@example.com");
    await rejects(mock.api.shell.login({ login: "maria@example.com", password: "student123" }), "rateLimited", 429);
    assert.equal(blocked().length, 2);
    assert.deepEqual(blocked()[1]!.meta, {
      login: "maria@example.com",
      limit: "account",
      suppressed: 0,
      i18n: { key: "auth.login.blocked", params: { login: "maria@example.com", minutes: 15 } },
    });

    // Ten minutes later the address key writes again and carries the two swallowed repeats.
    mock.clock.advance(10 * MINUTE_MS);
    mock.api.controls.exhaust("login:ip", "mock-device");
    await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "student123" }), "rateLimited", 429);
    assert.equal(blocked().length, 3);
    assert.equal(blocked()[2]!.meta?.suppressed, 2);
    assert.equal(blocked()[2]!.meta?.limit, "address");
  });

  it("maps a limiter-store failure to 503 database", async () => {
    const mock = createTestMock();
    mock.api.controls.set("forceNextError", { method: "shell.login", error: "serviceUnavailable", times: 1 });
    const error = await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "student123" }), "database", 503);
    assert.match(error.message, /^Не удалось войти/);
    assert.equal(mock.api.controls.get().forceNextError, null);
    assert.equal((await mock.api.shell.login({ login: "ilya@example.com", password: "student123" })).user.id, "usr_ilya");
  });
});

describe("shell: profile and password", () => {
  it("updates the display name with the site's normalisation", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const { user } = await mock.api.shell.updateProfile({ name: "  Илья \n  Сергеевич\tСмирнов " });
    assert.equal(user.name, "Илья Сергеевич Смирнов");
    assert.equal((await mock.api.shell.getMe()).user.name, "Илья Сергеевич Смирнов");
    assert.equal(mock.store.users.get("usr_ilya")!.updatedAt, TEST_T0);

    assert.equal((await rejects(mock.api.shell.updateProfile({ name: "   " }), "infoInvalid", 400)).message, "Укажите имя для профиля.");
    await rejects(mock.api.shell.updateProfile({ name: "я".repeat(121) }), "infoInvalid", 400);
    assert.equal((await mock.api.shell.getMe()).user.name, "Илья Сергеевич Смирнов");
    mock.signOut();
    await rejects(mock.api.shell.updateProfile({ name: "Имя" }), "sessionExpired", 401);
  });

  it("lets no student take the name of a teacher or the developer, whatever the spelling (95-sync-shell §2.4)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const rename = (name: string) => mock.api.shell.updateProfile({ name });
    const anna = mock.store.users.get("usr_anna")!.name;
    const reversed = anna.split(" ").reverse().join(" ");
    // Another case, the surname first, Latin letters that look the same, a zero-width space inside.
    for (const name of [anna, anna.toUpperCase(), reversed, anna.replace(/а/g, "a"), `${anna.slice(0, 2)}\u200b${anna.slice(2)}`]) {
      const refused = await rejects(rename(name), "infoNameTaken", 409);
      assert.equal(refused.message, "Так зовут учителя школы. Напиши своё имя.", name);
    }
    await rejects(rename(mock.store.users.get("usr_dev")!.name), "infoNameTaken", 409);
    assert.equal(mock.store.users.get("usr_ilya")!.name, "Илья Смирнов");

    // Another student's name is his own business, and so is his own one when a teacher with it came later.
    await rename("Полина Волкова");
    mock.store.users.update("usr_ilya", { name: anna });
    assert.equal((await rename(anna.toUpperCase())).user.name, anna.toUpperCase());

    // The rule is about students: a teacher may be the namesake of a colleague.
    await mock.signIn("teacher2@example.com");
    assert.equal((await rename(anna)).user.name, anna);
  });

  it("journals a changed name and refuses the 11th change in ten minutes (95-sync-shell §2.4)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const rows = () => mock.store.auditLogs.filter((row) => row.action === "profile.name_change" && row.actorId === "usr_ilya");
    // A refused name does not use the limit up.
    await rejects(mock.api.shell.updateProfile({ name: " " }), "infoInvalid", 400);
    // The same name again is no change: no row, but it counts.
    await mock.api.shell.updateProfile({ name: "Илья  Смирнов" });
    assert.equal(rows().length, 0);
    await mock.api.shell.updateProfile({ name: "Илья Сергеевич Смирнов" });
    assert.deepEqual(
      rows().map((row) => [row.category, row.outcome, row.actorName, row.targetType, row.targetId, row.targetLabel, row.summary]),
      [["DATA", "ok", "Илья Смирнов", "User", "usr_ilya", "Илья Сергеевич Смирнов", "Имя изменено в профиле: «Илья Смирнов» → «Илья Сергеевич Смирнов»"]],
    );

    for (let change = 2; change < 10; change += 1) await mock.api.shell.updateProfile({ name: `Илья ${"я".repeat(change)}` });
    mock.clock.advance(4 * MINUTE_MS);
    const refused = await rejects(mock.api.shell.updateProfile({ name: "Илья Смирнов" }), "rateLimited", 429);
    assert.equal(refused.message, "Имя меняли слишком часто. Снова можно через 10 минут.");
    assert.equal(refused.retryAfterSeconds, 6 * 60);
    mock.clock.advance(6 * MINUTE_MS);
    assert.equal((await mock.api.shell.updateProfile({ name: "Илья Смирнов" })).user.name, "Илья Смирнов");
  });

  it("refuses a new password made from the person's own name or login (95-sync-shell §2.3)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const change = (password: string) => mock.api.shell.changePassword({ currentPassword: "student123", newPassword: password, confirmPassword: password });
    for (const password of ["Smirnov-472", "смирнов2026", "ilya@example.com1"]) {
      assert.deepEqual((await rejects(change(password), "passwordInvalid", 400)).details, { problem: "common" }, password);
    }
    assert.equal(mock.store.limiterBuckets.get("profile:password-update|usr_ilya"), undefined);
    // Somebody else's surname is not his.
    await change("Volkova-4725");
    assert.equal(mock.store.users.get("usr_ilya")!.password, "Volkova-4725");
  });

  it("validates a password change in the site's order", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const change = (currentPassword: string, newPassword: string, confirmPassword = newPassword) =>
      mock.api.shell.changePassword({ currentPassword, newPassword, confirmPassword });

    const short = await rejects(change("student123", "abc1"), "passwordInvalid", 400);
    assert.deepEqual(short.details, { problem: "tooShort" });
    assert.match(short.message, /^Новый пароль: минимум 8 символов/);
    assert.deepEqual((await rejects(change("student123", "abcdefghij"), "passwordInvalid", 400)).details, { problem: "noDigit" });
    assert.deepEqual((await rejects(change("student123", "password123"), "passwordInvalid", 400)).details, { problem: "common" });
    await rejects(change("", "newpass123"), "passwordInvalid", 400);
    assert.equal((await rejects(change("student123", "newpass123", "newpass124"), "passwordMismatch", 400)).message, "Новый пароль и подтверждение не совпадают.");
    // None of the above consumed a slot of the limiter.
    assert.equal(mock.store.limiterBuckets.get("profile:password-update|usr_ilya"), undefined);

    assert.equal((await rejects(change("wrong-current", "newpass123"), "passwordCurrent", 403)).message, "Текущий пароль указан неверно.");
    assert.equal(mock.store.limiterBuckets.get("profile:password-update|usr_ilya")!.hits, 1);
    assert.equal(mock.store.users.get("usr_ilya")!.password, "student123");
  });

  it("rotates the session: every other device is signed out, the returned token works", async () => {
    const mock = createTestMock();
    const other = await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    const current = await mock.api.shell.login({ login: "ilya@example.com", password: "student123" });
    mock.api.setSessionToken(current.token);

    mock.clock.advance(HOUR_MS);
    const rotated = await mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass123" });
    assert.notEqual(rotated.token, current.token);
    assert.equal(rotated.expiresAt, new Date(T0 + HOUR_MS + 30 * DAY_MS).toISOString());
    assert.deepEqual(mock.store.sessions.by("userId", "usr_ilya").map((session) => session.token), [rotated.token]);

    // The old token of this device and the other device are both gone.
    await rejects(mock.api.shell.getMe(), "sessionExpired", 401);
    mock.api.setSessionToken(other.token);
    await rejects(mock.api.shell.getMe(), "sessionExpired", 401);
    mock.api.setSessionToken(rotated.token);
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_ilya");

    await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "student123" }), "invalidCredentials", 401);
    assert.equal((await mock.api.shell.login({ login: "ilya@example.com", password: "newpass123" })).user.id, "usr_ilya");
  });

  it("journals a rejected current password and a change on the user himself (93-sync-developer §3.3.5)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const rows = () => mock.store.auditLogs.filter((row) => row.action === "profile.password_change");
    // Validation refusals are not journalled.
    await rejects(mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass124" }), "passwordMismatch", 400);
    assert.equal(rows().length, 0);

    await rejects(mock.api.shell.changePassword({ currentPassword: "wrong", newPassword: "newpass123", confirmPassword: "newpass123" }), "passwordCurrent", 403);
    await mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass123" });
    assert.deepEqual(
      rows().map((row) => [row.category, row.outcome, row.actorId, row.actorRole, row.targetType, row.targetId, row.summary]),
      [
        ["AUTH", "failed", "usr_ilya", "STUDENT", "User", "usr_ilya", "Смена пароля отклонена: неверный текущий пароль"],
        ["AUTH", "ok", "usr_ilya", "STUDENT", "User", "usr_ilya", "Пароль изменён в профиле"],
      ],
    );
  });

  it("refuses the 6th validated attempt of a 15-minute window, successful changes included", async () => {
    const mock = createTestMock({ start: T0 + 4 * MINUTE_MS });
    await mock.signIn("maria@example.com");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await rejects(mock.api.shell.changePassword({ currentPassword: "wrong", newPassword: "newpass123", confirmPassword: "newpass123" }), "passwordCurrent", 403);
    }
    const refused = await rejects(mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass123" }), "rateLimited", 429);
    assert.equal(refused.message, "Слишком много попыток сменить пароль. Подождите 15 минут и попробуйте снова.");
    // 12:04 → the window ends at 12:15.
    assert.equal(refused.retryAfterSeconds, 11 * 60);
    assert.equal(mock.store.users.get("usr_maria")!.password, "student123");
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_maria");

    mock.clock.advance(11 * MINUTE_MS);
    const rotated = await mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass123" });
    assert.equal(mock.store.users.get("usr_maria")!.password, "newpass123");
    assert.match(rotated.token, /^[0-9a-f]{64}$/);
  });

  it("never lets the pinned account change its password", async () => {
    const mock = createTestMock();
    await mock.signIn("egor@example.com");
    const refused = await rejects(mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass123" }), "rateLimited", 429);
    assert.equal(refused.retryAfterSeconds, 900);
    mock.clock.advance(20 * MINUTE_MS);
    await rejects(mock.api.shell.changePassword({ currentPassword: "student123", newPassword: "newpass123", confirmPassword: "newpass123" }), "rateLimited", 429);
    assert.equal(mock.store.users.get("usr_egor")!.password, "student123");
  });
});

describe("shell: notifications", () => {
  it("lists the newest 20 with the unread count, rendered for the request language", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const ru = await mock.api.shell.listNotifications();
    // Counted from the store, so a fixture row added for another rule does not break the list rule.
    const stored = mock.store.notifications.by("userId", "usr_ilya");
    assert.ok(stored.length > 0 && stored.length <= 20);
    assert.equal(ru.notifications.length, stored.length);
    assert.equal(ru.unreadCount, stored.filter((row) => row.readAt === null).length);
    assert.ok(ru.unreadCount > 0);
    assert.deepEqual(ru.notifications.map((item) => item.createdAt), [...ru.notifications.map((item) => item.createdAt)].sort().reverse());

    const isLogHomework = (item: { type: string; params: Record<string, unknown> | null }) =>
      item.type === "homework-assigned" && item.params?.topic === "Логарифмические уравнения";
    const assigned = ru.notifications.find(isLogHomework)!;
    assert.equal(assigned.title, "Учитель выдал ДЗ по теме «Логарифмические уравнения»");
    assert.equal(assigned.body, "Номера 010203, 010204, 010209 · срок 26 ноября в 20:00");
    // A homework notice opens its card (93-sync-shell §2.2); a row from older fixtures still opens the list.
    const card = /^\/student\/homeworks\/([^/?#]+)$/.exec(assigned.href ?? "");
    assert.deepEqual(assigned.target, card ? { screen: "student.homework", assignmentId: card[1] } : { screen: "student.homeworks" });
    assert.equal(assigned.readAt, null);
    const checked = ru.notifications.find((item) => item.href === "/student/homeworks/hw_ilya_uncertain")!;
    assert.deepEqual(checked.target, { screen: "student.homework", assignmentId: "hw_ilya_uncertain" });
    assert.equal(checked.body, "Автопроверка: верно — 3, перерешать — 0, нужна ручная проверка — 1. Обновлено статусов: 2.");
    const broadcast = ru.notifications.find((item) => item.type === "broadcast")!;
    assert.deepEqual([broadcast.target, broadcast.params, broadcast.href], [null, null, null]);
    // The sync types (91-sync-shell §2.3): an AI edit of an assigned homework opens that homework; a cancelled
    // open lesson opens the schedule.
    const edited = ru.notifications.find((item) => item.type === "homework-assigned" && item.params?.variant === "edited")!;
    assert.equal(edited.title, "Учитель изменил ДЗ по темам: Квадратные функции, Производная и исследование функций");
    // With the codes of the numbers when the row carries them, else the counts (the exact texts: the test below).
    assert.match(edited.body ?? "", /^(Добавлен|Добавлено).* · срок 21 ноября в 20:00$/);
    assert.deepEqual(edited.target, { screen: "student.homework", assignmentId: "hw_ilya_multi" });
    const cancelled = ru.notifications.find((item) => item.type === "lesson-cancelled")!;
    assert.match(cancelled.title, /^Занятие «Математика, [а-я]+ 18:00» отменено$/);
    assert.deepEqual(cancelled.target, { screen: "student.deadlines" });
    assert.equal(cancelled.readAt, null);

    mock.setLocale("en");
    const en = await mock.api.shell.listNotifications();
    assert.equal(en.notifications.find(isLogHomework)!.title, "Your teacher assigned homework on “Логарифмические уравнения”");
    // A legacy row without params: the title is translated, the body stays as stored.
    const legacy = en.notifications.find((item) => item.params === null && item.type === "homework-checked")!;
    assert.equal(legacy.title, "Your AI check result is ready");
    assert.equal(legacy.body, "Автопроверка: часть номеров нужно перерешать.");
    // A broadcast is free text of the developer: shown as stored in any language.
    assert.equal(en.notifications.find((item) => item.type === "broadcast")!.title, "Каникулы: занятий 4 ноября не будет");

    // The cap of 20 and the empty list.
    await mock.signIn("maria@example.com");
    const maria = await mock.api.shell.listNotifications();
    assert.equal(maria.notifications.length, 20);
    assert.equal(maria.unreadCount, 0);
    await mock.signIn("timur@example.com");
    assert.deepEqual(await mock.api.shell.listNotifications(), { notifications: [], unreadCount: 0 });
  });

  it("renders the lesson notices and an edit with codes for the reader, and links them (93-sync-shell §2.1, §2.2)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    // Thursday 19 November, 18:00 on the device clock, whatever the machine's zone.
    const startsAt = parseLocalDateTimeInput("2026-11-19T18:00", DEVICE_ZONE)!.toISOString();
    const create = (type: string, href: string, params: Record<string, string | number | boolean | null>) =>
      mock.ctx.notify.create({ userId: "usr_ilya", type, href, params })!.id;
    // The stored snapshot of an auto-titled lesson is stale on purpose: the reader's title is rebuilt.
    const auto = { title: "Математика, суббота 22:00", autoTitle: true, subject: "MATH", startsAt };
    const ids = {
      scheduled: create("lesson-scheduled", "/student/deadlines", auto),
      moved: create("lesson-scheduled", "/student/deadlines", { ...auto, variant: "moved" }),
      own: create("lesson-scheduled", "/student/deadlines", { title: "Пробник ЕГЭ", startsAt }),
      approved: create("lesson-join-decided", "/student/lesson", { ...auto, decision: "approve" }),
      declined: create("lesson-join-decided", "/student/deadlines", { ...auto, decision: "decline" }),
      codes: create("homework-assigned", "/student/homeworks/hw_ilya_multi", {
        variant: "edited", topic: "Квадратные функции", topicCount: 1, added: 2, removed: 1,
        addedNumbers: "204, 205", removedNumbers: "207", deadlineAt: null,
      }),
      counts: create("homework-assigned", "/student/homeworks/hw_ilya_multi", {
        variant: "edited", topic: "Квадратные функции", topicCount: 1, added: 0, removed: 2, deadlineAt: startsAt,
      }),
    };
    const read = async () => {
      const list = await mock.api.shell.listNotifications();
      const byId = new Map(list.notifications.map((item) => [item.id, item] as const));
      return (id: string) => {
        const item = byId.get(id);
        assert.ok(item, id);
        return [item.title, item.body];
      };
    };

    const ru = await read();
    assert.deepEqual(ru(ids.scheduled), ["Назначено занятие: Математика, четверг 18:00", "Когда: четверг, 19 ноября в 18:00. Подробности — в расписании."]);
    assert.deepEqual(ru(ids.moved), ["Занятие «Математика, четверг 18:00» перенесено", "Новое время: четверг, 19 ноября в 18:00."]);
    // A teacher's own title is shown as stored.
    assert.deepEqual(ru(ids.own), ["Назначено занятие: Пробник ЕГЭ", "Когда: четверг, 19 ноября в 18:00. Подробности — в расписании."]);
    assert.deepEqual(ru(ids.declined), ["На занятие «Математика, четверг 18:00» пустить не получилось", "Выбери другое занятие в расписании."]);
    // An edit names the numbers; an old row without codes keeps the counts, and a zero part is never written.
    assert.deepEqual(ru(ids.codes), ["Учитель изменил ДЗ по теме «Квадратные функции»", "Добавлены № 204, 205 · убран № 207"]);
    assert.deepEqual(ru(ids.counts), ["Учитель изменил ДЗ по теме «Квадратные функции»", "Убрано номеров: 2 · срок 19 ноября в 18:00"]);

    mock.setLocale("en");
    const en = await read();
    assert.deepEqual(en(ids.scheduled), ["Lesson scheduled: Maths, Thursday 18:00", "When: Thursday 19 November at 18:00. See the schedule for details."]);
    assert.deepEqual(en(ids.moved), ["The lesson “Maths, Thursday 18:00” was rescheduled", "New time: Thursday 19 November at 18:00."]);
    assert.deepEqual(en(ids.own)[0], "Lesson scheduled: Пробник ЕГЭ");
    assert.deepEqual(en(ids.approved), ["You were let into the lesson “Maths, Thursday 18:00”", "Your problems are on the Lesson tab."]);
    assert.deepEqual(en(ids.codes)[1], "Added Nos. 204, 205 · removed No. 207");

    // Links: an approval opens the lesson tab, the other lesson notices the schedule, an edit its homework.
    const items = new Map((await mock.api.shell.listNotifications()).notifications.map((item) => [item.id, item] as const));
    assert.deepEqual(items.get(ids.approved)!.target, { screen: "student.lesson" });
    assert.deepEqual(items.get(ids.declined)!.target, { screen: "student.deadlines" });
    assert.deepEqual(items.get(ids.scheduled)!.target, { screen: "student.deadlines" });
    assert.deepEqual(items.get(ids.codes)!.target, { screen: "student.homework", assignmentId: "hw_ilya_multi" });
    // The stored row is the Russian snapshot of the school's zone; the params travel unchanged.
    assert.equal(mock.store.notifications.get(ids.approved)!.body, "Задания — на вкладке «Занятие».");
    assert.equal(items.get(ids.approved)!.params?.decision, "approve");
  });

  it("marks one or all read; an unknown or foreign id is a no-op", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const before = await mock.api.shell.listNotifications();
    const unread = before.notifications.filter((item) => item.readAt === null);
    const left = before.unreadCount - 1;
    assert.ok(left >= 0);

    assert.deepEqual(await mock.api.shell.markNotificationsRead({ notificationId: unread[0]!.id }), { unreadCount: left });
    assert.deepEqual(await mock.api.shell.markNotificationsRead({ notificationId: unread[0]!.id }), { unreadCount: left });
    assert.deepEqual(await mock.api.shell.markNotificationsRead({ notificationId: "ntf_dev_2" }), { unreadCount: left });
    assert.equal(mock.store.notifications.get("ntf_dev_2")!.readAt, null);
    assert.deepEqual(await mock.api.shell.markNotificationsRead({ notificationId: "does-not-exist" }), { unreadCount: left });
    assert.deepEqual(await mock.api.shell.markNotificationsRead({}), { unreadCount: 0 });

    const after = await mock.api.shell.listNotifications();
    assert.equal(after.unreadCount, 0);
    assert.equal(after.notifications.find((item) => item.id === unread[0]!.id)!.readAt, TEST_T0);
  });

  it("creates one parent-call summary for everybody on the developer's read (95-sync-shell §2.7)", async () => {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    const reminders = (list: { notifications: NotificationItem[] }) => list.notifications.filter((item) => item.type === "parent_call_due");
    const unread = (list: { notifications: NotificationItem[] }) => reminders(list).filter((item) => item.readAt === null);

    const first = await mock.api.shell.listNotifications();
    // Кирилл is overdue; Артём, Мария (the 30-day boundary is today) and Софья are due: students are shared.
    assert.equal(unread(first).length, 1);
    const summary = unread(first)[0]!;
    assert.deepEqual(summary.params, { count: 4, overdue: 1 });
    assert.equal(summary.title, "Пора позвонить: 4 ученика");
    assert.equal(summary.body, "Просрочено, 45 дней и дольше без разговора: 1. Они первые в списке.");
    assert.equal(summary.href, "/developer/calls?scope=all");
    // The three old rows, one per student, stay in the list with their own texts — read now.
    const old = reminders(first).filter((item) => item.id !== summary.id);
    assert.equal(old.length, 3);
    assert.ok(old.every((item) => item.readAt !== null));
    assert.equal(old.find((item) => item.href === "/developer/calls?studentId=usr_artem")!.body, "Артём Кузнецов: успешных звонков ещё не было.");
    assert.equal(old.find((item) => item.params?.state === "overdue")!.title, "Звонок родителям просрочен");
    // A comment of a call never leaks into a notification.
    assert.equal(JSON.stringify(first).includes("мессенджер"), false);

    // No duplicates on later reads, also after the one-minute throttle.
    mock.clock.advance(2 * MINUTE_MS);
    const second = await mock.api.shell.listNotifications();
    assert.equal(second.notifications.length, first.notifications.length);
    assert.deepEqual(unread(second).map((item) => item.id), [summary.id]);

    // 15 days later the due ones are overdue and there are new debts: a new summary replaces the unread one.
    mock.clock.advance(15 * DAY_MS);
    await mock.signIn("dev@example.com");
    const later = await mock.api.shell.listNotifications();
    assert.equal(unread(later).length, 1);
    assert.notEqual(unread(later)[0]!.id, summary.id);
    assert.equal(unread(later)[0]!.createdAt, mock.ctx.nowIso());
    assert.deepEqual(unread(later)[0]!.params, { count: 6, overdue: 4 });
    assert.notEqual(mock.store.notifications.get(summary.id)!.readAt, null);

    // Teachers see call states only in «Звонки родителям»: their bell never gets a reminder.
    for (const login of ["teacher@example.com", "teacher2@example.com", "teacher3@example.com"]) {
      await mock.signIn(login);
      assert.equal(reminders(await mock.api.shell.listNotifications()).length, 0, login);
    }
  });

  it("recounts the unread parent-call summary after a REACHED call; the last one goes read", async () => {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    await mock.api.shell.listNotifications();
    const summary = () => mock.store.notifications.by("userId", "usr_dev").find((row) => row.href === "/developer/calls?scope=all")!;
    assert.deepEqual([summary().params, summary().readAt], [{ count: 4, overdue: 1 }, null]);

    await mock.signIn("teacher@example.com");
    const call = (studentId: string, outcome: "REACHED" | "NO_ANSWER") => mock.api.calls.recordParentCall({ studentId, outcome });
    await call("usr_kirill", "NO_ANSWER");
    assert.deepEqual(summary().params, { count: 4, overdue: 1 });
    await call("usr_kirill", "REACHED");
    assert.deepEqual([summary().params, summary().readAt], [{ count: 3, overdue: 0 }, null]);
    // The stored snapshot follows the numbers.
    assert.equal(summary().title, "Пора позвонить: 3 ученика");
    assert.equal(summary().body, "С их родителями не говорили 30 дней и дольше.");
    await call("usr_artem", "REACHED");
    await call("usr_maria", "REACHED");
    await call("usr_sofia", "REACHED");
    assert.notEqual(summary().readAt, null);

    // Nobody to call and no news: the next read creates nothing.
    mock.clock.advance(2 * MINUTE_MS);
    await mock.signIn("dev@example.com");
    const list = await mock.api.shell.listNotifications();
    assert.equal(list.notifications.filter((item) => item.type === "parent_call_due" && item.readAt === null).length, 0);
    assert.equal(mock.store.notifications.by("userId", "usr_dev").filter((row) => row.href === "/developer/calls?scope=all").length, 1);
  });

  it("gives the developer every alert type and creates no duplicate while the cooldown lasts", async () => {
    const mock = createTestMock();
    await mock.signIn("dev@example.com");
    const list = await mock.api.shell.listNotifications();
    // 8 seeded alerts and reminders + the parent-call summary created by this read, which replaces the old
    // reminders: two alerts and the summary stay unread.
    assert.equal(list.notifications.length, 9);
    assert.equal(list.unreadCount, 3);
    const errors = list.notifications.find((item) => item.type === "dev_errors")!;
    assert.equal(errors.title, "Ошибки на платформе: 2 за сутки");
    assert.deepEqual(errors.target, { screen: "developer.journal", outcome: "broken", days: 1 });
    // The number of the notice and the list behind it are one selection of the journal (99 §5.3).
    assert.equal((await mock.api.developer.getJournal({ outcome: "broken", days: 1 })).total, 2);
    assert.deepEqual(list.notifications.find((item) => item.type === "dev_stale_checks")!.target, { screen: "developer.panel", tab: "actions" });

    // After the 6-hour cooldown the failure that came after the notice produces a fresh alert; a wrong password is no failure of
    // the site (99 O14).
    mock.clock.advance(7 * HOUR_MS);
    mock.signOut();
    await rejects(mock.api.shell.login({ login: "ilya@example.com", password: "wrong" }), "invalidCredentials", 401);
    await mock.signIn("dev@example.com");
    const later = await mock.api.shell.listNotifications();
    const fresh = later.notifications.filter((item) => item.createdAt === mock.ctx.nowIso());
    // … the check that has been "running" for seven hours still waits its turn: it is not stuck (95-sync-shell §2.7).
    assert.deepEqual(fresh.map((item) => item.type), ["dev_errors"]);
    assert.equal(fresh[0]!.params?.count, 2);
    assert.equal(later.notifications.length, 10);

    // Nobody will ever move it: now it is reported.
    mock.ctx.jobs.cancel("chk_artem_running_1");
    mock.clock.advance(11 * MINUTE_MS);
    const stuck = (await mock.api.shell.listNotifications()).notifications.filter((item) => item.createdAt === mock.ctx.nowIso());
    assert.deepEqual(stuck.map((item) => [item.type, item.params?.count]), [["dev_stale_checks", 1]]);
  });

  it("limits the bell to 60 requests a minute per user", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    for (let call = 0; call < 30; call += 1) {
      await mock.api.shell.listNotifications();
      await mock.api.shell.markNotificationsRead({ notificationId: "none" });
    }
    const refused = await rejects(mock.api.shell.listNotifications(), "rateLimited", 429);
    assert.equal(refused.message, "Слишком много запросов. Подождите немного и попробуйте снова.");
    assert.equal(refused.retryAfterSeconds, 60);
    mock.clock.advance(MINUTE_MS);
    // Counted from the store, like the list test above: a fixture row added for another rule does not break this one.
    const stored = mock.store.notifications.by("userId", "usr_ilya").length;
    assert.equal((await mock.api.shell.listNotifications()).notifications.length, Math.min(stored, 20));
  });
});

describe("shell: streak and number search", () => {
  it("computes the streak from the current status rows", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const { streak } = await mock.api.shell.getStreak();
    assert.deepEqual(
      { current: streak.currentStreak, best: streak.bestStreak, today: streak.solvedToday, week: streak.solvedThisWeek, active: streak.activeDaysThisWeek },
      { current: 5, best: 9, today: 1, week: 6, active: 5 },
    );
    assert.equal(streak.dailyActivity.length, 7);
    assert.deepEqual(streak.dailyActivity[6], { date: "2026-11-16", dayLabel: "Пн", count: 1 });
    assert.deepEqual(streak.dailyActivity.map((day) => day.count), [0, 0, 1, 1, 1, 2, 1]);

    mock.setLocale("en");
    assert.equal((await mock.api.shell.getStreak()).streak.dailyActivity[6]!.dayLabel, "Mon");

    // One store for everybody: a mark by the teacher shows up in the student's streak.
    mock.ctx.progress.write({ source: "teacher", status: "GREEN", studentId: "usr_ilya", homeworkNumberId: "num_218", actor: mock.store.users.get("usr_anna")! });
    assert.equal((await mock.api.shell.getStreak()).streak.solvedToday, 2);
    // Re-marking a number moves it to the new day: 112 was closed 20 days ago.
    mock.ctx.progress.write({ source: "teacher", status: "RED", studentId: "usr_ilya", homeworkNumberId: "num_010207", actor: mock.store.users.get("usr_anna")! });
    assert.equal((await mock.api.shell.getStreak()).streak.solvedToday, 1);

    await mock.signIn("sofia@example.com");
    const sofia = (await mock.api.shell.getStreak()).streak;
    assert.deepEqual([sofia.solvedToday, sofia.currentStreak, sofia.bestStreak], [0, 3, 3]);
    await mock.signIn("maria@example.com");
    assert.deepEqual([(await mock.api.shell.getStreak()).streak.currentStreak, (await mock.api.shell.getStreak()).streak.bestStreak], [0, 4]);
    await mock.signIn("timur@example.com");
    const timur = (await mock.api.shell.getStreak()).streak;
    assert.deepEqual([timur.currentStreak, timur.bestStreak, timur.solvedThisWeek, timur.activeDaysThisWeek], [0, 0, 0, 0]);
  });

  it("suggests the numbers that begin with what was typed, the neighbours when there are none (99 §7.1)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const answer = async (query: string) => {
      const { items, near, more } = await mock.api.shell.suggestNumbers(query);
      return { items: items.map((item) => item.number), near: near.map((item) => item.number), more };
    };
    const exp = ["021001", "021002", "021003"];
    // As written first, then those that match without their leading zeros.
    assert.deepEqual(await answer("21"), { items: ["211", "215", "218", ...exp], near: [], more: false });
    // A zero somebody typed is not dropped: «021» is 021001, not 211.
    assert.deepEqual(await answer("021"), { items: exp, near: [], more: false });
    const zero = await answer("0");
    assert.deepEqual([zero.items.length, zero.items.every((number) => number.startsWith("0")), zero.near, zero.more], [6, true, [], true]);
    // Nothing begins with it: the numbers next to it — only as a hint, never among the found ones.
    assert.deepEqual(await answer("021004"), { items: [], near: exp, more: false });
    assert.deepEqual(await answer("119"), { items: [], near: ["112", "113", "118"], more: false });
    assert.deepEqual(await answer("999"), { items: [], near: [], more: false });
    assert.deepEqual((await mock.api.shell.suggestNumbers("021001")).items, [{ number: "021001", topicId: "top_exp", topicTitle: "Показательные уравнения", level: 1 }]);
    assert.deepEqual((await mock.api.shell.suggestNumbers(" 112 ")).items, [{ number: "112", topicId: "top_linear", topicTitle: "Линейные уравнения", level: null }]);

    // Rubbish answers with empty lists, not with an error.
    for (const bad of ["", "12a", "1".repeat(21), "-5", "1 2", null, 21]) {
      assert.deepEqual(await mock.api.shell.suggestNumbers(bad as string), { items: [], near: [], more: false });
    }
  });

  it("the number search is the same for the three roles: one bank, 240 requests a minute", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const expected = await mock.api.shell.suggestNumbers("01020");
    for (const login of ["teacher@example.com", "dev@example.com"]) {
      await mock.signIn(login);
      assert.deepEqual(await mock.api.shell.suggestNumbers("01020"), expected);
    }
    for (let call = 0; call < 239; call += 1) await mock.api.shell.suggestNumbers("1");
    assert.equal((await rejects(mock.api.shell.suggestNumbers("1"), "rateLimited", 429)).retryAfterSeconds, 60);
    // A limit per person.
    await mock.signIn("ilya@example.com");
    assert.equal((await mock.api.shell.suggestNumbers("112")).items[0]?.topicId, "top_linear");
  });
});

describe("MockApiClient: offline, forced errors, persistence", () => {
  it("rejects every call with the network error while offline and changes nothing", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    await mock.api.flush();
    const before = JSON.stringify(mock.store.snapshot());

    mock.setOnline(false);
    for (const call of [
      () => mock.api.shell.getMeta(),
      () => mock.api.shell.getMe(),
      () => mock.api.shell.login({ login: "ilya@example.com", password: "wrong" }),
      () => mock.api.shell.markNotificationsRead({}),
      () => mock.api.shell.updateProfile({ name: "Офлайн" }),
      () => mock.api.studentWork.listHomeworks(),
    ]) {
      const error = await rejects(call(), "network", 0);
      assert.ok(isNetworkError(error));
      assert.equal(error.message, "Нет связи с сервером — нужно проверить интернет и повторить.");
    }
    assert.equal(JSON.stringify(mock.store.snapshot()), before);

    mock.setOnline(true);
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_ilya");
  });

  it("forces errors before any store access and consumes them one call at a time", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");

    mock.api.controls.set("forceNextError", { method: "*", error: "sessionExpired", times: 2 });
    assert.ok(isSessionExpired(await rejects(mock.api.shell.getMe(), "sessionExpired", 401)));
    await rejects(mock.api.shell.getStreak(), "sessionExpired", 401);
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_ilya");

    // Only the named method fails; the entity code of a 404 follows the method.
    mock.api.controls.set("forceNextError", { method: "studentStudy.getNumberDetail", error: "notFound", times: 1 });
    assert.equal((await mock.api.shell.getStreak()).streak.currentStreak, 5);
    await rejects(mock.api.studentStudy.getNumberDetail("112"), "numberNotFound", 404);
    mock.api.controls.set("forceNextError", { method: "studentWork.getHomework", error: "notFound", times: 1 });
    assert.equal((await rejects(mock.api.studentWork.getHomework("hw_ilya_done"), "homeworkNotFound", 404)).message, "ДЗ не найдено.");
    mock.api.controls.set("forceNextError", { method: "planner.getHomeworkPlanBoard", error: "notFound", times: 1 });
    await rejects(mock.api.planner.getHomeworkPlanBoard("hp_ready"), "draftNotFound", 404);

    mock.api.controls.set("forceNextError", { method: "*", error: "rateLimited", times: 1 });
    assert.equal((await rejects(mock.api.shell.getMe(), "rateLimited", 429)).retryAfterSeconds, 30);
    mock.api.controls.set("forceNextError", { method: "*", error: "serviceUnavailable", times: 1 });
    assert.equal((await rejects(mock.api.shell.getMe(), "serviceUnavailable", 503)).retryAfterSeconds, 5);
    mock.api.controls.set("forceNextError", { method: "*", error: "unauthorized", times: 1 });
    await rejects(mock.api.shell.getMe(), "unauthorized", 403);
    mock.api.controls.set("forceNextError", { method: "*", error: "network", times: 1 });
    await rejects(mock.api.shell.getMe(), "network", 0);

    // A forced failure of a mutation leaves the store untouched.
    mock.api.controls.set("forceNextError", { method: "shell.updateProfile", error: "serviceUnavailable", times: 1 });
    await rejects(mock.api.shell.updateProfile({ name: "Не сохранится" }), "serviceUnavailable", 503);
    assert.equal(mock.store.users.get("usr_ilya")!.name, "Илья Смирнов");
  });

  it("keeps the store across a restart: same dataset, same session, same changes", async () => {
    const first = createTestMock();
    const user = await first.signIn("ilya@example.com");
    const token = first.api.getSessionToken()!;
    await first.api.shell.updateProfile({ name: "Илья Сохранённый" });
    await first.api.shell.markNotificationsRead({});
    first.api.controls.set("checkQueueFull", true);
    await first.api.flush();
    const snapshot = JSON.stringify(first.store.snapshot());
    first.api.dispose();

    // "Restart" an hour later on the same storage (before the live lesson's board window closes: the restart
    // sweep would then drop that board, a change of its own).
    first.clock.advance(HOUR_MS);
    const second = createTestMock({ storage: first.storage, clock: first.clock });
    await second.api.ready();
    assert.equal(JSON.stringify(second.store.snapshot()), snapshot);
    assert.equal(second.api.controls.datasetInfo().t0, TEST_T0);
    assert.equal(second.api.controls.datasetInfo().ageMs, HOUR_MS);
    assert.equal(second.api.controls.get().checkQueueFull, true);

    second.api.setSessionToken(token);
    assert.deepEqual((await second.api.shell.getMe()).user, { ...user, name: "Илья Сохранённый" });
    assert.equal((await second.api.shell.listNotifications()).unreadCount, 0);
    // New ids continue after the persisted counter.
    assert.ok(second.store.meta.idCounter >= first.store.meta.idCounter);
  });

  it("re-seeds a dataset older than 24 hours at start, unless the user opted out", async () => {
    const first = createTestMock();
    await first.signIn("ilya@example.com");
    const token = first.api.getSessionToken()!;
    await first.api.shell.updateProfile({ name: "Временное имя" });
    await first.api.flush();

    first.clock.advance(25 * HOUR_MS);
    const second = createTestMock({ storage: first.storage, clock: first.clock });
    await second.api.ready();
    const info = second.api.controls.datasetInfo();
    assert.equal(info.t0, new Date(T0 + 25 * HOUR_MS).toISOString());
    assert.equal(info.generation, 2);
    assert.equal(second.store.users.get("usr_ilya")!.name, "Илья Смирнов");
    // Time-driven fixtures are fresh again, and the tester stays signed in.
    assert.equal(second.store.lessons.get("les_live")!.startsAt, new Date(T0 + 25 * HOUR_MS - 25 * MINUTE_MS).toISOString());
    second.api.setSessionToken(token);
    assert.equal((await second.api.shell.getMe()).user.id, "usr_ilya");

    // Opt out: the old dataset is kept however old it is.
    second.api.controls.setAutoReseed(false);
    await second.api.flush();
    second.clock.advance(10 * DAY_MS);
    const third = createTestMock({ storage: second.storage, clock: second.clock });
    await third.api.ready();
    assert.equal(third.api.controls.datasetInfo().generation, 2);
    assert.equal(third.api.controls.datasetInfo().ageMs, 10 * DAY_MS);
  });

  it("replaces a stored dataset that was seeded from other fixtures", async () => {
    const first = createTestMock();
    await first.signIn("ilya@example.com");
    await first.api.shell.updateProfile({ name: "Старые данные" });
    first.store.patchMeta({ fixtures: 0 });
    await first.api.flush();

    first.clock.advance(HOUR_MS);
    const second = createTestMock({ storage: first.storage, clock: first.clock });
    await second.api.ready();
    assert.equal(second.api.controls.datasetInfo().generation, 2);
    assert.equal(second.api.controls.datasetInfo().ageMs, 0);
    assert.equal(second.store.users.get("usr_ilya")!.name, "Илья Смирнов");
  });

  it("forces «the server is building too many PDFs» on the PDF methods, the handout request included (96 R47)", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    const { studentWork, planner } = mock.api;
    mock.api.controls.set("forceNextError", { method: "planner.getHandoutUrl", error: "pdfBusy", times: 1 });
    assert.throws(
      () => planner.getHandoutUrl("les_live", { format: "pdf" }),
      (error: unknown) => error instanceof ApiError && error.code === "pdfBusy" && error.status === 503 && error.retryAfterSeconds === 60,
    );
    assert.ok(planner.getHandoutUrl("les_live", { format: "pdf" }));

    mock.signOut();
    await mock.signIn("ilya@example.com");
    mock.api.controls.set("forceNextError", { method: "studentWork.downloadHomeworkPdf", error: "pdfBusy", times: 1 });
    const busy = await rejects(studentWork.downloadHomeworkPdf("hw_ilya_open"), "pdfBusy", 503);
    assert.equal(busy.retryAfterSeconds, 60);
    assert.match(busy.message, /PDF/);
    assert.ok((await studentWork.downloadHomeworkPdf("hw_ilya_open")).uri);
  });

  it("cleans every text of a call once: null characters and halves of an emoji go, the rest is saved (95-sync-shell §2.18)", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const cut = "хорошо 👍".slice(0, -1);
    const saved = await mock.api.studentStudy.saveNumberNote("num_118", `${cut}\u0000 ещё раз`);
    assert.equal(saved.note, "хорошо  ещё раз");
    await mock.api.shell.updateProfile({ name: "Илья\u0000 Смирнов" });
    assert.equal(mock.store.users.get("usr_ilya")!.name, "Илья Смирнов");

    // Clean data travels as the same object; a picked file and anything that is not plain data are left alone.
    const signal = new AbortController().signal;
    const clean = { ids: ["a", "b"], nested: { note: "👍" }, opts: { signal } };
    assert.equal(storableArgument(clean), clean);
    const file = { uri: "file:///\u0000.jpg", name: "\u0000.jpg", mimeType: "image/jpeg", size: 1 };
    assert.equal(storableArgument(file), file);
    assert.deepEqual(storableArgument({ files: [file], note: "a\u0000", opts: { signal } }), { files: [file], note: "a", opts: { signal } });
    assert.equal(storableArgument({ note: "a\u0000", opts: { signal } }).opts.signal, signal);
  });

  it("carries the switches of the video call and the hook for broken formulas; without a call there is nothing to drive", async () => {
    const mock = createTestMock({ findBrokenFormulas: (value) => (value.includes("\\frac{1}{x") ? ["\\frac{1}{x"] : []) });
    await mock.signIn("dev@example.com");
    const controls = mock.api.controls.get();
    assert.deepEqual(
      [controls.videoServer, controls.callScript, controls.callCrowd, controls.callNextJoin, controls.callDevices],
      ["ok", true, false, null, { camera: null, mic: null }],
    );
    assert.equal(mock.api.controls.callEvent("drop"), false);
    assert.equal((await mock.api.developer.getPanel()).callsConfigured, true);
    mock.api.controls.set("videoServer", "off");
    assert.equal((await mock.api.developer.getPanel()).callsConfigured, false);

    assert.deepEqual(mock.ctx.brokenFormulas("$\\frac{1}{x$"), ["\\frac{1}{x"]);
    assert.deepEqual(createTestMock().ctx.brokenFormulas("$\\frac{1}{x$"), []);
  });

  it("ends the boards and the calls with the dataset and with the client", async () => {
    const mock = createTestMock();
    await mock.api.ready();
    const ended: string[] = [];
    mock.ctx.lessonCalls.dispose = () => void ended.push("calls");
    mock.ctx.board.dispose = () => void ended.push("boards");
    await mock.api.controls.resetDemoData();
    mock.api.dispose();
    assert.deepEqual(ended, ["boards", "calls", "boards", "calls"]);
  });

  it("resets the demo data: fixtures, limiters and controls return to their defaults", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    await mock.api.shell.updateProfile({ name: "Анна Изменённая" });
    mock.api.controls.exhaust("login:ip", "mock-device");
    mock.api.controls.set("planQueueFull", true);
    mock.api.controls.set("externalRealtimeConnections", { usr_anna: 2 });
    mock.store.users.delete("usr_timur");

    mock.clock.advance(2 * HOUR_MS);
    await mock.api.controls.resetDemoData();
    assert.equal(mock.api.controls.datasetInfo().ageMs, 0);
    assert.equal(mock.api.controls.datasetInfo().generation, 2);
    assert.equal(mock.store.users.get("usr_anna")!.name, "Анна Петрова");
    assert.ok(mock.store.users.has("usr_timur"));
    assert.equal(mock.store.limiterBuckets.size, 0);
    const controls = mock.api.controls.get();
    assert.equal(controls.planQueueFull, false);
    assert.deepEqual(controls.externalRealtimeConnections, { usr_igor: 2 });
    assert.equal(controls.limiterPins.length, 2);
    assert.deepEqual(controls.latency, { minMs: 0, maxMs: 0 });
    // The tester is still signed in, and the reset reached the storage.
    assert.equal((await mock.api.shell.getMe()).user.name, "Анна Петрова");
    const reopened = createTestMock({ storage: mock.storage, clock: mock.clock });
    await reopened.api.ready();
    assert.equal(reopened.api.controls.datasetInfo().generation, 2);
  });

  it("keeps the id counter across a reset, so surviving sessions never collide with new ones", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const before = mock.store.sessions.all().map((session) => session.id);
    assert.ok(before.length > 0);
    await mock.api.controls.resetDemoData();
    assert.deepEqual(mock.store.sessions.all().map((session) => session.id), before);
    // A second sign-in while the first session is still stored gets a fresh id.
    await mock.api.shell.login({ login: "teacher@example.com", password: "teacher123" });
    const after = mock.store.sessions.all().map((session) => session.id);
    assert.equal(new Set(after).size, after.length);
    assert.equal(after.length, before.length + 1);
    const fresh = mock.store.nextId("ses");
    assert.ok(!after.includes(fresh));
  });

  it("keeps the id counter when the stored dataset is re-seeded at start", async () => {
    const first = createTestMock();
    await first.signIn("ilya@example.com");
    const counter = first.store.meta.idCounter;
    first.store.patchMeta({ fixtures: 0 });
    await first.api.flush();
    const second = createTestMock({ storage: first.storage, clock: first.clock });
    await second.api.ready();
    assert.equal(second.api.controls.datasetInfo().generation, 2);
    assert.ok(second.store.meta.idCounter >= counter);
  });

  it("re-arms the lesson that starts in ten minutes (it opens five minutes before the start)", async () => {
    const mock = createTestMock();
    await mock.api.ready();
    mock.clock.advance(HOUR_MS);
    const item = mock.store.lessonItems.get("li_les_dasha_soon_dasha_401")!;
    mock.store.lessonItems.update(item.id, { result: "SOLVED" });
    mock.store.participants.update("lp_les_dasha_soon_dasha", { joinedAt: mock.ctx.nowIso(), attendance: "PRESENT" });
    mock.store.lessons.update("les_dasha_soon", { status: "FINISHED" });
    assert.equal(mock.ctx.q.lessonStatus(mock.store.lessons.get("les_dasha_soon")!), "FINISHED");

    mock.api.controls.rearmSoonLesson();
    const lesson = mock.store.lessons.get("les_dasha_soon")!;
    assert.equal(lesson.startsAt, new Date(mock.clock.now() + 10 * MINUTE_MS).toISOString());
    assert.equal(lesson.status, "PLANNED");
    assert.equal(mock.ctx.q.lessonStatus(lesson), "PLANNED");
    assert.equal(mock.store.lessonItems.get(item.id)!.result, null);
    assert.equal(mock.store.participants.get("lp_les_dasha_soon_dasha")!.joinedAt, null);
    mock.clock.advance(4 * MINUTE_MS);
    assert.equal(mock.ctx.q.lessonStatus(mock.store.lessons.get("les_dasha_soon")!), "PLANNED");
    mock.clock.advance(MINUTE_MS + 1000);
    assert.equal(mock.ctx.q.lessonStatus(mock.store.lessons.get("les_dasha_soon")!), "ACTIVE");
  });

  it("works without any option on the real clock", async () => {
    const api = createMockApiClient({ latency: 0, saveDebounceMs: 0 });
    const meta = await api.shell.getMeta();
    assert.ok(Math.abs(Date.parse(meta.serverNow) - Date.now()) < 5000);
    const { token } = await api.shell.login({ login: "dev@example.com", password: "developer123" });
    api.setSessionToken(token);
    assert.equal((await api.shell.getMe()).user.role, "DEVELOPER");
    await api.flush();
    api.dispose();
  });
});

describe("MockApiClient: two writers of one storage (web tabs)", () => {
  it("reloads what the other tab saved before its next call instead of overwriting whole tables", async () => {
    const shared = createMemoryStorage();
    const clock = createManualClock(TEST_T0);
    // Each "tab" writes through its own adapter; a write reaches the OTHER tabs as a browser `storage` event.
    const listeners = new Map<number, (key: string) => void>();
    const tab = (id: number) =>
      createMockApiClient({
        clock,
        latency: 0,
        saveDebounceMs: 0,
        storage: {
          getItem: (key) => shared.getItem(key),
          removeItem: (key) => shared.removeItem(key),
          setItem: async (key, value) => {
            await shared.setItem(key, value);
            for (const [other, listener] of listeners) if (other !== id) listener(key);
          },
        },
        watchExternalWrites: (onWrite) => {
          listeners.set(id, onWrite);
          return () => listeners.delete(id);
        },
      });
    const signIn = async (client: ReturnType<typeof tab>, login: string) => {
      const { token } = await client.shell.login({ login, password: "student123" });
      client.setSessionToken(token);
    };

    const a = tab(1);
    const b = tab(2);
    await Promise.all([a.ready(), b.ready()]);
    await signIn(a, "ilya@example.com");
    await a.shell.updateProfile({ name: "Илья из вкладки A" });
    await a.flush();
    // Tab B loaded before A's saves; its own writes must not bring back its stale copy of the tables.
    await signIn(b, "maria@example.com");
    await b.shell.updateProfile({ name: "Мария из вкладки B" });
    await b.flush();
    // …and tab A still sees its session (B's save kept it) and B's change.
    assert.equal((await a.shell.getMe()).user.name, "Илья из вкладки A");
    assert.equal(a.backend.store.users.get("usr_maria")!.name, "Мария из вкладки B");
    await a.flush();

    const reopened = createMockApiClient({ clock, latency: 0, saveDebounceMs: 0, storage: shared, watchExternalWrites: null });
    await reopened.ready();
    assert.equal(reopened.backend.store.users.get("usr_ilya")!.name, "Илья из вкладки A");
    assert.equal(reopened.backend.store.users.get("usr_maria")!.name, "Мария из вкладки B");
    assert.equal(reopened.backend.store.sessions.size, 2);
    a.dispose();
    b.dispose();
    reopened.dispose();
  });

  /** Two "tabs" over one storage; `deliver: false` drops the storage events (a missed or late event). */
  function twoTabs(options: { debounceA?: number; deliver?: boolean } = {}) {
    const shared = createMemoryStorage();
    const clock = createManualClock(TEST_T0);
    const listeners = new Map<number, (key: string) => void>();
    const tab = (id: number, saveDebounceMs: number) =>
      createMockApiClient({
        clock,
        latency: 0,
        saveDebounceMs,
        storage: {
          getItem: (key) => shared.getItem(key),
          removeItem: (key) => shared.removeItem(key),
          setItem: async (key, value) => {
            await shared.setItem(key, value);
            if (options.deliver === false) return;
            for (const [other, listener] of listeners) if (other !== id) listener(key);
          },
        },
        watchExternalWrites: (onWrite) => {
          listeners.set(id, onWrite);
          return () => listeners.delete(id);
        },
      });
    const reopen = async () => {
      const client = createMockApiClient({ clock, latency: 0, saveDebounceMs: 0, storage: shared, watchExternalWrites: null });
      await client.ready();
      return client;
    };
    return { a: tab(1, options.debounceA ?? 0), b: tab(2, 0), reopen };
  }

  it("a demo control used in a stale tab never moves the stored id counter back", async () => {
    for (const deliver of [true, false]) {
      const { a, b, reopen } = twoTabs({ deliver });
      await Promise.all([a.ready(), b.ready()]);
      const { token } = await b.shell.login({ login: "teacher@example.com", password: "teacher123" });
      b.setSessionToken(token);
      await b.calls.recordParentCall({ studentId: "usr_timur", outcome: "NO_ANSWER", comment: "G1" });
      await b.flush();
      const counter = b.backend.store.meta.idCounter;
      assert.ok(a.backend.store.meta.idCounter < counter);

      // Tab A has made no API call since B saved; the Demo data screen calls the controls directly.
      a.controls.set("checkQueueFull", true);
      a.controls.exhaust("login:ip", "mock-device");
      // The change is visible at once in the tab that made it.
      assert.equal(a.controls.get().checkQueueFull, true);
      await a.flush();

      const stored = await reopen();
      assert.ok(stored.backend.store.meta.idCounter >= counter, `deliver=${deliver}`);
      assert.equal(stored.controls.get().checkQueueFull, true);
      assert.ok(stored.backend.store.limiterBuckets.size > 0);
      assert.equal(stored.backend.store.parentCalls.all().filter((call) => call.comment === "G1").length, 1);
      stored.dispose();

      // B goes on creating rows without colliding with ids it handed out before. (Without the storage
      // event B learns about A's save only when its own save finds it: that one change of B is dropped —
      // the stored copy wins — but nothing collides.)
      await b.calls.recordParentCall({ studentId: "usr_timur", outcome: "NO_ANSWER", comment: "G2" });
      await b.calls.recordParentCall({ studentId: "usr_timur", outcome: "NO_ANSWER", comment: "G3" });
      await b.flush();
      const again = await reopen();
      assert.deepEqual(
        again.backend.store.parentCalls.all().map((call) => call.comment ?? "").filter((name) => /^G\d$/.test(name)).sort(),
        deliver ? ["G1", "G2", "G3"] : ["G1", "G3"],
      );
      assert.equal(again.controls.get().checkQueueFull, true);
      again.dispose();
      a.dispose();
      b.dispose();
    }
  });

  it("a reset of the demo data in a stale tab lands on top of the other tab's save", async () => {
    const { a, b, reopen } = twoTabs({ deliver: false });
    await Promise.all([a.ready(), b.ready()]);
    const { token } = await b.shell.login({ login: "teacher@example.com", password: "teacher123" });
    b.setSessionToken(token);
    await b.calls.recordParentCall({ studentId: "usr_timur", outcome: "NO_ANSWER", comment: "G1" });
    await b.flush();
    const counter = b.backend.store.meta.idCounter;

    await a.controls.resetDemoData();
    const stored = await reopen();
    assert.equal(stored.controls.datasetInfo().generation, 2);
    assert.ok(stored.backend.store.meta.idCounter >= counter);
    // B's session survives the reset (sessions of existing users are kept).
    assert.ok(stored.backend.store.sessions.all().some((session) => session.userId === "usr_anna"));
    stored.dispose();
    a.dispose();
    b.dispose();
  });

  it("the debounced save of a stale tab does not write its whole tables over the other tab's newer save", async () => {
    const { a, b, reopen } = twoTabs({ debounceA: 40 });
    await Promise.all([a.ready(), b.ready()]);
    const ilya = await a.shell.login({ login: "ilya@example.com", password: "student123" });
    a.setSessionToken(ilya.token);
    await a.flush();
    // A's next change waits for its debounce timer while B saves a change of another row.
    await a.shell.updateProfile({ name: "Илья из вкладки A" });
    const maria = await b.shell.login({ login: "maria@example.com", password: "student123" });
    b.setSessionToken(maria.token);
    await b.shell.updateProfile({ name: "Мария из вкладки B" });
    await b.flush();
    await new Promise((resolve) => setTimeout(resolve, 80));
    await a.flush();

    const stored = await reopen();
    // The stored copy wins: B's row and session are kept, nothing went backwards.
    assert.equal(stored.backend.store.users.get("usr_maria")!.name, "Мария из вкладки B");
    assert.ok(stored.backend.store.sessions.all().some((session) => session.userId === "usr_maria"));
    assert.ok(stored.backend.store.meta.idCounter >= b.backend.store.meta.idCounter);
    // …and tab A now works on B's data.
    assert.equal(a.backend.store.users.get("usr_maria")!.name, "Мария из вкладки B");
    stored.dispose();
    a.dispose();
    b.dispose();
  });
});

describe("shell: realtime", () => {
  function listen(mock: ReturnType<typeof createTestMock>) {
    const events: RealtimeEvent[] = [];
    const states: RealtimeConnectionState[] = [];
    const unsubscribe = mock.api.shell.subscribeRealtime((event) => events.push(event), { onState: (state) => states.push(state) });
    return { events, states, unsubscribe };
  }

  it("opens one stream per signed-in user and delivers only what the role may receive", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    const { events, states, unsubscribe } = listen(mock);
    await settle();
    assert.deepEqual(states, [{ status: "connecting" }, { status: "open", connectedAt: TEST_T0 }]);

    mock.ctx.emit({ kind: "student-progress-changed", studentId: "usr_ilya", topicId: "top_linear" });
    mock.ctx.emit({ kind: "student-progress-changed", studentId: "usr_maria" });
    mock.ctx.emit({ kind: "students-changed" });
    mock.ctx.emit({ kind: "topic-content-changed", topicId: "top_log" });
    mock.ctx.emit({ kind: "lesson-activity", lessonId: "les_live", teacherId: "usr_anna" });
    mock.ctx.emit({ kind: "lesson-activity", lessonId: "les_manual", teacherId: "usr_anna", studentId: "usr_ilya" });
    mock.ctx.emit({ kind: "student-deadlines-changed", studentId: "usr_ilya" });
    assert.equal(events.length, 0, "delivery is asynchronous");
    await settle();
    assert.deepEqual(events, [
      { kind: "student-progress-changed", studentId: "usr_ilya", topicId: "top_linear", occurredAt: TEST_T0 },
      { kind: "topic-content-changed", topicId: "top_log", occurredAt: TEST_T0 },
      { kind: "lesson-activity", lessonId: "les_manual", teacherId: "usr_anna", studentId: "usr_ilya", occurredAt: TEST_T0 },
      { kind: "student-deadlines-changed", studentId: "usr_ilya", occurredAt: TEST_T0 },
    ]);

    // A second listener shares the stream and learns its state; the last unsubscribe closes it.
    const second = listen(mock);
    await settle();
    assert.deepEqual(second.states, [{ status: "open", connectedAt: TEST_T0 }]);
    unsubscribe();
    assert.equal(mock.api.realtimeState().status, "open");
    second.unsubscribe();
    assert.deepEqual(mock.api.realtimeState(), { status: "closed" });
    mock.ctx.emit({ kind: "topic-content-changed" });
    await settle();
    assert.equal(events.length, 4);
    assert.equal(second.events.length, 0);
  });

  it("filters by the teacher's focus and led lessons, and delivers everything to a developer", async () => {
    const mock = createTestMock();
    const publish = () => {
      mock.ctx.emit({ kind: "students-changed" });
      // Илья is Анна's favourite; Лев is in nobody's focus (no favourite mark, no lesson this week).
      mock.ctx.emit({ kind: "student-progress-changed", studentId: "usr_ilya" });
      mock.ctx.emit({ kind: "student-deadlines-changed", studentId: "usr_orphan" });
      mock.ctx.emit({ kind: "lesson-activity", lessonId: "les_live", teacherId: "usr_anna" });
      mock.ctx.emit({ kind: "lesson-activity", lessonId: "les_igor_1", teacherId: "usr_igor", studentId: "usr_sofia" });
      mock.ctx.emit({ kind: "schedule-changed", lessonId: "les_open_full" });
    };

    await mock.signIn("teacher@example.com");
    const anna = listen(mock);
    await settle();
    publish();
    await settle();
    assert.deepEqual(anna.events.map((event) => event.kind), ["students-changed", "student-progress-changed", "lesson-activity", "schedule-changed"]);
    assert.deepEqual(anna.events.filter((event) => event.kind === "lesson-activity").map((event) => event.lessonId), ["les_live"]);

    // Switching the session closes Anna's stream and opens one for the new user.
    await mock.signIn("dev@example.com");
    await settle();
    assert.deepEqual(anna.states.map((state) => state.status), ["connecting", "open", "closed", "connecting", "open"]);
    publish();
    await settle();
    assert.equal(anna.events.length, 4 + 6);

    // Sign-out closes the stream and frees the slot.
    mock.signOut();
    await settle();
    assert.equal(mock.api.realtimeState().status, "closed");
    publish();
    await settle();
    assert.equal(anna.events.length, 10);
    anna.unsubscribe();
  });

  it("is refused for a user whose two streams are held by other clients, with growing pauses up to 60 s", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher2@example.com");
    const { events, states, unsubscribe } = listen(mock);
    await settle();
    const refusedAt = (offsetSeconds: number) => ({ status: "refused", code: "tooManyConnections", retryAt: new Date(T0 + offsetSeconds * 1000).toISOString() });
    assert.deepEqual(states, [{ status: "connecting" }, refusedAt(5)]);

    // A refused stream delivers nothing, although the API itself keeps working.
    mock.ctx.emit({ kind: "students-changed" });
    await settle();
    assert.equal(events.length, 0);
    assert.equal((await mock.api.shell.getMe()).user.id, "usr_igor");

    // max(Retry-After 5 s, `reconnectDelay(n)` = 4, 8, 16, 32, 60 s): 5, then 8, 16, 32, 60, 60.
    mock.clock.advance(5000);
    mock.clock.advance(8000);
    mock.clock.advance(16_000);
    mock.clock.advance(32_000);
    mock.clock.advance(60_000);
    assert.deepEqual(states.slice(2), [refusedAt(13), refusedAt(29), refusedAt(61), refusedAt(121), refusedAt(181)]);

    // One of the other clients goes away: the next scheduled reconnect succeeds.
    mock.api.controls.set("externalRealtimeConnections", { usr_igor: 1 });
    mock.clock.advance(60_000);
    assert.deepEqual(mock.api.realtimeState(), { status: "open", connectedAt: new Date(T0 + 181_000).toISOString() });
    mock.ctx.emit({ kind: "students-changed" });
    await settle();
    assert.equal(events.length, 1);
    unsubscribe();
    assert.equal(mock.clock.pendingTimers(), 0);
  });

  it("reports the connect rate limit and an offline handshake through onState, never by throwing", async () => {
    const mock = createTestMock();
    await mock.signIn("ilya@example.com");
    mock.api.controls.exhaust("api:realtime-connect", "usr_ilya");
    const limited = listen(mock);
    await settle();
    assert.deepEqual(limited.states[1], { status: "refused", code: "rateLimited", retryAt: new Date(T0 + 60_000).toISOString() });
    // At the whole minute the fixed window starts again.
    mock.clock.advance(60_000);
    assert.equal(mock.api.realtimeState().status, "open");
    limited.unsubscribe();

    mock.setOnline(false);
    const offline = listen(mock);
    await settle();
    // Nobody answered: the pause is the client's own.
    assert.deepEqual(offline.states[1], { status: "refused", code: "serviceUnavailable", retryAt: new Date(mock.clock.now() + 4000).toISOString() });
    mock.setOnline(true);
    mock.clock.advance(4000);
    assert.equal(mock.api.realtimeState().status, "open");
    offline.unsubscribe();

    // Without a session there is nothing to connect to.
    mock.signOut();
    await settle();
    const anonymous = listen(mock);
    await settle();
    assert.deepEqual(anonymous.states, [{ status: "connecting" }, { status: "closed" }]);
    anonymous.unsubscribe();
  });
});
