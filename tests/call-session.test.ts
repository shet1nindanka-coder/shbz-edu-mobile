// The one lesson call of the app without React (docs/spec/95-sync-lesson-call.md §3.8.3, §3.4.6, §7.1): opening and
// replacing, the abandoned check, «Вернуться в звонок», sign-out, the background.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import type { LessonCallPage } from "../src/api/types";
import { CALL_ABANDON_MS, CALL_LEFT_OFFER_MS, createCallSession, withoutViewer } from "../src/services/call/call-session";
import { CALL_RESUME_WINDOW_MS, RESUMABLE_CALL_KEY, resumableCall, type CallLesson } from "../src/services/call/call-storage";
import type { CallEnd, CallEngine, CallProblem, CallSnapshot, CallStatus } from "../src/services/call/types";

const NOW = Date.parse("2026-12-16T14:30:00.000Z");
const MATH: CallLesson = { lessonId: "les_live", title: "Математика, среда 18:00", role: "student" };
const OTHER: CallLesson = { lessonId: "les_other", title: "Геометрия", role: "leader" };

type FakeEngine = CallEngine & { log: string[]; to(status: CallStatus, ended?: CallEnd | null, problem?: CallProblem | null): void };

function fakeEngine(lessonId: string): FakeEngine {
  const log: string[] = [];
  let snapshot = { status: "preview", ended: null, problem: null } as CallSnapshot;
  let listener: () => void = () => undefined;
  const engine = {
    lessonId,
    log,
    getSnapshot: () => snapshot,
    subscribe: (next: () => void) => {
      listener = next;
      return () => {
        listener = () => undefined;
      };
    },
    prepare: async () => void log.push("prepare"),
    join: async (options?: { takeover?: boolean }) => void log.push(options?.takeover ? "join takeover" : "join"),
    dispose: () => void log.push("dispose"),
    setForeground: (foreground: boolean) => void log.push(foreground ? "foreground" : "background"),
    to(status: CallStatus, ended: CallEnd | null = null, problem: CallProblem | null = null) {
      snapshot = { ...snapshot, status, ended, problem };
      listener();
    },
  };
  return engine as unknown as FakeEngine;
}

function setUp(stored?: Record<string, unknown>) {
  const disk = new Map<string, string>(stored ? [[RESUMABLE_CALL_KEY, JSON.stringify(stored)]] : []);
  const engines: FakeEngine[] = [];
  const left: string[] = [];
  /** Whose devices each engine is made for. */
  const owners: (string | null)[] = [];
  const session = createCallSession({
    createEngine: ({ lessonId, role, userId }) => {
      owners.push(userId && `${userId} ${role}`);
      const engine = fakeEngine(lessonId);
      engines.push(engine);
      return engine;
    },
    storage: {
      getItem: async (key) => disk.get(key) ?? null,
      setItem: async (key, value) => void disk.set(key, value),
      removeItem: async (key) => void disk.delete(key),
    },
    onLeft: (lessonId, userId) => void left.push(`${userId} left ${lessonId}`),
  });
  const record = () => JSON.parse(disk.get(RESUMABLE_CALL_KEY) ?? "null") as { at: number; userId: string } | null;
  return { session, engines, left, owners, record };
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: NOW }));
afterEach(() => mock.timers.reset());

describe("opening a call", () => {
  it("starts with the check, or joins at once", () => {
    const { session, engines } = setUp();
    session.setUser("usr_artem");
    session.open(MATH);
    assert.deepEqual(engines[0]?.log, ["prepare"]);
    assert.equal(session.getState().call?.title, MATH.title);
    session.open(OTHER, { joinNow: true, takeover: true });
    assert.deepEqual(engines[0]?.log, ["prepare", "dispose"]);
    assert.deepEqual(engines[1]?.log, ["join takeover"]);
    assert.equal(session.getState().call?.lessonId, OTHER.lessonId);
  });

  // 102 · 3.8: what was on the last time is his own, so the engine has to know whose call it is.
  it("the engine is told whose call it is; nobody is known — nobody", () => {
    const { session, owners } = setUp();
    session.open(MATH);
    session.close();
    session.setUser("usr_artem");
    session.open(MATH);
    session.setUser("usr_anna");
    session.open(OTHER);
    assert.deepEqual(owners, [null, "usr_artem student", "usr_anna leader"]);
  });

  it("the call of the same lesson goes on, and an ended one starts anew", () => {
    const { session, engines } = setUp();
    session.open(MATH);
    session.open(MATH);
    session.open(MATH, { joinNow: true });
    assert.deepEqual(engines[0]?.log, ["prepare", "join"]);
    engines[0]?.to("ended", "lost");
    session.open(MATH, { joinNow: true });
    assert.equal(engines.length, 2);
    assert.deepEqual(engines[0]?.log, ["prepare", "join", "dispose"]);
  });

  it("an engine that cannot be made leaves the running call alone", () => {
    let fail = false;
    const engine = fakeEngine(MATH.lessonId);
    const session = createCallSession({
      createEngine: () => {
        if (fail) throw new Error("no engine");
        return engine;
      },
      storage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
      onLeft: () => undefined,
    });
    session.open(MATH);
    fail = true;
    assert.throws(() => session.open(OTHER));
    assert.equal(session.getState().call?.lessonId, MATH.lessonId);
    assert.ok(!engine.log.includes("dispose"));
  });

  it("the state is one reference until something changes", () => {
    const { session, engines } = setUp();
    session.open(MATH);
    engines[0]?.to("connected");
    const before = session.getState();
    engines[0]?.to("reconnecting");
    session.setStage(null);
    assert.equal(session.getState(), before);
    assert.equal(before.live, true);
  });
});

