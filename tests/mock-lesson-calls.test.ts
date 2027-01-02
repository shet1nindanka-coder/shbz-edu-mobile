// The lesson video call on the mock (docs/spec/95-sync-lesson-call.md §3.2, §3.5; 96 R6 – R10): who may enter and when,
// passes and seats, moderation, the journal, what ends a call. The scripted people: tests/mock-lesson-call-script.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LessonCallPage } from "../src/api/types";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { CALL_ROOM_TIMINGS } from "../src/mock/rules/lesson-call";
import type { TestMock } from "../src/mock/testing";
import { LIVE, LOGIN, SOON, callMock, enter, inside, rejectsWith, settle, userOf } from "./mock-lesson-call-support";

const DEVICE = "device_of_the_test";

async function pageOf(mock: TestMock, login: string, lessonId: string = LIVE): Promise<LessonCallPage> {
  mock.signOut();
  await mock.signIn(login);
  return mock.api.lessonCalls.getCall(lessonId);
}

const journal = (mock: TestMock, action: string) => mock.store.auditLogs.filter((row) => row.action === action && row.createdAt >= new Date(mock.store.meta.t0).toISOString());

describe("who the call is open for (95 §3.5.1)", () => {
  it("the leaders and the developer lead it, the participants are students", async () => {
    const mock = callMock();
    for (const [login, role] of [[LOGIN.anna, "leader"], [LOGIN.igor, "leader"], [LOGIN.dev, "leader"], [LOGIN.artem, "student"]] as const) {
      const page = await pageOf(mock, login);
      assert.deepEqual([page.role, page.phase, page.enabled], [role, "open", true], login);
      assert.equal(page.title, "Открытое занятие · Логарифмические уравнения");
    }
  });

  it("a foreign teacher, a student outside the lesson, a pending request, a homework draft: 404", async () => {
    const mock = callMock();
    for (const login of [LOGIN.olga, LOGIN.dasha, LOGIN.maria]) {
      mock.signOut();
      await mock.signIn(login);
      await rejectsWith(mock.api.lessonCalls.getCall(LIVE), "lessonNotFound", 404);
      await rejectsWith(mock.api.lessonCalls.issueCallToken(LIVE, { device: DEVICE }), "lessonNotFound", 404);
    }
    mock.signOut();
    await mock.signIn(LOGIN.dev);
    for (const id of ["hp_ready", "les_nope", "", "x".repeat(65)]) await rejectsWith(mock.api.lessonCalls.getCall(id), "lessonNotFound", 404);
  });

  it("the switch: off, the chosen teachers, all; without the video server there are no calls", async () => {
    const mock = callMock();
    const enabled = async () => (await mock.api.lessonCalls.getCall(LIVE)).enabled;
    await mock.signIn(LOGIN.artem);
    assert.equal(await enabled(), true);
    mock.store.patchSettings({ lessonCallsMode: "off" });
    assert.equal(await enabled(), false);
    mock.store.patchSettings({ lessonCallsMode: "selected", lessonCallTeacherIds: "usr_olga" });
    assert.equal(await enabled(), false);
    // One of the leaders is enough.
    mock.store.patchSettings({ lessonCallTeacherIds: "usr_olga,usr_igor" });
    assert.equal(await enabled(), true);
    mock.store.patchControls({ videoServer: "off" });
    const page = await mock.api.lessonCalls.getCall(LIVE);
    assert.deepEqual([page.enabled, page.people, page.removed, page.blocked, page.myDevice], [false, [], [], false, null]);
    await rejectsWith(mock.api.lessonCalls.issueCallToken(LIVE, { device: DEVICE }), "lessonCallDisabled", 409);
    await rejectsWith(mock.api.lessonCalls.reportCallFailure(LIVE, { reason: "network", client: "x" }), "lessonCallDisabled", 409);
  });

  it("opens 30 minutes before the start for a leader and 5 for a student, closes 20 minutes after the end", async () => {
    const mock = callMock();
    const phase = async (login: string) => (await pageOf(mock, login, SOON)).phase;
    assert.deepEqual([await phase(LOGIN.anna), await phase(LOGIN.dasha)], ["open", "upcoming"]);
    await rejectsWith(mock.api.lessonCalls.issueCallToken(SOON, { device: DEVICE }), "lessonCallNotOpenYet", 409);
    mock.clock.advance(5 * MINUTE_MS);
    assert.equal(await phase(LOGIN.dasha), "open");
    mock.clock.advance((5 + 30 + 20) * MINUTE_MS);
    assert.deepEqual([await phase(LOGIN.anna), await phase(LOGIN.dasha)], ["closed", "closed"]);
    await rejectsWith(mock.api.lessonCalls.issueCallToken(SOON, { device: DEVICE }), "lessonCallClosed", 410);
    const { opensAt, closesAt } = await pageOf(mock, LOGIN.dasha, SOON);
    assert.equal(Date.parse(closesAt ?? "") - Date.parse(opensAt ?? ""), (5 + 30 + 20) * MINUTE_MS);
  });

  it("the fixtures show every phase, and both lesson pages carry the call", async () => {
    const mock = callMock();
    const seen: Record<string, string> = {};
    await mock.signIn(LOGIN.anna);
    for (const id of [LIVE, "les_ilya_tomorrow", "les_unscheduled", "les_g_unfinalized"]) seen[id] = (await mock.api.lessonCalls.getCall(id)).phase;
    assert.deepEqual(seen, { les_live: "open", les_ilya_tomorrow: "upcoming", les_unscheduled: "unscheduled", les_g_unfinalized: "closed" });
    await rejectsWith(mock.api.lessonCalls.issueCallToken("les_unscheduled", { device: DEVICE }), "lessonCallUnscheduled", 409);

    const board = await mock.api.planner.getLessonBoard(LIVE);
    assert.deepEqual([board.call?.role, board.call?.phase], ["leader", "open"]);
    mock.signOut();
    await mock.signIn(LOGIN.artem);
    const lesson = await mock.api.studentWork.getLiveLesson();
    assert.deepEqual([lesson.active?.call?.role, lesson.active?.call?.phase], ["student", "open"]);
    mock.store.patchSettings({ lessonCallsMode: "off" });
    assert.equal((await mock.api.studentWork.getLiveLesson()).active?.call, null);
  });

  it("refuses in the order of the site: lesson, switch, rights, window, body", async () => {
    const mock = callMock();
    mock.store.patchSettings({ lessonCallsMode: "off" });
    await mock.signIn(LOGIN.dasha);
    const bad = { userId: "?", action: "dance" as "mute" };
    await rejectsWith(mock.api.lessonCalls.moderateCall(LIVE, bad), "lessonNotFound", 404);
    await rejectsWith(mock.api.lessonCalls.moderateCall(SOON, bad), "lessonCallDisabled", 409);
    mock.store.patchSettings({ lessonCallsMode: "all" });
    await rejectsWith(mock.api.lessonCalls.moderateCall(SOON, bad), "lessonCallLeaderOnly", 403);
    mock.signOut();
    await mock.signIn(LOGIN.anna);
    await rejectsWith(mock.api.lessonCalls.moderateCall("les_ilya_tomorrow", bad), "lessonCallNotOpenYet", 409);
    await rejectsWith(mock.api.lessonCalls.moderateCall(LIVE, bad), "invalidData", 400);
    for (const device of ["", "abc", "a b c d", "x".repeat(41)]) await rejectsWith(mock.api.lessonCalls.issueCallToken(LIVE, { device }), "invalidData", 400);
  });

  it("limits the requests of a user", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.artem);
    mock.api.controls.exhaust("api:lesson-call-state", "usr_artem");
    assert.ok((await rejectsWith(mock.api.lessonCalls.getCall(LIVE), "rateLimited", 429)).retryAfterSeconds);
    mock.api.controls.exhaust("api:lesson-call-token", "usr_artem");
    await rejectsWith(mock.api.lessonCalls.issueCallToken(LIVE, { device: DEVICE }), "rateLimited", 429);
  });
});

