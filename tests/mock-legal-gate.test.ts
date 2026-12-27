// The rules of the platform (docs/spec/100-sync-contract.md §8.1, O12; `src/mock/rules/{legal,auth}.ts`): a teacher and the developer accept
// them once, until then nothing of the platform is read or changed. Every method of `ApiClient` is walked by a teacher who has not:
// a NEW method answers `403 legalRequired` by itself, or is put into `OPEN` by hand — on purpose, never by an oversight.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { API_MEMBERS, API_METHODS } from "../src/api/client";
import { ApiError, isLegalRequired, isRoleError, isSessionExpired } from "../src/api/errors";
import { TERMS_VERSION } from "../src/lib/legal/documents/terms";
import { USER } from "../src/mock/fixtures/ids";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const SVETLANA = "teacher4@example.com";
const LIVE = "les_live";

/** Answered before the rules are accepted (100 §8.1): signing in and out, who I am, the documents, accepting them, and two that say nothing of anybody. */
const OPEN = [
  "shell.getMeta", "shell.login", "shell.logout", "shell.getMe", "shell.getLegalDocuments", "shell.acceptTerms", "shell.suggestNumbers", "shell.subscribeRealtime",
];
/** They answer through a handler, not through a promise: looked at below. */
const STREAMS = ["shell.subscribeRealtime", "board.subscribe"];

async function refusalOf(run: () => unknown): Promise<unknown> {
  try {
    await run();
    return null;
  } catch (error) {
    return error;
  }
}

async function svetlana(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn(SVETLANA);
  return mock;
}

describe("403 legalRequired: every method of the client", () => {
  it("is closed to a teacher who has not accepted the rules, or stands in the list of the open ones", async () => {
    const mock = await svetlana();
    const answered: string[] = [];
    for (const member of API_MEMBERS) {
      const api = mock.api[member] as unknown as Record<string, (...args: unknown[]) => unknown>;
      for (const method of API_METHODS[member] as readonly string[]) {
        const name = `${member}.${method}`;
        if (STREAMS.includes(name) || name === "shell.logout" || name === "shell.acceptTerms") continue;
        const error = await refusalOf(() => api[method]!("x", {}));
        if (error instanceof ApiError && isLegalRequired(error)) continue;
        answered.push(name);
      }
    }
    assert.deepEqual(answered.sort(), OPEN.filter((name) => !STREAMS.includes(name) && name !== "shell.logout" && name !== "shell.acceptTerms").sort());
  });

  it("changes nothing: the store is the same after the walk", async () => {
    const mock = await svetlana();
    const { accounts, planner, consent, teacherStudents } = mock.api;
    const before = JSON.stringify(mock.store.snapshot());
    for (const run of [
      () => teacherStudents.setStudentFavorite(USER.ilya, true),
      () => teacherStudents.setNumberStatus(USER.ilya, "num_118", "GREEN"),
      () => accounts.deleteTeacher(USER.igor),
      () => planner.deleteLesson("les_open_mine"),
      () => consent.turnStudentAiOff(USER.ilya, "under-age"),
    ]) assert.ok(isLegalRequired(await refusalOf(run)));
    assert.equal(JSON.stringify(mock.store.snapshot()), before);
  });

  it("is said by the stream of the whiteboard and by a file, too", async () => {
    const mock = await svetlana();
    const said: string[] = [];
    const stop = mock.api.board.subscribe(LIVE, "phone", () => said.push("event"), { onState: (state) => said.push(state.status) });
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    mock.clock.advance(1000);
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    assert.deepEqual(said, ["closed"]);
    stop();
    const file = mock.store.files.all()[0]!;
    assert.equal(mock.ctx.files.access(file.id), "legalRequired");
  });

  it("is neither an expired session nor a wrong role: it signs nobody out", async () => {
    const mock = await svetlana();
    const error = await refusalOf(() => mock.api.teacherStudents.listStudents());
    assert.ok(error instanceof ApiError);
    assert.deepEqual([isLegalRequired(error), isSessionExpired(error), isRoleError(error), error.status], [true, false, false, 403]);
    // A page of another role: the rules come first, as on the site.
    assert.ok(isLegalRequired(await refusalOf(() => mock.api.developer.getPanel())));
  });
});

describe("shell: the gate and the rules", () => {
  it("login and /me say it; accepting opens everything, once and for good", async () => {
    const mock = createTestMock();
    const result = await mock.api.shell.login({ login: SVETLANA, password: "teacher123" });
    assert.deepEqual(result.legal, { gate: "accept", termsAcceptedAt: null });
    mock.api.setSessionToken(result.token);
    assert.deepEqual((await mock.api.shell.getMe()).legal, result.legal);
    const accepted = await mock.api.shell.acceptTerms();
    assert.deepEqual(accepted, { gate: "ok", termsAcceptedAt: TEST_T0 });
    assert.ok((await mock.api.teacherStudents.listStudents()).students.length > 0);
    assert.equal((await mock.api.shell.getMe()).legal.gate, "ok");
    const rows = mock.store.legalAcceptances.by("userId", USER.svetlana).length;
    await mock.api.shell.acceptTerms();
    assert.equal(mock.store.legalAcceptances.by("userId", USER.svetlana).length, rows);
    assert.equal(mock.store.legalAcceptances.by("userId", USER.svetlana)[0]!.version, TERMS_VERSION);
  });

  it("a pupil accepts nothing, the other staff has accepted already", async () => {
    const mock = createTestMock();
    for (const login of ["ilya@example.com", "teacher@example.com", "teacher2@example.com", "teacher3@example.com", "dev@example.com"]) {
      assert.equal((await mock.api.shell.login({ login, password: login.startsWith("dev") ? "developer123" : login.startsWith("teacher") ? "teacher123" : "student123" })).legal.gate, "ok", login);
    }
  });

  it("Demo data: the rules of the signed-in teacher are forgotten, the next call shows them", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    mock.api.controls.forgetAcceptedTerms();
    assert.ok(isLegalRequired(await refusalOf(() => mock.api.teacherStudents.listStudents())));
  });
});