describe("the check whose page was left", () => {
  it("is closed after a moment: the camera must not stay on", () => {
    const { session, engines } = setUp();
    session.setStage(MATH.lessonId);
    session.open(MATH);
    mock.timers.tick(CALL_ABANDON_MS * 5);
    assert.ok(session.getState().call, "the page is in front");
    session.setStage(null);
    mock.timers.tick(CALL_ABANDON_MS - 1);
    // A change of the snapshot does not start the wait anew.
    engines[0]?.to("preview");
    assert.ok(session.getState().call);
    mock.timers.tick(1);
    assert.equal(session.getState().call, null);
    assert.deepEqual(engines[0]?.log, ["prepare", "dispose"]);
  });

  it("stays when the user has come back or joined", () => {
    const { session, engines } = setUp();
    session.open(MATH);
    mock.timers.tick(CALL_ABANDON_MS / 2);
    session.setStage(MATH.lessonId);
    mock.timers.tick(CALL_ABANDON_MS * 2);
    assert.ok(session.getState().call);
    engines[0]?.to("connected");
    session.setStage(null);
    mock.timers.tick(CALL_ABANDON_MS * 2);
    assert.ok(session.getState().call, "a live call goes on in its window");
  });

  it("also when the entry failed after the page was left, and after «Выйти»", () => {
    const { session, engines } = setUp();
    session.open(MATH);
    engines[0]?.to("connecting");
    mock.timers.tick(CALL_ABANDON_MS * 2);
    assert.ok(session.getState().call);
    engines[0]?.to("preview");
    mock.timers.tick(CALL_ABANDON_MS);
    assert.equal(session.getState().call, null);

    session.open(MATH);
    engines[1]?.to("connected");
    engines[1]?.to("ended", "left");
    mock.timers.tick(CALL_ABANDON_MS);
    assert.equal(session.getState().call, null);
  });

  it("the way back that has failed in the window stays there with its reason, until its page has said it", () => {
    const network: CallProblem = { kind: "network", offline: false };
    const { session, engines } = setUp();
    session.setStage(MATH.lessonId);
    session.open(MATH);
    engines[0]?.to("connected");
    session.setStage(null);
    engines[0]?.to("ended", "lost");
    engines[0]?.to("connecting");
    engines[0]?.to("preview", null, network);
    mock.timers.tick(CALL_ABANDON_MS * 5);
    assert.ok(session.getState().call, "the window tells why");
    // Its page: «Повторить». Left without an entry, it is a check like any other.
    session.setStage(MATH.lessonId);
    mock.timers.tick(CALL_ABANDON_MS * 5);
    assert.ok(session.getState().call);
    session.setStage(null);
    mock.timers.tick(CALL_ABANDON_MS);
    assert.equal(session.getState().call, null);
  });

  it("the same for a call that was joined at once and minimised on the way in; a failure of the check itself is closed", () => {
    const network: CallProblem = { kind: "network", offline: false };
    const { session, engines } = setUp();
    session.open(MATH, { joinNow: true });
    session.setStage(MATH.lessonId);
    engines[0]?.to("connecting");
    session.setStage(null);
    engines[0]?.to("preview", null, network);
    mock.timers.tick(CALL_ABANDON_MS * 5);
    assert.ok(session.getState().call);

    session.close();
    session.setStage(MATH.lessonId);
    session.open(MATH);
    engines[1]?.to("connecting");
    session.setStage(null);
    engines[1]?.to("preview", null, network);
    mock.timers.tick(CALL_ABANDON_MS);
    assert.equal(session.getState().call, null);
  });

  it("the internet is back while the reason stands in the window: the window goes, the offer to come back does not", async () => {
    const { session, engines } = setUp({ ...MATH, userId: "usr_artem", at: NOW - 60_000 });
    session.setUser("usr_artem");
    await settle();
    assert.equal(session.getState().resumable?.lessonId, MATH.lessonId);
    session.open(MATH, { joinNow: true });
    engines[0]?.to("connecting");
    engines[0]?.to("preview", null, { kind: "network", offline: true });
    engines[0]?.to("preview");
    mock.timers.tick(CALL_ABANDON_MS);
    await settle();
    assert.equal(session.getState().call, null);
    assert.equal(session.getState().resumable?.lessonId, MATH.lessonId);
  });

  it("a call that ended by itself stays on the screen until it is closed", () => {
    const { session, engines } = setUp();
    session.open(MATH);
    engines[0]?.to("connected");
    engines[0]?.to("ended", "finished");
    mock.timers.tick(CALL_ABANDON_MS * 5);
    assert.ok(session.getState().call);
    session.close();
    assert.equal(session.getState().call, null);
  });
});

