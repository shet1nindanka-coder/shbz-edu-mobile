// Consent to the AI in the mock backend (docs/spec/100-sync-contract.md §4, §12; `src/mock/rules/consent.ts`, `src/mock/members/consent.ts`):
// the rows of §4.1, who may say what, the second question before a job runs, erasing, the parent's link and the parent of the demo.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError, type AnyApiErrorCode } from "../src/api/errors";
import type { RealtimeEvent } from "../src/api/types";
import { CONSENT_TOKEN_ALPHABET } from "../src/domain/consent";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { ru } from "../src/lib/i18n/dictionaries/ru";
import { CONSENT_VERSION } from "../src/lib/legal/documents/consent";
import { USER } from "../src/mock/fixtures/ids";
import { DEMO_PERSONAS } from "../src/mock/fixtures/personas";
import { PARENT_ANSWERS_AFTER_MS } from "../src/mock/rules/consent";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const ANNA = "teacher@example.com";
const DEV = "dev@example.com";
const ILYA = "ilya@example.com";
const KIRILL = "kirill@example.com";
const DASHA = "dasha@example.com";
const V = CONSENT_VERSION;

const fixtures = () => createTestMock({ consents: "fixtures" });

async function signedIn(login: string, mock = fixtures()): Promise<TestMock> {
  await mock.signIn(login);
  return mock;
}