describe("a pass (95 §3.5.2)", () => {
  it("lets one in once, for 90 seconds, and marks the student present", async () => {
    const mock = callMock();
    const row = () => mock.store.participants.by("lessonId", LIVE).find((participant) => participant.studentId === "usr_kirill");
    const updatedAt = row()?.updatedAt;
    assert.deepEqual([row()?.joinedAt, row()?.attendance], [null, "UNKNOWN"]);
    const pass = mock.ctx.lessonCalls.issuePass(userOf(mock, "usr_kirill"), LIVE, { device: DEVICE, takeover: false });
    assert.equal(pass.url, "mock-call://mock-les_live");
    assert.ok(row()?.joinedAt);
    assert.deepEqual([row()?.attendance, row()?.updatedAt], ["PRESENT", updatedAt]);

    const late = mock.ctx.lessonCalls.connect(LIVE, pass);
    mock.clock.advance(CALL_ROOM_TIMINGS.passMs);
    await rejectsWith(late, "network", 0);
    const again = mock.ctx.lessonCalls.connect(LIVE, pass);
    mock.clock.advance(CALL_ROOM_TIMINGS.mediaConnectMs);
    await rejectsWith(again, "network");
  });

  it("a pass of a leader marks nobody", async () => {
    const mock = callMock();
    const before = JSON.stringify(mock.store.participants.by("lessonId", LIVE));
    await enter(mock, "usr_anna");
    assert.equal(JSON.stringify(mock.store.participants.by("lessonId", LIVE)), before);
  });

  it("one person is in the call on one device; a takeover moves it", async () => {
    const mock = callMock();
    const phone = await enter(mock, "usr_artem", LIVE, { device: "phone" });
    mock.signOut();
    await mock.signIn(LOGIN.artem);
    assert.equal((await mock.api.lessonCalls.getCall(LIVE)).myDevice, "phone");
    // The same phone after a restart of the app.
    await mock.api.lessonCalls.issueCallToken(LIVE, { device: "phone" });
    await rejectsWith(mock.api.lessonCalls.issueCallToken(LIVE, { device: "tablet" }), "lessonCallElsewhere", 409);
    const tablet = await enter(mock, "usr_artem", LIVE, { device: "tablet", takeover: true });
    assert.deepEqual(phone.ends(), ["moved"]);
    assert.deepEqual(tablet.ends(), []);
    assert.equal((await mock.api.lessonCalls.getCall(LIVE)).myDevice, "tablet");
  });

  it("twelve seats: a promised one counts for 90 seconds, a leader always enters", async () => {
    const mock = callMock({ latency: 0 });
    // Fourteen students in the lesson, nobody scripted: only the promised seats count.
    mock.store.patchControls({ callScript: false });
    const sample = mock.store.participants.by("lessonId", LIVE)[0]!;
    const lessonStudents = new Set(mock.store.participants.by("lessonId", LIVE).map((row) => row.studentId));
    for (const student of mock.ctx.q.allStudents().filter(({ id }) => !lessonStudents.has(id)).slice(0, 11)) {
      mock.store.participants.insert({ ...sample, id: `lp_seat_${student.id}`, studentId: student.id });
    }
    const students = mock.store.participants.by("lessonId", LIVE).map((row) => row.studentId);
    assert.equal(students.length, 14);
    const pass = (id: string) => mock.ctx.lessonCalls.issuePass(userOf(mock, id), LIVE, { device: DEVICE, takeover: false });
    for (const id of students.slice(0, 11)) pass(id);
    // Eleven students: the twelfth seat is the leader's.
    await rejectsWith((async () => pass(students[11]!))(), "lessonCallFull", 409);
    // Somebody who already has a seat asks again: a reload is not a new person.
    pass(students[0]!);
    pass("usr_anna");
    pass("usr_igor");
    mock.clock.advance(CALL_ROOM_TIMINGS.passMs);
    pass(students[11]!);
  });

  it("the outcomes of «Демо-данные» come once; the video server is down until it is turned on", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.artem);
    const ask = (takeover = false) => mock.api.lessonCalls.issueCallToken(LIVE, { device: DEVICE, takeover });
    for (const [outcome, code, status] of [
      ["full", "lessonCallFull", 409],
      ["elsewhere", "lessonCallElsewhere", 409],
      ["removed", "lessonCallRemoved", 409],
      ["closed", "lessonCallClosed", 410],
    ] as const) {
      mock.api.controls.set("callNextJoin", outcome);
      await rejectsWith(ask(), code, status);
      assert.equal(mock.api.controls.get().callNextJoin, null);
      await ask(outcome === "elsewhere");
    }
    // «network» is a network that lets no media through: the pass is given, and it is the connection that fails, once.
    mock.api.controls.set("callNextJoin", "network");
    for (const works of [false, true]) {
      const connection = mock.ctx.lessonCalls.connect(LIVE, await ask()).then(() => true, () => false);
      mock.clock.advance(CALL_ROOM_TIMINGS.mediaConnectMs);
      assert.equal(await connection, works);
    }
    mock.api.controls.set("videoServer", "down");
    const error = await rejectsWith(ask(), "lessonCallServerDown", 503);
    assert.equal(error.retryAfterSeconds, undefined);
    await rejectsWith(ask(), "lessonCallServerDown", 503);
    // Who is inside is not known then; the page itself still opens.
    assert.deepEqual((await mock.api.lessonCalls.getCall(LIVE)).people, []);
  });
});