describe("«Вернуться в звонок»", () => {
  it("a running call is written down, and again while it goes on", () => {
    const { session, engines, record } = setUp();
    session.setUser("usr_artem");
    session.open(MATH);
    assert.equal(record(), null, "the check is not a call yet");
    engines[0]?.to("connected");
    assert.deepEqual(record(), { ...MATH, userId: "usr_artem", at: NOW });
    mock.timers.tick(60_000);
    assert.equal(record()?.at, NOW + 60_000);
    mock.timers.tick(10_000);
    session.setForeground(false);
    assert.equal(record()?.at, NOW + 70_000);
    engines[0]?.to("ended", "left");
    assert.equal(record(), null);
    mock.timers.tick(120_000);
    assert.equal(record(), null, "nothing is written after the end");
  });

  it("is offered to the same user for twenty minutes", async () => {
    const { session, record } = setUp({ ...MATH, userId: "usr_artem", at: NOW - 60_000 });
    session.setUser("usr_artem");
    await settle();
    assert.deepEqual(session.getState().resumable, MATH);
    mock.timers.tick(CALL_RESUME_WINDOW_MS - 60_001);
    assert.ok(session.getState().resumable);
    mock.timers.tick(1);
    assert.equal(session.getState().resumable, null);
    assert.equal(record(), null);
  });

  it("not to another user, not later, not from a broken record", async () => {
    const stored = { ...MATH, userId: "usr_artem", at: NOW };
    for (const [user, value] of [
      ["usr_polina", stored],
      ["usr_artem", { ...stored, at: NOW - CALL_RESUME_WINDOW_MS }],
      ["usr_artem", { ...stored, role: "admin" }],
    ] as const) {
      const { session, record } = setUp(value);
      session.setUser(user);
      await settle();
      assert.equal(session.getState().resumable, null);
      assert.equal(record(), null);
    }
    assert.equal(resumableCall("{", "usr_artem", NOW), null);
    assert.equal(resumableCall("null", "usr_artem", NOW), null);
    assert.equal(resumableCall(JSON.stringify({ ...stored, lessonId: "" }), "usr_artem", NOW), null);
  });

  it("goes when it is declined or a call is opened, also before it has been read", async () => {
    const stored = { ...MATH, userId: "usr_artem", at: NOW };
    const declined = setUp(stored);
    declined.session.setUser("usr_artem");
    await settle();
    declined.session.forget();
    assert.equal(declined.session.getState().resumable, null);
    assert.equal(declined.record(), null);

    const opened = setUp(stored);
    opened.session.setUser("usr_artem");
    opened.session.open(OTHER);
    await settle();
    assert.equal(opened.session.getState().resumable, null);
  });

  it("outlives a crash of the tree", async () => {
    const { session, engines, record } = setUp();
    session.setUser("usr_artem");
    session.open(MATH);
    engines[0]?.to("connected");
    session.detach();
    assert.ok(engines[0]?.log.includes("dispose"));
    assert.equal(session.getState().call, null);
    assert.ok(record());
    session.setUser("usr_artem");
    await settle();
    assert.deepEqual(session.getState().resumable, MATH);
  });
});