async function rejects(promise: Promise<unknown>, code: AnyApiErrorCode, status: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.deepEqual([error.code, error.status], [code, status]);
    return error;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

async function settle(turns = 20): Promise<void> {
  for (let index = 0; index < turns; index += 1) await Promise.resolve();
}

async function listen(mock: TestMock): Promise<RealtimeEvent[]> {
  const events: RealtimeEvent[] = [];
  mock.api.shell.subscribeRealtime((event) => events.push(event));
  await settle();
  return events;
}

const link = (mock: TestMock, studentId: string) => mock.store.consentLinks.get(studentId)!;
const parentSays = (mock: TestMock, studentId: string, aiAllowed: boolean, more: { withdrawal?: boolean; studentDevice?: boolean; signerName?: string } = {}) =>
  mock.ctx.consent.record({ studentId, givenBy: "parent", signerName: "Мама", aiAllowed, token: link(mock, studentId).parentToken, ...more });
const schoolSays = (mock: TestMock, studentId: string, reason: "parent-asked" | "under-age") =>
  mock.ctx.consent.record({ studentId, givenBy: "school", signerName: "Анна Петрова", aiAllowed: false, reason });

/** What the AI has written about a pupil and what goes with a «no» (100 §4.3). */
function traces(mock: TestMock, studentId: string) {
  const { store } = mock;
  const results = store.homeworks.by("studentId", studentId).flatMap((row) => store.homeworkChecks.by("assignmentId", row.id)).flatMap((row) => store.homeworkCheckResults.by("checkId", row.id));
  const submissions = store.participants.by("studentId", studentId).flatMap((row) => store.lessonItems.by("participantId", row.id)).flatMap((row) => store.submissions.by("itemId", row.id));
  return {
    portrait: store.profiles.findUnique("userId", studentId)?.aiPortrait ?? null,
    analysis: [...results, ...submissions].filter((row) => row.errorNote !== null || row.injectionNote !== null).length + results.filter((row) => row.copySuspected || row.copyReason !== null).length,
    // His schoolwork: it stays whatever anybody says.
    kept: [...results, ...submissions].map((row) => JSON.stringify([row.id, row.verdict, row.comment, row.errorKind])).sort(),
    statuses: store.statuses.by("studentId", studentId).map((row) => row.status),
  };
}

describe("consent: the rows of 100 §4.1", () => {
  it("the pupil's own answer: yes, no, yes again; «is it on», may he turn it on himself, does his homework wait for the teacher", async () => {
    const mock = await signedIn(KIRILL);
    const state = async () => {
      const { mode, state: said, canChange, decidedAt } = await mock.api.consent.getAiConsent();
      return [mock.ctx.consent.tableRow(USER.kirill), mode, said, canChange, decidedAt !== null];
    };
    assert.deepEqual(await state(), [1, "ask", "ask", true, false]);
    const said = await mock.api.consent.setAiConsent({ allow: true, version: V });
    assert.deepEqual([said.mode, said.decidedAt], ["on", TEST_T0]);
    assert.deepEqual(await state(), [2, "on", "ownYes", true, true]);
    mock.clock.advance(2 * MINUTE_MS);
    await mock.api.consent.setAiConsent({ allow: false, version: V });
    assert.deepEqual(await state(), [3, "off", "ownNo", true, true]);
  });

  it("the parent, the school and both: who is above whom", () => {
    const mock = fixtures();
    const row = (id: string) => mock.ctx.consent.tableRow(id);
    const mode = (id: string) => [row(id), mock.ctx.ai.mode(id, "homework"), mock.ctx.ai.hasConsent(id), mock.ctx.ai.off(id)];
    assert.deepEqual(mode(USER.ilya), [4, "on", true, null]);
    assert.deepEqual(mode(USER.artem), [5, "on", true, null]);
    // His own «no» holds against his parent's «yes».
    assert.deepEqual(mode(USER.sasha), [6, "off", false, { by: "student" }]);
    assert.deepEqual(mode(USER.sofia), [7, "off", false, { by: "parent" }]);
    assert.deepEqual(mode(USER.egor), [8, "off", false, { by: "parent" }]);
    assert.deepEqual(mode(USER.zakhar), [9, "off", false, { by: "parent" }]);
    assert.deepEqual(mode(USER.orphan), [10, "off", false, { by: "underAge" }]);
    assert.deepEqual(mode(USER.kirill), [1, "ask", false, null]);
    // 11, 12: the parent answers under a «no» of the school.
    parentSays(mock, USER.zakhar, true);
    assert.deepEqual(mode(USER.zakhar), [11, "off", false, { by: "parent" }]);
    mock.clock.advance(2 * MINUTE_MS);
    parentSays(mock, USER.zakhar, false);
    assert.deepEqual(mode(USER.zakhar), [12, "off", false, { by: "parent" }]);
  });

  it("the switches of the panel stand before every answer, and say nothing about anybody's word", () => {
    const mock = fixtures();
    mock.store.patchSettings({ lessonCheckEnabled: false });
    assert.deepEqual([mock.ctx.ai.mode(USER.kirill, "lesson"), mock.ctx.ai.mode(USER.kirill, "homework"), mock.ctx.ai.mode(USER.ilya, "lesson")], ["off", "ask", "off"]);
    mock.store.patchSettings({ aiEnabled: false });
    assert.deepEqual([mock.ctx.ai.mode(USER.kirill, "homework"), mock.ctx.ai.mode(USER.ilya, "homework"), mock.ctx.ai.off(USER.sofia)], ["off", "off", null]);
    // A pick, an edit and the summary ask the answers alone.
    assert.equal(mock.ctx.ai.hasConsent(USER.ilya), true);
  });
});

describe("consent.setAiConsent", () => {
  it("«Разрешаю» against a «no» of a parent or the school — 409, the refusal is always taken", async () => {
    for (const [login, studentId] of [["sofia@example.com", USER.sofia], ["egor@example.com", USER.egor], ["zakhar@example.com", USER.zakhar], ["lev@example.com", USER.orphan]] as const) {
      const mock = await signedIn(login);
      assert.equal((await mock.api.consent.getAiConsent()).canChange, false, login);
      const rows = mock.store.consentAnswers.by("studentId", studentId).length;
      const error = await rejects(mock.api.consent.setAiConsent({ allow: true, version: V }), "aiConsentBlocked", 409);
      assert.equal(error.message, ru.apiStudent.aiConsent.blocked);
      assert.equal(mock.store.consentAnswers.by("studentId", studentId).length, rows);
      assert.equal((await mock.api.consent.setAiConsent({ allow: false, version: V })).mode, "off");
    }
  });

  it("validates its input, belongs to a pupil and is limited to 30 a day — a refusal is not", async () => {
    const mock = await signedIn("timur@example.com");
    for (const input of [undefined, {}, { allow: "yes", version: V }, { allow: true }, { allow: true, version: "latest" }]) {
      await rejects(mock.api.consent.setAiConsent(input as never), "invalidData", 400);
    }
    for (let index = 0; index < 30; index += 1) await mock.api.consent.setAiConsent({ allow: index % 2 === 0, version: V });
    const limited = await rejects(mock.api.consent.setAiConsent({ allow: true, version: V }), "rateLimited", 429);
    assert.equal(limited.message, ru.apiStudent.aiConsent.tooOften);
    assert.equal((await mock.api.consent.setAiConsent({ allow: false, version: V })).mode, "off");
    await mock.signIn(ANNA);
    await rejects(mock.api.consent.getAiConsent(), "unauthorized", 403);
    await rejects(mock.api.consent.setAiConsent({ allow: true, version: V }), "unauthorized", 403);
  });

  it("the same press twice is one row; a changed mind closes the first and is another", async () => {
    const mock = await signedIn(KIRILL);
    const events = await listen(mock);
    const rows = () => mock.store.consentAnswers.by("studentId", USER.kirill).map((row) => [row.aiAllowed, row.endedReason]);
    await mock.api.consent.setAiConsent({ allow: true, version: V });
    mock.clock.advance(20_000);
    await mock.api.consent.setAiConsent({ allow: true, version: V });
    assert.deepEqual(rows(), [[true, null]]);
    await settle();
    assert.deepEqual(events.map((event) => event.kind), ["student-deadlines-changed"]);
    await mock.api.consent.setAiConsent({ allow: false, version: V });
    assert.deepEqual(rows(), [[true, "replaced"], [false, null]]);
  });

  it("writes down the version he was shown; one older than the rules ask for leaves «спросить»", async () => {
    const mock = await signedIn(KIRILL);
    const after = await mock.api.consent.setAiConsent({ allow: true, version: "2026-12-01" });
    assert.equal(mock.store.consentAnswers.by("studentId", USER.kirill)[0]!.version, "2026-12-01");
    assert.equal(after.mode, "ask");
    mock.clock.advance(2 * MINUTE_MS);
    assert.equal((await mock.api.consent.setAiConsent({ allow: true, version: V })).mode, "on");
  });

  it("never names a parent or a teacher to him", async () => {
    for (const login of [ILYA, "sofia@example.com", "lev@example.com"]) {
      const mock = await signedIn(login);
      assert.deepEqual(Object.keys(await mock.api.consent.getAiConsent()).sort(), ["asksAtEntry", "canChange", "decidedAt", "mode", "state"]);
    }
  });
});

describe("consent: who is asked as he comes in (101 §7)", () => {
  const asks = async (mock: TestMock) => (await mock.api.consent.getAiConsent()).asksAtEntry;

  it("of the demo pupils Кирилл alone; an answer of anybody ends it, «no» as well as «yes»", async () => {
    const asked: string[] = [];
    for (const { login, role } of DEMO_PERSONAS) {
      if (role !== "STUDENT") continue;
      if (await asks(await signedIn(login))) asked.push(login);
    }
    assert.deepEqual(asked, [KIRILL]);

    const own = await signedIn(KIRILL);
    assert.equal((await own.api.consent.setAiConsent({ allow: false, version: V })).asksAtEntry, false);
    assert.equal(await asks(own), false);
    for (const answer of [(mock: TestMock) => parentSays(mock, USER.kirill, true), (mock: TestMock) => parentSays(mock, USER.kirill, false), (mock: TestMock) => schoolSays(mock, USER.kirill, "under-age")]) {
      const mock = await signedIn(KIRILL);
      answer(mock);
      assert.equal(await asks(mock), false);
    }
  });

  it("nobody while the AI is off for everybody; the lessons alone do not decide; asked when it is on again", async () => {
    const mock = await signedIn(KIRILL);
    mock.store.patchSettings({ lessonCheckEnabled: false });
    assert.equal(await asks(mock), true);
    mock.store.patchSettings({ aiEnabled: false });
    assert.deepEqual([await asks(mock), (await mock.api.consent.getAiConsent()).mode], [false, "ask"]);
    mock.store.patchSettings({ aiEnabled: true });
    assert.equal(await asks(mock), true);
  });

  it("the only permission is cancelled: he is asked anew", async () => {
    const mock = await signedIn("polina@example.com");
    assert.equal(await asks(mock), false);
    const answer = mock.store.consentAnswers.by("studentId", USER.polina)[0]!;
    assert.equal(mock.ctx.consent.cancel(USER.polina, answer.id, "Анна Петрова"), true);
    assert.equal(await asks(mock), true);
  });
});

describe("consent: a job asks again before it runs", () => {
  it("a homework check in the queue ends without a word of failure and without a journal row", async () => {
    const mock = await signedIn(ILYA);
    const { check } = await mock.api.studentWork.startHomeworkCheck("hw_ilya_today");
    const [events, journal] = [mock.store.progressEvents.size, mock.store.auditLogs.size];
    parentSays(mock, USER.ilya, false);
    mock.clock.advance(5 * MINUTE_MS);
    const page = await mock.api.studentWork.getLatestHomeworkCheck("hw_ilya_today");
    assert.equal(mock.store.homeworkChecks.get(check.id)!.status, "FAILED");
    assert.equal(mock.store.homeworkChecks.get(check.id)!.activeSlot, null);
    assert.equal(page.check?.results.length ?? 0, 0);
    assert.deepEqual([mock.store.progressEvents.size, mock.store.auditLogs.size], [events, journal]);
    const page2 = await mock.api.studentWork.getHomework("hw_ilya_today");
    assert.deepEqual([page2.aiMode, page2.aiOff], ["off", { by: "parent" }]);
  });

  it("a solution at a lesson is taken all the same: the teacher will look at it", async () => {
    const mock = await signedIn(DASHA);
    mock.clock.advance(12 * MINUTE_MS);
    await mock.api.studentWork.joinLesson("les_dasha_soon");
    const item = "li_les_dasha_soon_dasha_401";
    const { submission } = await mock.api.studentWork.submitLessonItem("les_dasha_soon", item, [{ uri: "file:///1.jpg", name: "1.jpg", mimeType: "image/jpeg", size: 200_000 }]);
    assert.equal(submission.status, "PENDING");
    parentSays(mock, USER.dasha, false);
    mock.clock.advance(5 * MINUTE_MS);
    const state = await mock.api.studentWork.getLiveLesson();
    const after = state.active!.items.find((entry) => entry.id === item)!.submission!;
    assert.deepEqual([after.status, after.verdict, after.checkSkipped, after.errorCode], ["DONE", "UNCERTAIN", true, null]);
  });

  it("nothing goes to the AI of a pupil who has not answered: a check is refused, the photos stay", async () => {
    const mock = await signedIn(KIRILL);
    const homework = mock.store.homeworks.by("studentId", USER.kirill)[0]!.id;
    await mock.api.studentWork.uploadHomeworkPhotos(homework, [{ uri: "file:///1.jpg", name: "1.jpg", mimeType: "image/jpeg", size: 200_000 }]);
    const error = await rejects(mock.api.studentWork.startHomeworkCheck(homework), "noConsent", 409);
    assert.equal(error.message, ru.apiStudent.homeworkChecks.noConsent);
    assert.equal(mock.store.homeworkPhotos.by("assignmentId", homework).length, 1);
    await mock.api.consent.setAiConsent({ allow: true, version: V });
    assert.equal((await mock.api.studentWork.startHomeworkCheck(homework)).check.status, "PENDING");
  });
});

describe("consent: what the AI wrote is erased (100 §4.3)", () => {
  it("at once for a «no» of a parent and of the school; marks, comments and the kind of a mistake stay", () => {
    for (const refuse of [(mock: TestMock) => parentSays(mock, USER.ilya, false), (mock: TestMock) => schoolSays(mock, USER.ilya, "parent-asked")]) {
      const mock = fixtures();
      const before = traces(mock, USER.ilya);
      assert.ok(before.portrait !== null && before.analysis > 0);
      refuse(mock);
      assert.deepEqual(traces(mock, USER.ilya), { ...before, portrait: null, analysis: 0 });
    }
  });

  it("a week after his own «no», by the sweep; turned on again within the week nothing is lost", async () => {
    const mock = await signedIn("sasha@example.com");
    const before = traces(mock, USER.sasha);
    assert.ok(before.analysis > 0);
    mock.clock.advance(5 * DAY_MS);
    await mock.signIn("sasha@example.com");
    assert.deepEqual(traces(mock, USER.sasha), before);
    mock.clock.advance(1 * DAY_MS + 2 * HOUR_MS);
    await mock.signIn("sasha@example.com");
    assert.equal(traces(mock, USER.sasha).analysis, 0);

    const again = await signedIn("sasha@example.com");
    await again.api.consent.setAiConsent({ allow: true, version: V });
    again.clock.advance(8 * DAY_MS);
    await again.signIn("sasha@example.com");
    assert.equal(traces(again, USER.sasha).analysis, before.analysis);
  });

  it("Demo data: «a week later» for one pupil does the same at once", () => {
    const mock = fixtures();
    mock.api.controls.consentWeekLater(USER.sasha);
    assert.equal(traces(mock, USER.sasha).analysis, 0);
    assert.ok(traces(mock, USER.ilya).analysis > 0);
  });

  it("the summary that was being written when the «no» came is not stored", async () => {
    const mock = await signedIn(ANNA);
    await mock.api.teacherStudents.requestStudentPortrait(USER.ilya, true);
    parentSays(mock, USER.ilya, false);
    mock.clock.advance(5 * MINUTE_MS);
    const portrait = await mock.api.teacherStudents.getStudentPortrait(USER.ilya);
    assert.equal(portrait.portrait, null);
    assert.equal(mock.store.profiles.findUnique("userId", USER.ilya)!.aiPortrait, null);
    assert.equal((await mock.api.teacherStudents.getStudentOverview(USER.ilya)).aiConsent, false);
    await rejects(mock.api.teacherStudents.requestStudentPortrait(USER.ilya, true), "noConsent", 409);
    assert.deepEqual(await mock.api.teacherStudents.requestStudentPortrait(USER.ilya), { pending: false });
  });
});

describe("consent: what a teacher does", () => {
  it("turns the AI off with a reason; «ещё нет 14» also ends the pupil's own permission: turned on again he is asked anew", async () => {
    const mock = await signedIn(ANNA);
    await rejects(mock.api.consent.turnStudentAiOff(USER.maria, "because" as never), "invalidData", 400);
    await rejects(mock.api.consent.turnStudentAiOff("usr_nobody", "under-age"), "studentNotFound", 404);
    const off = await mock.api.consent.turnStudentAiOff(USER.maria, "under-age");
    assert.deepEqual([off.ai, off.answers.map((row) => [row.givenBy, row.reason, row.signerName])], ["off", [["school", "under-age", "Анна Петрова"]]]);
    const on = await mock.api.consent.cancelConsentAnswer(USER.maria, off.answers[0]!.id);
    assert.deepEqual([on.ai, on.answers], ["ask", []]);

    // «Попросил родитель»: his own permission waits under it and is back when it goes.
    const dasha = await mock.api.consent.turnStudentAiOff(USER.dasha, "parent-asked");
    assert.equal(dasha.ai, "off");
    const school = dasha.answers.find((row) => row.givenBy === "school")!;
    assert.equal((await mock.api.consent.cancelConsentAnswer(USER.dasha, school.id)).ai, "on");
  });

  it("cancels the parent's answer: the earlier one is back in force, the old link is dead, a second cancel is 409", async () => {
    const mock = await signedIn(ANNA);
    const before = await mock.api.consent.getStudentConsent(USER.sofia);
    const answer = before.answers.find((row) => row.givenBy === "parent")!;
    assert.deepEqual([before.ai, answer.aiAllowed], ["off", false]);
    const oldToken = link(mock, USER.sofia).parentToken;
    const after = await mock.api.consent.cancelConsentAnswer(USER.sofia, answer.id);
    assert.deepEqual([after.ai, after.answers.map((row) => row.aiAllowed), after.link?.sentAt ?? null], ["on", [true], null]);
    assert.notEqual(after.parentLink, before.parentLink);
    assert.equal(mock.ctx.consent.record({ studentId: USER.sofia, givenBy: "parent", signerName: "Мама", aiAllowed: false, token: oldToken }), "missing");
    assert.equal((await mock.api.consent.getStudentConsent(USER.sofia)).ai, "on");
    const error = await rejects(mock.api.consent.cancelConsentAnswer(USER.sofia, answer.id), "consentChanged", 409);
    assert.equal(error.message, ru.consent.teacher.changedMeanwhile);
    // The answer of the pupil himself is not a teacher's to cancel.
    const own = (await mock.api.consent.getStudentConsent(USER.maria)).answers[0]!;
    await rejects(mock.api.consent.cancelConsentAnswer(USER.maria, own.id), "consentChanged", 409);
  });

  it("cancelling a «yes» that stands on a «no» brings the «no» back — and erases", async () => {
    const mock = await signedIn(ANNA);
    const view = await mock.api.consent.getStudentConsent(USER.ilya);
    const after = await mock.api.consent.cancelConsentAnswer(USER.ilya, view.answers[0]!.id);
    assert.deepEqual([after.ai, after.answers.map((row) => row.aiAllowed)], ["off", [false]]);
    assert.deepEqual([traces(mock, USER.ilya).portrait, traces(mock, USER.ilya).analysis], [null, 0]);
  });

  it("the parent's own «no» stays blocked on the pupil's phone, and is his to change from another one", () => {
    const mock = fixtures();
    assert.equal(parentSays(mock, USER.sofia, true, { studentDevice: true }), "blocked");
    assert.equal(parentSays(mock, USER.sofia, true), "saved");
    assert.equal(mock.ctx.consent.of(USER.sofia).ai, "on");
  });

  it("one link of a pupil for both staff roles; it is in no list, no journal row, no notification and no event", async () => {
    const mock = await signedIn(ANNA);
    const events = await listen(mock);
    const view = await mock.api.consent.getStudentConsent(USER.timur);
    const token = view.parentLink.split("/").at(-1)!;
    assert.ok(token.length === 12 && [...token].every((letter) => CONSENT_TOKEN_ALPHABET.includes(letter)));
    await mock.api.consent.markConsentLinkSent(USER.timur, "link");
    const { student } = await mock.api.teacherStudents.createStudent({ name: "Глеб Орлов", login: "gleb.orlov", password: "Orlov-beku4725" });
    await mock.api.teacherStudents.deleteStudent(USER.zakhar).catch(() => undefined);
    await settle();
    const list = await mock.api.consent.listStudentConsents({ scope: "all" });
    const tokens = mock.store.consentLinks.all().map((row) => row.parentToken);
    assert.ok(tokens.includes(token) && tokens.includes(student.parentLink!.split("/").at(-1)!));
    const said = JSON.stringify([list, events, mock.store.auditLogs.all(), mock.store.notifications.all()]);
    for (const secret of tokens) assert.equal(said.includes(secret), false);
    assert.equal(said.includes("/s/"), false);
    await mock.signIn(DEV);
    assert.equal((await mock.api.consent.getStudentConsent(USER.timur)).parentLink, view.parentLink);
    await mock.signIn(ILYA);
    await rejects(mock.api.consent.getStudentConsent(USER.timur), "unauthorized", 403);
    await rejects(mock.api.consent.listStudentConsents(), "unauthorized", 403);
  });

  it("the list: whose parent has not answered first, the counters, the search and the portions", async () => {
    const mock = await signedIn(ANNA);
    const page = await mock.api.consent.listStudentConsents();
    const { aiOff, ...counts } = page.counts;
    assert.deepEqual([page.scope, counts, page.total, page.answered], ["favorites", { favorites: 9, all: 15 }, 9, 5]);
    assert.equal(aiOff, page.students.filter((row) => row.ai === "off").length);
    // Мария was written to five days ago: it is time to remind.
    assert.deepEqual([page.students[0]!.id, page.students[0]!.parent], [USER.maria, "remind"]);
    const answered = page.students.findIndex((row) => row.parent === "answered");
    assert.ok(page.students.slice(answered).every((row) => row.parent === "answered"));
    assert.deepEqual((await mock.api.teacherStudents.listStudents()).consents, { answered: 5, total: 9 });
    const all = await mock.api.consent.listStudentConsents({ scope: "all" });
    assert.deepEqual([all.total, all.answered, all.nextShow], [15, 6, null]);
    const found = await mock.api.consent.listStudentConsents({ q: "Егор" });
    assert.deepEqual([found.scope, found.students.every((row) => row.name.includes("Егор") && row.login !== null)], ["all", true]);
    // The figure of the filter is of the scope: a search does not change it.
    assert.equal(found.counts.aiOff, all.counts.aiOff);
  });

  // Round 9: who has answered since yesterday is looked for first, and whose parent is silent since October before whose since Monday.
  it("the order inside a state is by time; who works without the AI is a list of its own", async () => {
    const mock = await signedIn(ANNA);
    const list = (ai?: "off", show?: number) => mock.api.consent.listStudentConsents({ scope: "all", ...(ai ? { ai } : {}), ...(show ? { show } : {}) });
    const all = await list();
    const answeredAt = all.students.filter((row) => row.parent === "answered").map((row) => row.answers.find((answer) => answer.givenBy === "parent")!.createdAt);
    assert.deepEqual(answeredAt, [...answeredAt].sort().reverse());
    const writtenAt = all.students.filter((row) => row.parent === "waiting").map(({ link }) => [link!.sentAt!, link!.remindedAt ?? ""].sort().at(-1)!);
    assert.deepEqual(writtenAt, [...writtenAt].sort());

    const without = await list("off");
    assert.ok(without.total > 0 && without.total < all.total);
    assert.deepEqual([without.students.every((row) => row.ai === "off"), without.total, without.counts], [true, all.counts.aiOff, all.counts]);

    // The parent of Кирилл answers today: he is the first of those who have.
    mock.api.controls.set("parentAnswer", "withAi");
    await mock.api.consent.markConsentLinkSent(USER.kirill, "link");
    mock.clock.advance(PARENT_ANSWERS_AFTER_MS);
    await settle();
    assert.equal((await list()).students.find((row) => row.parent === "answered")?.id, USER.kirill);
  });

  // Two «Вера Гришина» of a big school: one was among his students, and nothing said that there is another (round 9).
  it("a namesake has the login wherever the other one is: in no list beside him, and on his page", async () => {
    const mock = await signedIn(ANNA);
    const { q } = mock.ctx;
    const near = q.callsFocusIds(q.user(USER.anna)!);
    const far = q.allStudents().find((student) => !near.has(student.id) && q.namesakeLogin(student.id) === null && student.name.includes("е"))!;
    const { student } = await mock.api.teacherStudents.createStudent({ name: `  ${far.name.replace("е", "ё")} `, login: "the.second", password: "Orlov-beku4725" });
    assert.deepEqual([far.id, student.id, USER.maria, "nobody"].map((id) => q.namesakeLogin(id)), [far.email, student.email, null, null]);
    assert.equal((await mock.api.consent.getStudentConsent(far.id)).login, far.email);
    const favorites = await mock.api.consent.listStudentConsents({ scope: "favorites" });
    const alone = favorites.students.find((row) => row.id === student.id);
    assert.deepEqual([alone?.login, favorites.students.some((row) => row.id === far.id)], [student.email, false]);
  });
});

describe("consent: the message to the parent and the parent of the demo", () => {
  it("sent is seen by every teacher; a reminder keeps who sent it first", async () => {
    const mock = await signedIn(ANNA);
    mock.api.controls.set("parentAnswer", "silent");
    const sent = await mock.api.consent.markConsentLinkSent(USER.timur, "link");
    assert.deepEqual([sent.parent, sent.link], ["waiting", { sentAt: TEST_T0, sentByName: "Анна Петрова", remindedAt: null }]);
    await mock.signIn("teacher2@example.com");
    mock.clock.advance(4 * DAY_MS);
    await mock.signIn("teacher2@example.com");
    assert.equal((await mock.api.consent.getStudentConsent(USER.timur)).parent, "remind");
    const reminded = await mock.api.consent.markConsentLinkSent(USER.timur, "reminder");
    assert.deepEqual([reminded.parent, reminded.link?.sentByName, reminded.link?.remindedAt], ["waiting", "Анна Петрова", new Date(T0 + 4 * DAY_MS).toISOString()]);
  });

  it("answers 45 s after the link was sent, once, as Demo data says — on the open card, without a touch", async () => {
    for (const [answer, ai] of [["withAi", "on"], ["withoutAi", "off"]] as const) {
      const mock = await signedIn(ANNA);
      mock.api.controls.set("parentAnswer", answer);
      const events = await listen(mock);
      await mock.api.consent.markConsentLinkSent(USER.timur, "link");
      mock.clock.advance(PARENT_ANSWERS_AFTER_MS - 1);
      await settle();
      assert.equal((await mock.api.consent.getStudentConsent(USER.timur)).parent, "waiting");
      events.length = 0;
      mock.clock.advance(1);
      await settle();
      assert.deepEqual(events.filter((event) => event.kind === "student-deadlines-changed").length, 1, "the page that is open hears it");
      const view = await mock.api.consent.getStudentConsent(USER.timur);
      // His own «yes» stands beside it: he has been in and was asked.
      assert.deepEqual([view.ai, view.parent, view.answers.map((entry) => entry.givenBy).sort()], [ai, "answered", ["parent", "student"]]);
    }
  });

  it("says nothing when he is silent, when he has answered already and by a link that was cancelled meanwhile", async () => {
    const mock = await signedIn(ANNA);
    mock.api.controls.set("parentAnswer", "silent");
    await mock.api.consent.markConsentLinkSent(USER.timur, "link");
    mock.clock.advance(HOUR_MS);
    assert.equal((await mock.api.consent.getStudentConsent(USER.timur)).parent, "waiting");

    mock.api.controls.set("parentAnswer", "withAi");
    await mock.api.consent.markConsentLinkSent(USER.sofia, "link");
    const view = await mock.api.consent.getStudentConsent(USER.sofia);
    assert.equal(mock.ctx.jobs.pending(USER.sofia).length, 0);
    await mock.api.consent.cancelConsentAnswer(USER.sofia, view.answers[0]!.id);
    mock.clock.advance(HOUR_MS);
    assert.equal((await mock.api.consent.getStudentConsent(USER.sofia)).answers.length, 1);
  });

  it("Demo data: a withdrawal needs an answer to withdraw — and is written down to the one who gave it", () => {
    const mock = fixtures();
    const { controls } = mock.api;
    const rows = (id: string) => mock.store.consentAnswers.by("studentId", id).length;
    // No parent has answered for Тимур, and Егор's mother has withdrawn already: the site has nobody to write it down to, or nothing to change.
    for (const [id, row] of [[USER.timur, 2], [USER.egor, 8]] as const) {
      const before = rows(id);
      assert.deepEqual([controls.parentCanWithdraw(id), controls.answerAsParent(id, "withdraw"), controls.consentRow(id), rows(id)], [false, "missing", row, before]);
      assert.equal(controls.answerAsParent(id, "withdraw", { studentDevice: true }), "missing");
    }
    // His only answer was cancelled by a teacher: it never was.
    assert.equal(controls.answerAsParent(USER.egor2, "withdraw"), "missing");
    assert.deepEqual([controls.parentCanWithdraw(USER.ilya), controls.answerAsParent(USER.ilya, "withdraw", { studentDevice: true }), controls.consentRow(USER.ilya)], [true, "saved", 8]);
    assert.equal(mock.store.consentAnswers.by("studentId", USER.ilya).at(-1)!.signerName, "Ольга Смирнова");
  });

  it("Demo data: the parent of a pupil answers now, withdraws, and may do it on the pupil's phone", () => {
    const mock = fixtures();
    assert.equal(mock.api.controls.answerAsParent(USER.maria, "withAi", { studentDevice: true }), "saved");
    assert.deepEqual([mock.api.controls.consentRow(USER.maria), mock.store.consentAnswers.by("studentId", USER.maria).at(-1)!.studentDevice], [5, true]);
    mock.clock.advance(2 * MINUTE_MS);
    assert.equal(mock.api.controls.answerAsParent(USER.maria, "withdraw"), "saved");
    assert.equal(mock.api.controls.consentRow(USER.maria), 8);
  });
});

describe("consent: a pupil comes and goes", () => {
  it("a new pupil has a link nobody has sent, and is asked", async () => {
    const mock = await signedIn(ANNA);
    const { student } = await mock.api.teacherStudents.createStudent({ name: "Глеб Орлов", login: "gleb.orlov", password: "Orlov-beku4725" });
    const view = await mock.api.consent.getStudentConsent(student.id);
    assert.deepEqual([view.ai, view.parent, view.answers, view.link?.sentAt, view.parentLink], ["ask", "not-sent", [], null, student.parentLink]);
  });

  it("deleted: his answers end that day, keep his name, and go after three years; the link is gone", async () => {
    const mock = await signedIn(DEV);
    const open = mock.store.consentAnswers.by("studentId", USER.artem).filter((row) => row.endedAt === null).map((row) => row.id);
    assert.equal(open.length, 2);
    await mock.api.teacherStudents.deleteStudent(USER.artem);
    assert.equal(mock.store.consentLinks.get(USER.artem), undefined);
    for (const id of open) {
      const row = mock.store.consentAnswers.get(id)!;
      assert.deepEqual([row.studentId, row.studentName, row.endedReason, row.endedAt], [null, "Артём Кузнецов", "account-deleted", TEST_T0]);
    }
    mock.ctx.consent.sweep(T0 + 3 * 365 * DAY_MS - DAY_MS);
    assert.ok(mock.store.consentAnswers.get(open[0]!));
    mock.ctx.consent.sweep(T0 + 3 * 366 * DAY_MS);
    assert.equal(mock.store.consentAnswers.get(open[0]!), undefined);
  });

  it("everything survives a restart of the app", async () => {
    const first = await signedIn(ANNA);
    await first.api.consent.markConsentLinkSent(USER.timur, "link");
    const parentLink = (await first.api.consent.getStudentConsent(USER.timur)).parentLink;
    await first.api.flush();
    first.api.dispose();
    first.clock.advance(MINUTE_MS);
    const second = createTestMock({ consents: "fixtures", storage: first.storage, clock: first.clock });
    await second.api.ready();
    await second.signIn(ANNA);
    const view = await second.api.consent.getStudentConsent(USER.timur);
    assert.equal(view.parentLink, parentLink);
    // The parent's answer is a stored job: it is not lost with the timer.
    assert.equal(view.parent, "answered");
  });

  it("erasing is of one pupil", () => {
    const mock = fixtures();
    const [maria, polina] = [traces(mock, USER.maria), traces(mock, USER.polina)];
    parentSays(mock, USER.ilya, false);
    assert.deepEqual([traces(mock, USER.maria), traces(mock, USER.polina)], [maria, polina]);
  });
});