describe("the leader and his students (95 §3.5.3, §3.5.5)", () => {
  it("removes a student who is not in the call, too, and lets him back; both are in the journal", async () => {
    const mock = callMock();
    const { lessonCalls } = mock.api;
    await mock.signIn(LOGIN.anna);
    const row = () => mock.store.participants.by("lessonId", LIVE).find((participant) => participant.studentId === "usr_polina")!;
    const { updatedAt } = row();
    await lessonCalls.moderateCall(LIVE, { userId: "usr_polina", action: "remove" });
    assert.equal(row().updatedAt, updatedAt);
    assert.deepEqual((await lessonCalls.getCall(LIVE)).removed, [{ id: "usr_polina", name: "Полина Морозова" }]);

    const student = await pageOf(mock, LOGIN.polina);
    assert.deepEqual([student.blocked, student.removed], [true, []]);
    await rejectsWith(lessonCalls.issueCallToken(LIVE, { device: DEVICE }), "lessonCallRemoved", 409);

    mock.signOut();
    await mock.signIn(LOGIN.anna);
    await lessonCalls.moderateCall(LIVE, { userId: "usr_polina", action: "allow" });
    await rejectsWith(lessonCalls.moderateCall(LIVE, { userId: "usr_polina", action: "allow" }), "lessonCallNotInCall", 409);
    assert.equal((await pageOf(mock, LOGIN.polina)).blocked, false);

    const [removed] = journal(mock, "lesson.call_remove");
    const [allowed] = journal(mock, "lesson.call_allow");
    assert.deepEqual([removed?.summary, removed?.targetType, removed?.targetId], ["Ученик удалён из видеозвонка: Полина Морозова", "Lesson", LIVE]);
    assert.equal((removed?.meta as { studentId?: string }).studentId, "usr_polina");
    assert.equal(allowed?.actorId, "usr_anna");
  });

  it("a removal is forgotten after 12 hours", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.anna);
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_polina", action: "remove" });
    mock.clock.advance(12 * 60 * MINUTE_MS - 1);
    assert.equal((await pageOf(mock, LOGIN.polina)).blocked, true);
    mock.clock.advance(1);
    assert.equal((await pageOf(mock, LOGIN.polina)).blocked, false);
  });

  it("drops a student who is in the call; mutes him without a journal row", async () => {
    const mock = callMock();
    const artem = await enter(mock, "usr_artem");
    artem.connection.update({ micOn: true, cameraOn: true });
    await mock.signIn(LOGIN.anna);
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_artem", action: "mute" });
    assert.deepEqual(artem.events.filter((event) => event.type === "mutedByLeader").length, 1);
    // Already muted is a success; so is a screen that is not shown.
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_artem#publish", action: "mute" });
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_artem", action: "stopScreen" });
    assert.equal(journal(mock, "lesson.call_remove").length, 0);
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_artem", action: "remove" });
    assert.deepEqual(artem.ends(), ["removed"]);
  });

  it("acts on the students of the lesson only, and only while the server answers", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.anna);
    for (const userId of ["usr_igor", "usr_dasha", "usr_nobody"]) {
      await rejectsWith(mock.api.lessonCalls.moderateCall(LIVE, { userId, action: "remove" }), "lessonCallNotInCall", 409);
    }
    mock.api.controls.set("callScript", false);
    await rejectsWith(mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_artem", action: "mute" }), "lessonCallNotInCall", 409);
    mock.api.controls.set("videoServer", "down");
    await rejectsWith(mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_artem", action: "remove" }), "lessonCallServerDown", 503);
  });
});

