// «Видеозвонок» next to «Доска» (docs/spec/95-sync-lesson-call.md §3.10.1, §7.1): which button when, and what fits.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LessonCallPage } from "../src/api/types";
import { MIN_LABEL_SCALE, callButtonFit, callButtonGuest, callButtonRoom, callCounterWidth, callGlance, callPhaseAt, lessonCallButtonState, startsAnew } from "../src/components/lesson-call-button/logic";
import { withoutViewer } from "../src/services/call/call-session";

const at = (time: string) => `2026-12-16T${time}:00.000Z`;
const ms = (time: string) => Date.parse(at(time));
/** A student's window of a lesson 14:30 – 16:00. */
const CALL = { role: "student" as const, phase: "open" as const, opensAt: at("14:25"), closesAt: at("16:20") };
const PAGE: LessonCallPage = {
  ...CALL,
  role: "student",
  serverNow: at("15:00"),
  lessonId: "les_live",
  title: "Математика, среда 18:00",
  enabled: true,
  people: [{ id: "usr_anna", name: "Анна Петрова", role: "leader" }, { id: "usr_artem", name: "Артём Кузнецов", role: "student" }],
  myDevice: "phone",
  removed: [],
  blocked: false,
};

const state = (patch: Partial<Parameters<typeof lessonCallButtonState>[0]> = {}) =>
  lessonCallButtonState({
    call: CALL,
    page: callGlance(PAGE),
    now: ms("15:00"),
    here: null,
    resumable: false,
    rechecked: false,
    isToday: (moment) => moment.startsWith("2026-12-16"),
    ...patch,
  });

describe("which button", () => {
  it("none: calls are not enabled, no time, over", () => {
    assert.deepEqual(state({ call: null }), { kind: "none" });
    assert.deepEqual(state({ call: { role: "student", phase: "unscheduled", opensAt: null, closesAt: null } }), { kind: "none" });
    assert.deepEqual(state({ call: { ...CALL, phase: "closed" } }), { kind: "none" });
    // The page is an hour old: the clock closes the window by itself.
    assert.deepEqual(state({ now: ms("16:20") }), { kind: "none" });
  });

  it("before it opens: the time, today only", () => {
    const upcoming = { ...CALL, phase: "upcoming" as const };
    assert.deepEqual(state({ call: upcoming, now: ms("14:00") }), { kind: "soon", opensAt: at("14:25") });
    assert.deepEqual(state({ call: upcoming, now: ms("14:00"), isToday: () => false }), { kind: "none" });
    // It opens by itself, before anything has been read.
    assert.deepEqual(state({ call: upcoming, page: undefined, now: ms("14:25") }), { kind: "open", rejoin: false, blocked: false, names: null, waited: false });
  });

  it("open: the people inside; a removed student may press it, the page explains", () => {
    assert.deepEqual(state(), { kind: "open", rejoin: false, blocked: false, names: ["Анна Петрова", "Артём Кузнецов"], waited: true });
    assert.deepEqual(state({ page: callGlance({ ...PAGE, blocked: true }) }), { kind: "open", rejoin: false, blocked: true, names: ["Анна Петрова", "Артём Кузнецов"], waited: true });
  });

  it("the call has been closed or switched off since the lesson was read", () => {
    assert.deepEqual(state({ page: callGlance({ ...PAGE, phase: "closed" }) }), { kind: "none" });
    assert.deepEqual(state({ page: callGlance({ ...PAGE, enabled: false }) }), { kind: "none" });
  });

  it("the call goes on here, also over the edge of its window", () => {
    assert.deepEqual(state({ here: { live: true, ended: null } }), { kind: "live" });
    assert.deepEqual(state({ here: { live: true, ended: null }, now: ms("16:30") }), { kind: "live" });
  });

  it("there is a call to come back to", () => {
    for (const back of [{ resumable: true }, { here: { live: false, ended: "lost" as const } }]) {
      const next = state(back);
      assert.equal(next.kind === "open" && next.rejoin, true);
    }
    const left = state({ here: { live: false, ended: "left" } });
    assert.equal(left.kind === "open" && left.rejoin, false);
  });

  it("«завершён» and «удалён» hold until the server has said what is now", () => {
    assert.deepEqual(state({ here: { live: false, ended: "finished" } }), { kind: "none" });
    assert.equal(state({ here: { live: false, ended: "finished" }, rechecked: true }).kind, "open");
    const removed = state({ here: { live: false, ended: "removed" } });
    assert.equal(removed.kind === "open" && removed.blocked, true);
    const back = state({ here: { live: false, ended: "removed" }, rechecked: true });
    assert.equal(back.kind === "open" && back.blocked, false);
  });

  it("a call that is over here does not stand in the way of the one that is open now", () => {
    assert.deepEqual((["finished", "denied", "left"] as const).map(startsAnew), [true, true, true]);
    // Their cards have a way in, or say why there is none; without an end there is nothing to put away.
    assert.deepEqual((["moved", "lost", "removed", null] as const).map(startsAnew), [false, false, false, false]);
  });

  it("right after leaving the counter does not count the viewer", () => {
    const page = callGlance(withoutViewer(PAGE, "usr_artem"));
    const next = state({ page });
    assert.deepEqual(next.kind === "open" && next.names, ["Анна Петрова"]);
  });

  it("the window goes on by the clock", () => {
    assert.deepEqual([ms("14:00"), ms("14:25"), ms("16:19"), ms("16:20")].map((now) => callPhaseAt(CALL, now)), ["upcoming", "open", "open", "closed"]);
  });
});

