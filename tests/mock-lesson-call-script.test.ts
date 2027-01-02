// The scripted people of a demo call (docs/spec/95-sync-lesson-call.md §3.5.7, §3.5.8; 96 R10): who is there, what they do
// on the mock clock, how they obey a leader, and every event of «Демо-данные».
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { DemoCallPerson } from "../src/domain/lesson-call-demo";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { shortPersonName } from "../src/domain/person-name";
import { MOCK_CALL_EVENTS } from "../src/mock/controls";
import { CALL_ROOM_TIMINGS } from "../src/mock/rules/lesson-call";
import { CALL_SCRIPT_TIMINGS as T } from "../src/mock/rules/lesson-call-script";
import type { TestMock } from "../src/mock/testing";
import { LIVE, LOGIN, SOON, callMock, enter, inside, names, rejectsWith, wholeClass, type Joined } from "./mock-lesson-call-support";

const ANNA = "Анна Петрова";
const ARTEM = "Артём Кузнецов";
const KIRILL = "Кирилл Зайцев";
const POLINA = "Полина Морозова";
/** What another pupil reads of a pupil (102, call-names); the staff read whole names, and everybody the whole name of a leader. */
const SHORT = { artem: "Артём К.", kirill: "Кирилл З.", polina: "Полина М." };

const person = (call: Joined, name: string): DemoCallPerson | undefined => call.connection.people().find((entry) => entry.name === name);

/** Everything the room shows for `ms`, sampled at every change. */
function watch(mock: TestMock, call: Joined, ms: number): DemoCallPerson[][] {
  const seen: DemoCallPerson[][] = [call.connection.people().slice()];
  const stop = call.connection.subscribe((event) => {
    if (event.type === "people") seen.push(call.connection.people().slice());
  });
  mock.clock.advance(ms);
  stop();
  return seen;
}