describe("who is signed in", () => {
  it("a sign-out ends the call and forgets it", async () => {
    const { session, engines, left, record } = setUp();
    session.setUser("usr_artem");
    session.open(MATH);
    engines[0]?.to("connected");
    session.setUser(null);
    assert.equal(session.getState().call, null);
    assert.ok(engines[0]?.log.includes("dispose"));
    assert.deepEqual(left, ["usr_artem left les_live"]);
    assert.equal(record(), null);
    session.setUser("usr_polina");
    await settle();
    assert.equal(session.getState().resumable, null);
  });

  it("a start without a session leaves no record behind, and a call opened before the user is known goes on", () => {
    const { session: signedOut, record } = setUp({ ...MATH, userId: "usr_artem", at: NOW });
    signedOut.setUser(null);
    assert.equal(record(), null);

    const { session } = setUp();
    session.open(MATH);
    session.setUser("usr_artem");
    assert.ok(session.getState().call);
  });
});

describe("leaving", () => {
  it("is told once: hung up, moved, or replaced by another call", () => {
    const { session, engines, left } = setUp();
    session.setUser("usr_artem");
    session.open(MATH);
    session.close();
    assert.deepEqual(left, [], "the check is not being in the call");
    session.open(MATH);
    engines[1]?.to("connected");
    engines[1]?.to("reconnecting");
    engines[1]?.to("ended", "moved");
    session.close();
    session.open(MATH);
    engines[2]?.to("connected");
    session.open(OTHER);
    assert.deepEqual(left, ["usr_artem left les_live", "usr_artem left les_live"]);
  });

  it("the counter of the call does not count the viewer any more", () => {
    const page = {
      phase: "open",
      people: [
        { id: "usr_anna", name: "Анна Петрова", role: "leader" },
        { id: "usr_artem", name: "Артём Кузнецов", role: "student" },
      ],
      myDevice: "abcd",
    } as unknown as LessonCallPage;
    const after = withoutViewer(page, "usr_artem");
    assert.deepEqual(after.people.map((person) => person.id), ["usr_anna"]);
    assert.equal(after.myDevice, null);
    assert.equal(page.people.length, 2);
  });
});

// Даша, Софья, round 8: the red handset closed the call at once, and nothing said so.
describe("the call he has just hung up", () => {
  const { lessonId, title, role } = MATH;

  it("is offered for a moment, and goes with a press, a new call, a sign-out", () => {
    const { session, engines } = setUp();
    session.setUser("usr_artem");
    const hangUp = (inWindow = false) => {
      session.open(MATH);
      engines.at(-1)?.to("connected");
      session.hangUp(inWindow);
    };
    hangUp(true);
    assert.equal(session.getState().call, null);
    assert.deepEqual(session.getState().left, { lessonId, title, role, inWindow: true });
    mock.timers.tick(CALL_LEFT_OFFER_MS - 1);
    assert.ok(session.getState().left);
    mock.timers.tick(1);
    assert.equal(session.getState().left, null);
    hangUp();
    session.forget();
    assert.equal(session.getState().left, null);
    hangUp();
    session.open(MATH, { joinNow: true });
    assert.equal(session.getState().left, null);
    // The moment of the first offer does not end the second one.
    session.close();
    hangUp();
    mock.timers.tick(CALL_LEFT_OFFER_MS / 2);
    hangUp();
    mock.timers.tick(CALL_LEFT_OFFER_MS - 1);
    assert.ok(session.getState().left);
    session.setUser(null);
    assert.equal(session.getState().left, null);
  });

  it("is none after the check, and after a call that has ended by itself", () => {
    const { session, engines } = setUp();
    session.open(MATH);
    session.hangUp(false);
    assert.equal(session.getState().left, null);
    for (const end of ["removed", "finished", "moved"] as const) {
      session.open(MATH);
      engines.at(-1)?.to("connected");
      engines.at(-1)?.to("ended", end);
      session.hangUp(false);
      assert.equal(session.getState().left, null, end);
    }
  });
});

describe("the background", () => {
  it("reaches the engine once per change, and a call opened behind it", () => {
    const { session, engines } = setUp();
    session.setForeground(true);
    session.open(MATH);
    session.setForeground(false);
    session.setForeground(false);
    session.setForeground(true);
    assert.deepEqual(engines[0]?.log, ["prepare", "background", "foreground"]);
    session.setForeground(false);
    session.open(OTHER, { joinNow: true });
    assert.deepEqual(engines[1]?.log, ["background", "join"]);
  });
});