describe("a call that could not be joined (95 §3.5.5)", () => {
  it("one row per person, lesson and reason in five minutes, with the app instead of a browser", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.artem);
    const send = (reason: string) =>
      mock.api.lessonCalls.reportCallFailure(LIVE, { reason: reason as "network", detail: "token <script>", client: "ШБЗ Школа 1.0.0 · iOS 26.1" });
    await send("network");
    await send("network");
    await send("camera_denied");
    await send("nonsense");
    const rows = journal(mock, "lesson.call_failed");
    assert.equal(rows.length, 3);
    const first = rows.find((row) => (row.meta as { reason?: string }).reason === "network");
    assert.equal(first?.outcome, "failed");
    assert.match(first?.summary ?? "", /ШБЗ Школа 1\.0\.0 · iOS 26\.1/);
    assert.equal((first?.meta as { detail?: string }).detail, "token script");
    assert.ok(rows.some((row) => (row.meta as { reason?: string }).reason === "other"));
    mock.clock.advance(5 * MINUTE_MS);
    await send("network");
    const last = journal(mock, "lesson.call_failed").at(-1);
    assert.equal((last?.meta as { suppressed?: number }).suppressed, 1);
  });
});

describe("what ends a call (95 §3.5.4)", () => {
  it("the end of the lesson, by the teacher and by the clock", async () => {
    const mock = callMock();
    const artem = await enter(mock, "usr_artem");
    await mock.signIn(LOGIN.anna);
    await mock.api.planner.finishLesson(LIVE);
    assert.deepEqual(artem.ends(), ["finished"]);

    mock.clock.advance(5 * MINUTE_MS);
    const dasha = await enter(mock, "usr_dasha", SOON);
    // Starts at +10, takes 30 minutes, closes 20 minutes later.
    mock.clock.set(mock.store.meta.t0 + 60 * MINUTE_MS - 1);
    assert.deepEqual(dasha.ends(), []);
    mock.clock.advance(1);
    assert.deepEqual(dasha.ends(), ["finished"]);
  });

  it("a deleted lesson and a lesson moved away", async () => {
    const mock = callMock();
    const anna = await enter(mock, "usr_anna", SOON);
    await mock.signIn(LOGIN.dev);
    await mock.api.planner.scheduleLesson(SOON, new Date(mock.clock.now() + 60 * MINUTE_MS).toISOString());
    assert.deepEqual(anna.ends(), ["finished"]);
    const artem = await enter(mock, "usr_artem");
    await mock.api.planner.deleteLesson(LIVE);
    assert.deepEqual(artem.ends(), ["finished"]);
  });

  it("a password reset takes the person out of every call", async () => {
    const mock = callMock();
    const [artem, polina] = [await enter(mock, "usr_artem"), await enter(mock, "usr_polina")];
    const unused = mock.ctx.lessonCalls.issuePass(userOf(mock, "usr_kirill"), LIVE, { device: DEVICE, takeover: false });
    mock.ctx.lessonCalls.removeUser("usr_kirill");
    await mock.signIn(LOGIN.anna);
    await mock.api.teacherStudents.resetStudentPassword("usr_artem", "Novyi-parol-472x");
    assert.deepEqual([artem.ends(), polina.ends()], [["removed"], []]);
    const stolen = mock.ctx.lessonCalls.connect(LIVE, unused);
    mock.clock.advance(CALL_ROOM_TIMINGS.mediaConnectMs);
    await rejectsWith(stolen, "network");
  });

  it("who has left the lesson leaves the call within a minute; so does everyone when calls are switched off", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.artem);
    await mock.signIn(LOGIN.anna);
    const [artem, igor] = [await enter(mock, "usr_artem"), await enter(mock, "usr_igor")];
    // Игорь gives the lesson up; he has no sign-in on this device either.
    for (const row of mock.store.coTeachers.by("lessonId", LIVE)) mock.store.coTeachers.delete(row.id);
    mock.clock.advance(MINUTE_MS);
    await mock.api.lessonCalls.getCall(LIVE);
    assert.deepEqual([artem.ends(), igor.ends()], [[], ["removed"]]);
    mock.store.patchSettings({ lessonCallsMode: "off" });
    mock.clock.advance(MINUTE_MS);
    await mock.api.lessonCalls.getCall(LIVE);
    assert.deepEqual(artem.ends(), ["finished"]);
    // Nobody is in a call: the minute check is not planned any more.
    mock.clock.advance(MINUTE_MS);
    await mock.api.lessonCalls.getCall(LIVE);
    assert.equal(mock.ctx.jobs.pending("calls", "callSweep").length, 0);
  });

  it("an offline device drops out within a second and cannot enter", async () => {
    const mock = callMock();
    const artem = await enter(mock, "usr_artem");
    mock.setOnline(false);
    mock.clock.advance(1_000);
    assert.deepEqual(artem.ends(), ["network"]);
    await rejectsWith(enter(mock, "usr_artem"), "network");
    mock.setOnline(true);
    await enter(mock, "usr_artem");
  });

  it("after leaving, the room does not count the viewer, and its timers stop", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.artem);
    const timers = mock.clock.pendingTimers();
    const artem = await enter(mock, "usr_artem");
    const isIn = (page: LessonCallPage) => page.people.some((person) => person.id === "usr_artem");
    assert.ok(isIn(await mock.api.lessonCalls.getCall(LIVE)));
    artem.connection.disconnect();
    const page = await mock.api.lessonCalls.getCall(LIVE);
    assert.ok(!isIn(page));
    assert.equal(page.myDevice, null);
    await settle();
    assert.equal(mock.clock.pendingTimers(), timers);
  });

  it("the panel counts the calls with somebody inside, the scripted people included", async () => {
    const mock = callMock();
    // les_live — Анна, Артём; les_live_igor — Игорь, Лев; les_dasha_soon — Анна is there ten minutes early.
    assert.deepEqual(mock.ctx.lessonCalls.running(), { calls: 3, people: 5 });
    await enter(mock, "usr_artem");
    assert.deepEqual(mock.ctx.lessonCalls.running().calls, 3);
    mock.store.patchControls({ callScript: false });
    mock.clock.advance(1_000);
    assert.deepEqual(mock.ctx.lessonCalls.running(), { calls: 1, people: 1 });
    assert.deepEqual(await inside(mock, LOGIN.anna), ["Артём Кузнецов"]);
  });
});