describe("who is in the room", () => {
  it("before joining: everyone but the last one by name, without the viewer and without a co-leader who has a lesson of his own", async () => {
    const mock = wholeClass();
    assert.deepEqual(await inside(mock, LOGIN.artem), [ANNA, SHORT.kirill]);
    assert.deepEqual(await inside(mock, LOGIN.polina), [ANNA, SHORT.artem]);
    assert.deepEqual(await inside(mock, LOGIN.anna), [ARTEM, KIRILL]);
    // Игорь opens it himself: he is real then.
    assert.deepEqual(await inside(mock, LOGIN.igor), [ANNA, ARTEM, KIRILL]);
    // Захар is excused, so he is not in the call of Игорь's lesson.
    assert.deepEqual(await inside(mock, LOGIN.igor, "les_live_igor"), ["Лев Без-Учителя"]);
  });

  it("before the lesson: the leader ten minutes early, the first student five", async () => {
    const mock = wholeClass();
    await mock.api.ready();
    assert.deepEqual(await inside(mock, LOGIN.anna, SOON), []);
    mock.clock.advance(5 * MINUTE_MS);
    assert.deepEqual(await inside(mock, LOGIN.anna, SOON), ["Даша Белова"]);
    assert.deepEqual(await inside(mock, LOGIN.dasha, SOON), [ANNA]);
  });

  it("a student who has not come to the lesson is not in its call either, and comes in with a mark", async () => {
    // Кирилл is «не в классе 28 минут»: Анна heard him talk in the call at the same time.
    const mock = callMock();
    assert.deepEqual(await inside(mock, LOGIN.anna), [ARTEM]);
    assert.deepEqual(await inside(mock, LOGIN.artem), [ANNA, SHORT.polina]);
    const call = await enter(mock, "usr_anna");
    mock.clock.advance(T.lateArrival);
    assert.deepEqual(names(call.connection.people()), [ARTEM, POLINA]);

    mock.signOut();
    await mock.signIn(LOGIN.anna);
    const kirill = mock.store.participants.by("lessonId", LIVE).find((row) => row.studentId === "usr_kirill")!;
    await mock.api.planner.setAttendance(LIVE, kirill.id, "PRESENT");
    assert.ok(person(call, KIRILL));
    // He is the second by name: without the camera at first, and it is not forgotten though the others turned theirs on long ago.
    mock.clock.advance(T.shyCameraOn);
    assert.ok(person(call, KIRILL)?.camera);
    await mock.api.planner.setAttendance(LIVE, kirill.id, "ABSENT");
    assert.equal(person(call, KIRILL), undefined);
  });

  it("who opens the lesson himself comes into its call", async () => {
    const mock = callMock();
    const call = await enter(mock, "usr_anna");
    assert.equal(person(call, KIRILL), undefined);
    mock.ctx.lessons.markPresence("usr_kirill", LIVE);
    assert.ok(person(call, KIRILL));
  });

  it("nobody in the class: the call is empty, but the bell throws nobody out of a running one", async () => {
    const mock = callMock();
    await mock.api.ready();
    mock.clock.advance(5 * MINUTE_MS);
    // Анна is in the call with Даша since 17:35.
    const call = await enter(mock, "usr_anna", SOON);
    assert.deepEqual(names(call.connection.people()), ["Даша Белова"]);
    mock.clock.advance(6 * MINUTE_MS);
    assert.deepEqual(names(call.connection.people()), ["Даша Белова"]);
    // Анна goes out and comes back: Даша is still there.
    call.connection.disconnect();
    assert.deepEqual(names((await enter(mock, "usr_anna", SOON)).connection.people()), ["Даша Белова"]);

    // A phone that opens the call only after the bell: she has not come to the lesson.
    const late = callMock();
    await late.api.ready();
    late.clock.advance(11 * MINUTE_MS);
    assert.deepEqual(await inside(late, LOGIN.anna, SOON), []);
  });

  it("those who would come with the bell do not, unless they are in the class", async () => {
    const mock = callMock();
    const start = mock.clock.now() + 10 * MINUTE_MS;
    mock.store.lessons.update(LIVE, { startsAt: new Date(start).toISOString() });
    for (const row of mock.store.participants.by("lessonId", LIVE)) mock.store.participants.update(row.id, { joinedAt: null, attendance: row.studentId === "usr_polina" ? "PRESENT" : "UNKNOWN" });
    const call = await enter(mock, "usr_anna");
    mock.clock.advance(9 * MINUTE_MS);
    assert.deepEqual(names(call.connection.people()), [ARTEM]);
    mock.clock.advance(MINUTE_MS + T.lateArrival);
    assert.deepEqual(names(call.connection.people()), [ARTEM, POLINA]);
  });

  it("the people of the button are the people of the room; the last one comes three seconds later", async () => {
    const mock = wholeClass();
    const button = await inside(mock, LOGIN.artem);
    const call = await enter(mock, "usr_artem");
    assert.deepEqual(names(call.connection.people()), button);
    assert.deepEqual(call.connection.me, { id: "usr_artem", name: ARTEM });
    mock.clock.advance(T.lateArrival);
    assert.deepEqual(names(call.connection.people()), [ANNA, SHORT.kirill, SHORT.polina]);
    assert.deepEqual(await inside(mock, LOGIN.artem), [ANNA, SHORT.artem, SHORT.kirill, SHORT.polina]);
  });

  // 102, call-names: one pupil was «Артём К.» on the whiteboard and «Артём Кузнецов» in the call beside it.
  it("a pupil reads the others as on the whiteboard of the lesson, the leaders whole; the staff read whole names", async () => {
    const mock = wholeClass();
    const call = await enter(mock, "usr_artem");
    mock.clock.advance(T.lateArrival);
    for (const { id, role, name } of call.connection.people()) {
      const user = mock.store.users.get(id)!;
      assert.equal(name, role === "leader" ? user.name : mock.ctx.q.shortNameIn(LIVE, user), id);
    }
    // The sheets of the board say the same of the same pupils: one function makes both.
    await mock.signIn(LOGIN.artem);
    const owners = (await mock.api.board.getBoard(LIVE)).snapshot?.state.owners ?? [];
    for (const owner of owners) if (owner && owner.id !== "usr_artem") assert.ok(person(call, owner.name), owner.name);
    assert.ok(owners.some((owner) => owner?.id === "usr_polina"));

    const dev = await enter(mock, "usr_dev");
    assert.deepEqual(names(dev.connection.people()).sort(), [ANNA, ARTEM, KIRILL, POLINA].sort());
    assert.deepEqual(await inside(mock, LOGIN.dev), [ANNA, "Разработчик ШБЗ", ARTEM, KIRILL, POLINA]);
    // … and the pupil reads the developer, a leader of the call, whole.
    assert.ok(person(call, "Разработчик ШБЗ"));
  });

  it("namesakes of one lesson stay apart, the order is that of the whole names, and it is made anew at every read", async () => {
    const mock = wholeClass();
    mock.store.users.update("usr_kirill", { name: "Полина Макарова" });
    assert.deepEqual(await inside(mock, LOGIN.anna), [ARTEM, "Полина Макарова"]);
    // Полина Морозова comes last; one letter does not tell the two apart, whoever of them is in the call yet.
    assert.deepEqual(await inside(mock, LOGIN.artem), [ANNA, "Полина Ма."]);
    const call = await enter(mock, "usr_artem");
    mock.clock.advance(T.lateArrival);
    assert.deepEqual(names(call.connection.people()), [ANNA, "Полина Ма.", "Полина Мо."]);
    // She is not in the lesson any more: one letter is enough.
    const row = mock.store.participants.by("lessonId", LIVE).find((entry) => entry.studentId === "usr_kirill")!;
    mock.store.participants.delete(row.id);
    assert.ok(person(call, SHORT.polina));

    // Two full namesakes are the same word, as on the board; the surname first is put right.
    const twins = wholeClass();
    twins.store.users.update("usr_kirill", { name: "Морозова Полина" });
    assert.deepEqual(await inside(twins, LOGIN.artem), [ANNA, SHORT.polina]);
  });

  it("nobody but the leader speaks at first; a blackboard, notebooks, one lying on its side, one camera off", async () => {
    const mock = wholeClass();
    const call = await enter(mock, "usr_anna");
    mock.clock.advance(T.lateArrival);
    const [artem, kirill, polina] = [ARTEM, KIRILL, POLINA].map((name) => person(call, name)!);
    assert.equal(artem!.camera?.sideways, true);
    assert.equal(kirill!.camera, null);
    assert.ok(polina!.camera && !polina!.camera.sideways);
    assert.notEqual(artem!.camera?.key, polina!.camera?.key);
    mock.clock.advance(T.shyCameraOn);
    assert.match(person(call, KIRILL)?.camera?.key ?? "", /^photo[1-8]$/);

    const student = await enter(wholeClass(), "usr_artem");
    assert.deepEqual(person(student, ANNA)?.camera, { key: "room" });
    assert.deepEqual([person(student, ANNA)?.micOn, person(student, SHORT.kirill)?.micOn], [true, false]);
  });

  it("the crowd: twelve with the viewer, a seat for a student is left, a leader may act on them", async () => {
    const mock = wholeClass();
    mock.api.controls.set("callCrowd", true);
    assert.equal((await inside(mock, LOGIN.artem)).length, 10);
    const call = await enter(mock, "usr_artem");
    mock.clock.advance(T.lateArrival);
    const people = call.connection.people();
    assert.equal(people.length, 11);
    assert.equal(people.filter((entry) => entry.role === "student").length, 10);
    assert.equal(new Set(people.map((entry) => entry.id)).size, 11);

    const guest = people.at(-1)!;
    mock.signOut();
    await mock.signIn(LOGIN.anna);
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: guest.id, action: "remove" });
    assert.equal(person(call, guest.name), undefined);
    // … to a leader by his whole name; nobody of the crowd is in the lesson, each is shortened alone for a pupil.
    const whole = mock.store.users.get(guest.id)!.name;
    assert.deepEqual((await mock.api.lessonCalls.getCall(LIVE)).removed, [{ id: guest.id, name: whole }]);
    assert.equal(guest.name, shortPersonName(whole));
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: guest.id, action: "allow" });
    mock.clock.advance(T.returnAfter);
    assert.ok(person(call, guest.name));
  });

  it("the switches of «Демо-данные» act on a running call within a second", async () => {
    const mock = wholeClass();
    const call = await enter(mock, "usr_artem");
    mock.api.controls.set("callScript", false);
    mock.clock.advance(CALL_ROOM_TIMINGS.linkCheckMs);
    assert.deepEqual(call.connection.people(), []);
    mock.api.controls.set("callScript", true);
    mock.api.controls.set("callCrowd", true);
    mock.clock.advance(CALL_ROOM_TIMINGS.linkCheckMs);
    assert.ok(call.connection.people().length >= 10);
  });
});