describe("what fits into the row", () => {
  // The lesson board on a phone: 44 high, 15 pt; the student's tab: 36 high, 13 pt. Paddings and border 35 / 27; «Доска» and the gap 115 / 97.
  const board = (window: number, label: string, counter = 0) => callButtonFit({ width: window - 32 - 115, label, fontSize: 15, chrome: 35 + counter, iconWidth: 28 });
  const tab = (window: number, label: string, counter = 0) => callButtonFit({ width: window - 32 - 97, label, fontSize: 13, chrome: 27 + counter, iconWidth: 24 });

  it("«Видеозвонок» with the people and their number keeps its icon everywhere", () => {
    const counter = callCounterWidth(12, 16, 4, 13) + 8;
    assert.equal(counter, 44);
    // Not read yet: as wide as with one figure, so nothing moves when it comes.
    assert.equal(callCounterWidth(0, 16, 4, 13), callCounterWidth(9, 16, 4, 13));
    for (const window of [360, 375, 390, 430]) {
      assert.deepEqual(board(window, "Видеозвонок", counter), { icon: true, labelScale: 1 }, String(window));
      assert.deepEqual(tab(window, "Видеозвонок", counter), { icon: true, labelScale: 1 }, String(window));
    }
  });

  // Полина, round 8, on an iPad: the button grew as the names came, and the numbers of the lesson went down.
  it("on a tablet a student's button has the room for the teacher and one more from the start", () => {
    const input = { label: "Видеозвонок", fontSize: 13, chrome: 27, iconWidth: 24 };
    const room = callButtonRoom({ ...input, leader: "Анна Петрова" });
    assert.deepEqual(callButtonFit({ ...input, width: room, label: "Видеозвонок · Анна\u00a0+1" }), { icon: true, labelScale: 1 });
    assert.equal(callButtonFit({ ...input, width: room - 1, label: "Видеозвонок · Анна\u00a0+1" }).icon, false);
    assert.ok(callButtonRoom({ ...input, leader: "Константин Чехов" }) > room);
  });

  it("the only one inside is called by the first name, where it fits", () => {
    const guest = (window: number, names: string[] | null) => callButtonGuest({ names, waited: false, width: window - 32 - 97, label: "Видеозвонок", fontSize: 13, chrome: 27, iconWidth: 24 });
    for (const window of [360, 375, 402]) assert.equal(guest(window, ["Анна Петрова"]), "Анна", String(window));
    assert.equal(guest(375, ["Константин Константинопольский"]), "Константин");
    assert.equal(guest(320, ["Константин Константинопольский"]), null);
    assert.equal(guest(402, ["Анна Петрова", "Артём Кузнецов"]), null);
    assert.equal(guest(402, []), null);
    assert.equal(guest(402, null), null);
  });

  // Кирилл, Софья, round 8: grey people and «2», and nobody saw that the teacher was waiting inside.
  it("a student sees that the teacher is inside whoever else is", () => {
    const guest = (window: number, names: string[]) => callButtonGuest({ names, waited: true, width: window - 32 - 97, label: "Видеозвонок", fontSize: 13, chrome: 27, iconWidth: 24 });
    for (const window of [375, 402]) assert.equal(guest(window, ["Анна Петрова", "Артём Кузнецов"]), "Анна\u00a0+1", String(window));
    assert.equal(guest(402, ["Анна Петрова"]), "Анна");
    // A pupil gets the other pupils short (102, call-names): the button reads the same.
    assert.equal(guest(402, ["Анна Петрова", "Артём К."]), "Анна\u00a0+1");
    assert.equal(guest(402, ["Артём К."]), "Артём");
    assert.equal(guest(320, ["Анна Петрова", "Артём Кузнецов"]), null);
    // The leaders come first, however the server sends them; of students alone the button keeps the number.
    const people = [...PAGE.people].reverse();
    const next = state({ page: callGlance({ ...PAGE, people }) });
    assert.deepEqual(next.kind === "open" && [next.names, next.waited], [["Анна Петрова", "Артём Кузнецов"], true]);
    const alone = state({ page: callGlance({ ...PAGE, people: PAGE.people.slice(1) }) });
    assert.equal(alone.kind === "open" && alone.waited, false);
    // For the staff nothing changes.
    const staff = state({ call: { ...CALL, role: "leader" } });
    assert.equal(staff.kind === "open" && staff.waited, false);
  });

  it("the icon goes first, then the letters shrink", () => {
    for (const window of [375, 390]) assert.deepEqual(board(window, "Видеозвонок с 17:25"), { icon: true, labelScale: 1 });
    for (const label of ["Видеозвонок с 17:25", "Вернуться в звонок", "Video call from 17:25"]) {
      assert.deepEqual(board(360, label), { icon: false, labelScale: 1 }, label);
    }
    const narrow = board(320, "Видеозвонок с 17:25");
    assert.equal(narrow.icon, false);
    assert.ok(narrow.labelScale < 1 && narrow.labelScale >= MIN_LABEL_SCALE);
    assert.deepEqual(tab(360, "Видеозвонок с 17:25"), { icon: true, labelScale: 1 });
    assert.equal(callButtonFit({ width: 60, label: "Видеозвонок", fontSize: 15, chrome: 35, iconWidth: 24 }).labelScale, MIN_LABEL_SCALE);
  });
});