describe("what happens", () => {
  it("the same lesson joined at the same moment plays the same call", async () => {
    const play = async () => {
      const mock = wholeClass();
      const call = await enter(mock, "usr_artem");
      return JSON.stringify(watch(mock, call, 3 * MINUTE_MS));
    };
    assert.equal(await play(), await play());
  });

  it("they take turns; a muted person never speaks; the viewer is never among them", async () => {
    const mock = wholeClass();
    const call = await enter(mock, "usr_artem");
    const seen = watch(mock, call, 3 * MINUTE_MS);
    const spoke = new Set<string>();
    for (const people of seen) {
      const speaking = people.filter((entry) => entry.speaking);
      assert.ok(speaking.length <= 1);
      for (const entry of people) {
        assert.ok(entry.micOn || !entry.speaking, entry.name);
        assert.notEqual(entry.id, "usr_artem");
      }
      speaking.forEach((entry) => spoke.add(entry.role));
    }
    assert.deepEqual([...spoke].sort(), ["leader", "student"]);
  });

  it("a student sees the leader's screen once; somebody leaves and comes back; a link is weak for a while", async () => {
    const mock = wholeClass();
    const call = await enter(mock, "usr_artem");
    const seen = watch(mock, call, T.leaveAt + T.leaveFor + T.weakMax + T.weakFor);
    assert.ok(seen.some((people) => people.some((entry) => entry.name === ANNA && entry.screen?.key === "screen")));
    assert.ok(seen.some((people) => people.some((entry) => entry.link === "poor")));
    assert.equal(Math.min(...seen.slice(5).map((people) => people.length)), 2);
    assert.equal(call.connection.people().length, 3);

    const teacher = await enter(wholeClass(), "usr_anna");
    assert.ok(!teacher.connection.people().some((entry) => entry.screen));
  });

  it("obeys the leader: silent for a while, gone until he is let back, the screen stopped", async () => {
    const mock = wholeClass();
    // The minute check throws out who has no sign-in left.
    await mock.signIn(LOGIN.artem);
    const call = await enter(mock, "usr_artem");
    mock.clock.advance(T.lateArrival);
    await mock.signIn(LOGIN.anna);
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_kirill", action: "mute" });
    for (const people of watch(mock, call, T.mutedFor - 1)) assert.ok(!people.find((entry) => entry.id === "usr_kirill")?.speaking);

    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_kirill", action: "remove" });
    for (const people of watch(mock, call, 2 * MINUTE_MS)) assert.ok(!people.some((entry) => entry.id === "usr_kirill"));
    await mock.api.lessonCalls.moderateCall(LIVE, { userId: "usr_kirill", action: "allow" });
    assert.equal(person(call, SHORT.kirill), undefined);
    mock.clock.advance(T.returnAfter);
    assert.ok(person(call, SHORT.kirill));

    // «Показ экрана» of the first other participant: the leader himself here, so nobody stops it but he.
    mock.signOut();
    await mock.signIn(LOGIN.artem);
    assert.equal(mock.api.controls.callEvent("screenShare"), true);
    assert.ok(person(call, ANNA)?.screen);
    assert.equal(mock.api.controls.callEvent("screenShare"), true);
    assert.equal(person(call, ANNA)?.screen, null);
  });

  it("a password reset throws a scripted student out, and he is back after the next check", async () => {
    const mock = wholeClass();
    await mock.signIn(LOGIN.artem);
    const call = await enter(mock, "usr_artem");
    assert.ok(person(call, SHORT.kirill));
    await mock.signIn(LOGIN.anna);
    await mock.api.teacherStudents.resetStudentPassword("usr_kirill", "Novyi-parol-472x");
    assert.equal(person(call, SHORT.kirill), undefined);
    mock.clock.advance(MINUTE_MS);
    await mock.api.lessonCalls.getCall(LIVE);
    mock.clock.advance(T.returnAfter);
    assert.ok(person(call, SHORT.kirill));
  });
});

describe("«Демо-данные»: every state on demand (95 §3.5.8)", () => {
  async function joined(userId = "usr_artem", login: string = LOGIN.artem) {
    const mock = callMock();
    await mock.signIn(login);
    return { mock, call: await enter(mock, userId), press: mock.api.controls.callEvent };
  }

  it("does nothing for somebody who is not in a call", async () => {
    const mock = callMock();
    await mock.signIn(LOGIN.artem);
    for (const event of MOCK_CALL_EVENTS) assert.equal(mock.api.controls.callEvent(event), false, event);
  });

  it("the link breaks and is back after five seconds; the others are still there", async () => {
    const { mock, call, press } = await joined();
    mock.clock.advance(T.lateArrival);
    const before = names(call.connection.people());
    assert.equal(press("drop"), true);
    assert.deepEqual(call.ends(), ["network"]);
    await rejectsWith(enter(mock, "usr_artem"), "network");
    mock.clock.advance(CALL_ROOM_TIMINGS.dropMs);
    const again = await enter(mock, "usr_artem");
    assert.deepEqual(names(again.connection.people()), before);
  });

  it("lost, moved, removed, finished", async () => {
    const lost = await joined();
    assert.equal(lost.press("lose"), true);
    assert.deepEqual(lost.call.ends(), ["lost"]);
    await enter(lost.mock, "usr_artem");

    const moved = await joined();
    moved.press("moved");
    assert.deepEqual(moved.call.ends(), ["moved"]);
    assert.equal((await moved.mock.api.lessonCalls.getCall(LIVE)).myDevice, "elsewhere");
    await rejectsWith(moved.mock.api.lessonCalls.issueCallToken(LIVE, { device: "dev_usr_artem" }), "lessonCallElsewhere", 409);
    await enter(moved.mock, "usr_artem", LIVE, { takeover: true });

    const removed = await joined();
    removed.press("removed");
    assert.deepEqual(removed.call.ends(), ["removed"]);
    assert.equal((await removed.mock.api.lessonCalls.getCall(LIVE)).blocked, true);

    const finished = await joined("usr_anna", LOGIN.anna);
    finished.press("finished");
    assert.deepEqual(finished.call.ends(), ["finished"]);
    assert.equal((await finished.mock.api.lessonCalls.getCall(LIVE)).phase, "open");
  });

  it("the own devices and the own link", async () => {
    const { mock, call, press } = await joined();
    press("mutedByLeader");
    press("flipFails");
    press("weakOwn");
    assert.deepEqual(call.events.slice(-3), [{ type: "mutedByLeader" }, { type: "flipFails" }, { type: "own", link: "poor" }]);
    mock.clock.advance(CALL_ROOM_TIMINGS.weakOwnMs);
    assert.ok(call.events.some((event) => event.type === "own" && event.link === "good"));
    mock.api.controls.set("callDevices", { camera: "denied", mic: "busy" });
    assert.deepEqual(mock.ctx.lessonCalls.deviceOverride(), { camera: "denied", mic: "busy" });
  });

  it("the large one has a weak link or a picture that stands still, and keeps the word, so it can be seen", async () => {
    for (const [event, isIn] of [
      ["weakRemote", (entry: DemoCallPerson) => entry.link === "poor"],
      ["freeze", (entry: DemoCallPerson) => entry.frozen],
    ] as const) {
      const { mock, call, press } = await joined();
      mock.clock.advance(T.firstTurn + T.micLead);
      const large = call.connection.people().find((entry) => entry.speaking);
      assert.ok(large);
      press(event);
      mock.clock.advance(T.emulatedFor - 1);
      const now = person(call, large.name)!;
      assert.deepEqual([isIn(now), now.speaking], [true, true], event);
      mock.clock.advance(1);
      assert.equal(isIn(person(call, large.name)!), false, event);
    }
  });
});
