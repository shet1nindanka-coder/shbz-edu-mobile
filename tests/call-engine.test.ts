// The engine of a lesson call without a phone (docs/spec/95-sync-lesson-call.md §3.4.3, §3.4.4): the rules of
// `BaseCallEngine` through `DemoCallEngine`, over a fake room, a fake camera view and a fake permission.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { ApiError, type AnyApiErrorCode } from "../src/api/errors";
import type { DemoCallConnection, DemoCallEvent, DemoCallPerson } from "../src/domain/lesson-call-demo";
import { rejoinDelay, type MediaErrorKind } from "../src/domain/lesson-call-view";
import { CALL_NOTICE_MS } from "../src/services/call/base-engine";
import { defaultCallPrefs, type CallPrefs } from "../src/services/call/call-storage";
import { DemoCallEngine, type CameraPort } from "../src/services/call/demo/demo-engine";
import { CAMERA_START_TIMEOUT_MS, OwnCamera } from "../src/services/call/demo/own-camera";
import { PosterSource } from "../src/services/call/demo/poster-source";

const NOW = Date.parse("2026-12-16T14:30:00.000Z");
const ANNA: DemoCallPerson = { id: "usr_anna", name: "Анна Петрова", role: "leader", micOn: true, speaking: false, link: "good", camera: { key: "room" }, screen: null, frozen: false };
const KIRILL: DemoCallPerson = { ...ANNA, id: "usr_kirill", name: "Кирилл Зайцев", role: "student", micOn: false, camera: { key: "photo1", sideways: true } };
const POLINA: DemoCallPerson = { ...KIRILL, id: "usr_polina", name: "Полина Морозова", camera: null };

const settle = async () => {
  for (let index = 0; index < 30; index += 1) await Promise.resolve();
};
const tick = async (ms: number) => {
  mock.timers.tick(ms);
  await settle();
};
const refusal = (code: AnyApiErrorCode, status: number, message: string = code) => new ApiError({ code, status, message });

/** Most tests are about the devices, so they are on here, as they are for a pupil who has switched them on himself once. */
const ON = defaultCallPrefs("leader");

function setUp({ role = "student" as "student" | "leader", prefs = {} as Partial<CallPrefs>, people = [KIRILL, ANNA], canFlip = true } = {}) {
  const reports: string[] = [];
  const saved: CallPrefs[] = [];
  /** The view of the own camera: `auto` — a phone whose camera starts at once. */
  const view = { auto: true, mounted: false, session: 0, facing: "user" as CallPrefs["facing"], opened: 0, camera: null as OwnCamera | null, fails: null as MediaErrorKind | null };
  const port = { answer: "granted" as "granted" | "denied" | "blocked", asked: 0, has: true, supported: true, aspect: 3 / 4, turned: () => undefined as void };
  const server = {
    passes: 0,
    takeovers: [] as boolean[],
    refuse: null as Error | null,
    connectFails: false,
    connections: [] as { listeners: Set<(event: DemoCallEvent) => void>; sent: { micOn: boolean; cameraOn: boolean }[]; left: boolean }[],
    people,
    override: { camera: null as MediaErrorKind | null, mic: null as MediaErrorKind | null },
    say(event: DemoCallEvent) {
      const connection = server.connections.at(-1);
      [...(connection?.listeners ?? [])].forEach((listener) => listener(event));
    },
    show(next: DemoCallPerson[]) {
      server.people = next;
      server.say({ type: "people" });
    },
  };

  const cameraPort: CameraPort = {
    isSupported: () => port.supported,
    hasCamera: async () => port.has,
    async ensurePermission({ ask }) {
      if (ask) port.asked += 1;
      return port.answer;
    },
    asksOnce: true,
    aspect: () => port.aspect,
    onAspectChange(listener) {
      port.turned = listener;
      return () => {
        port.turned = () => undefined;
      };
    },
  };

  /** What React does: mounts the camera view while the store says so, and tells when the picture is there. */
  function playView(camera: OwnCamera) {
    view.camera = camera;
    let gone: (() => void) | null = null;
    camera.subscribe(() => {
      const { active, session, facing } = camera.getState();
      const restarted = active && (session !== view.session || !view.mounted);
      const turned = active && facing !== view.facing;
      view.session = session;
      view.facing = facing;
      if (view.mounted && (!active || restarted)) {
        view.mounted = false;
        gone?.();
      }
      if (restarted) {
        view.mounted = true;
        view.opened += 1;
        gone = camera.mounted();
      }
      if (!restarted && !turned) return;
      if (view.fails) queueMicrotask(() => camera.failed(view.fails ?? "other"));
      else if (view.auto) queueMicrotask(camera.ready);
    });
    return () => null;
  }

  const phone = {
    online: true,
    listeners: new Set<(online: boolean) => void>(),
    turn(online: boolean) {
      phone.online = online;
      [...phone.listeners].forEach((listener) => listener(online));
    },
  };
  const engine = new DemoCallEngine({
    lessonId: "les_live",
    role,
    prefs: { ...ON, ...prefs },
    savePrefs: (next) => saved.push(next),
    async issuePass(takeover) {
      server.passes += 1;
      server.takeovers.push(takeover);
      if (server.refuse) throw server.refuse;
      return { url: "mock-call://mock-les_live", token: `pass-${server.passes}` };
    },
    report: (reason, detail) => reports.push(`${reason} | ${detail}`),
    connection: {
      isOnline: () => phone.online,
      subscribe(listener) {
        phone.listeners.add(listener);
        return () => phone.listeners.delete(listener);
      },
    },
    backend: {
      deviceOverride: () => server.override,
      async connect(): Promise<DemoCallConnection> {
        if (server.connectFails) throw ApiError.network("no way");
        const connection = { listeners: new Set<(event: DemoCallEvent) => void>(), sent: [] as { micOn: boolean; cameraOn: boolean }[], left: false };
        server.connections.push(connection);
        return {
          me: { id: "usr_artem", name: "Артём Кузнецов" },
          people: () => server.people,
          update: (me) => connection.sent.push(me),
          subscribe(listener) {
            connection.listeners.add(listener);
            return () => {
              connection.listeners.delete(listener);
            };
          },
          disconnect() {
            connection.left = true;
          },
        };
      },
    },
    camera: cameraPort,
    views: { own: playView, poster: () => () => null },
    canFlip,
  });
  let emits = 0;
  engine.subscribe(() => {
    emits += 1;
  });
  const now = () => engine.getSnapshot();
  const joined = async () => {
    void engine.prepare();
    await settle();
    void engine.join();
    await settle();
    assert.equal(now().status, "connected");
  };
  return { engine, now, joined, server, phone, view, port, reports, saved, emits: () => emits };
}

beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"], now: NOW }));
afterEach(() => mock.timers.reset());

describe("the check and the entry", () => {
  it("before the call: one own tile without a name; joining keeps the camera that is on", async () => {
    const { engine, now, server, view } = setUp();
    assert.deepEqual([now().status, now().demo, now().tiles.length, now().cameraOn], ["preview", true, 1, false]);
    void engine.prepare();
    await settle();
    const [own] = now().tiles;
    assert.deepEqual([own?.key, own?.self, own?.name, own?.video?.id, own?.video?.aspect], ["self:camera", true, "", "own", 3 / 4]);
    assert.deepEqual([now().cameraOn, now().micOn, now().cameraBusy], [true, true, false]);

    void engine.join();
    await settle();
    assert.equal(now().status, "connected");
    assert.equal(view.opened, 1, "the camera has not been restarted");
    assert.deepEqual(server.connections[0]?.sent.at(-1), { micOn: true, cameraOn: true });
    assert.deepEqual(now().tiles.map((tile) => tile.key), ["usr_anna:camera", "usr_kirill:camera", "usr_artem:camera"]);
    assert.equal(now().tiles.at(-1)?.video?.id, "own");
    assert.equal(now().tiles[1]?.video?.aspect, 4 / 3, "a notebook that lies on its side is wide");
    assert.equal(now().ownLink, "good");
  });

  // 102 · 3.8: three pupils were frightened by their own face, and the phone asked for the camera before they had pressed anything.
  it("a pupil's first time: nothing is turned on and nothing is asked; a press of the camera asks", async () => {
    const { engine, now, joined, port, view, saved, server } = setUp({ prefs: defaultCallPrefs("student") });
    await joined();
    assert.deepEqual([now().cameraOn, now().micOn, now().cameraProblem, view.opened, port.asked, saved.length], [false, false, null, 0, 0, 0]);
    assert.deepEqual(server.connections[0]?.sent.at(-1), { micOn: false, cameraOn: false });
    await engine.setCamera(true);
    await settle();
    assert.deepEqual([now().cameraOn, now().micOn, port.asked], [true, false, 1]);
    assert.deepEqual(saved, [{ camera: true, mic: false, facing: "user" }]);
  });

  it("… and so does «Перевернуть», with the other side", async () => {
    const { engine, now, port, saved } = setUp({ prefs: defaultCallPrefs("student") });
    void engine.prepare();
    await settle();
    assert.equal(port.asked, 0);
    await engine.flipCamera();
    await settle();
    assert.deepEqual([now().cameraOn, now().facing, port.asked], [true, "environment", 1]);
    assert.deepEqual(saved, [{ camera: true, mic: false, facing: "environment" }]);
  });

  it("the camera is a real one: its tile appears first, then its picture", async () => {
    const { engine, now, view } = setUp();
    view.auto = false;
    void engine.prepare();
    await settle();
    assert.ok(now().tiles[0]?.video);
    assert.deepEqual([now().cameraBusy, now().cameraOn], [true, false]);
    view.camera?.ready();
    await settle();
    assert.deepEqual([now().cameraBusy, now().cameraOn], [false, true]);
  });

  it("a call joined at once starts the devices together with it, and asks once", async () => {
    const { engine, now, port } = setUp();
    void engine.join();
    await settle();
    assert.deepEqual([now().status, now().cameraOn, port.asked], ["connected", true, 1]);
  });

  it("«Отмена» while connecting works at once, and the late answer is dropped", async () => {
    const { engine, now, server } = setUp();
    void engine.join();
    engine.leave();
    await settle();
    assert.deepEqual([now().status, now().ended, now().cameraOn], ["ended", "left", false]);
    assert.ok(server.connections.every((connection) => connection.left));
    assert.ok(server.connections.length <= 1);
  });

  it("a second join while connecting or in the call is nothing", async () => {
    const { engine, server } = setUp();
    void engine.join();
    void engine.join();
    await settle();
    await engine.join();
    assert.equal(server.passes, 1);
  });

  it("names every refusal; only the link and the server are reported", async () => {
    for (const [error, problem, report] of [
      [refusal("lessonCallElsewhere", 409), { kind: "elsewhere" }, []],
      // The phone has the internet and our server is silent: no «Выключить VPN» for that.
      [refusal("network", 0), { kind: "server" }, ["network | token"]],
      [refusal("lessonCallServerDown", 503), { kind: "server" }, ["server | token"]],
      [refusal("internalError", 500), { kind: "server" }, ["server | token"]],
      [refusal("lessonCallFull", 409, "В звонке уже 12 человек"), { kind: "refused", text: "В звонке уже 12 человек" }, []],
      [refusal("lessonCallClosed", 410, "Звонок закрыт"), { kind: "refused", text: "Звонок закрыт" }, []],
    ] as const) {
      const { engine, now, server, reports } = setUp();
      server.refuse = error;
      await engine.prepare();
      await engine.join();
      await settle();
      assert.deepEqual([now().status, now().problem], ["preview", problem]);
      assert.deepEqual(reports, report);
      assert.equal(now().cameraOn, true, "the check goes on");
      server.refuse = null;
      await engine.join({ takeover: true });
      await settle();
      assert.deepEqual([now().status, now().problem, server.takeovers.at(-1)], ["connected", null, true]);
    }
  });

  it("a pass without a media connection is the network's fault", async () => {
    const { engine, now, server, reports } = setUp();
    server.connectFails = true;
    await engine.join();
    await settle();
    assert.deepEqual([now().status, now().problem], ["preview", { kind: "network", offline: false }]);
    assert.deepEqual(reports, ["network | ApiError"]);
  });

  it("without the internet it is the internet, not a VPN; back on, the reason goes and nobody enters by himself (round 5)", async () => {
    const { engine, now, phone, server } = setUp();
    phone.turn(false);
    server.refuse = refusal("network", 0);
    await engine.join();
    await settle();
    assert.deepEqual([now().status, now().problem], ["preview", { kind: "network", offline: true }]);
    server.refuse = null;
    const { passes } = server;
    phone.turn(true);
    await settle();
    assert.deepEqual([now().status, now().problem, server.passes], ["preview", null, passes]);
    assert.equal(phone.listeners.size, 0, "waits no longer");
    await engine.join();
    await settle();
    assert.equal(now().status, "connected");
  });

  it("the pass came and the internet went before the picture: the same reason; a closed check waits for nothing", async () => {
    const { engine, now, phone, server } = setUp();
    server.connectFails = true;
    phone.turn(false);
    await engine.join();
    await settle();
    assert.deepEqual(now().problem, { kind: "network", offline: true });
    engine.dispose();
    assert.equal(phone.listeners.size, 0);
  });

  it("a browser without cameras cannot hold a call", async () => {
    const { engine, now, port, reports } = setUp();
    port.supported = false;
    await engine.prepare();
    await settle();
    assert.deepEqual([now().problem, now().cameraOn], [{ kind: "unsupported" }, false]);
    assert.deepEqual(reports, ["unsupported | no media devices"]);
  });
});

describe("dropping and leaving", () => {
  it("a drop comes back with a new pass and never with a takeover; the camera stays on, the others stand still", async () => {
    const { now, server, joined, view } = setUp();
    await joined();
    server.say({ type: "disconnected", reason: "network" });
    await settle();
    assert.equal(now().status, "reconnecting");
    assert.deepEqual(now().tiles.map((tile) => tile.userId), ["usr_anna", "usr_kirill", "usr_artem"]);
    assert.deepEqual([now().cameraOn, view.opened, server.passes], [true, 1, 1]);
    server.refuse = refusal("network", 0);
    await tick(rejoinDelay(0) ?? 0);
    assert.deepEqual([now().status, server.passes], ["reconnecting", 2]);
    server.refuse = null;
    await tick(rejoinDelay(1) ?? 0);
    assert.deepEqual([now().status, server.passes], ["connected", 3]);
    assert.deepEqual(server.takeovers, [false, false, false]);
  });

  it("about two minutes without the link: lost, with one report", async () => {
    const { now, server, joined, reports } = setUp();
    await joined();
    server.refuse = refusal("network", 0);
    server.say({ type: "disconnected", reason: "network" });
    let spent = 0;
    for (let index = 0; rejoinDelay(index) !== null; index += 1) {
      await tick(rejoinDelay(index) ?? 0);
      spent += rejoinDelay(index) ?? 0;
    }
    assert.ok(spent > 110_000 && spent < 130_000);
    assert.deepEqual([now().status, now().ended, now().cameraOn], ["ended", "lost", false]);
    assert.deepEqual(reports, ["lost | rejoin"]);
  });

  it("while it comes back the server may say no", async () => {
    for (const [code, status, ended] of [
      ["lessonCallElsewhere", 409, "moved"],
      ["lessonCallClosed", 410, "finished"],
      ["lessonCallRemoved", 409, "removed"],
      ["lessonCallFull", 409, "denied"],
    ] as const) {
      const { now, server, joined, reports } = setUp();
      await joined();
      server.refuse = refusal(code, status);
      server.say({ type: "disconnected", reason: "network" });
      await tick(rejoinDelay(0) ?? 0);
      assert.deepEqual([now().status, now().ended], ["ended", ended]);
      assert.deepEqual(reports, []);
    }
  });

  it("the room lets the person go: moved, removed, finished, lost", async () => {
    for (const reason of ["moved", "removed", "finished", "lost"] as const) {
      const { engine, now, server, joined, reports } = setUp();
      await joined();
      server.say({ type: "disconnected", reason });
      await settle();
      assert.deepEqual([now().status, now().ended, now().tiles.length, now().cameraOn], ["ended", reason, 1, false]);
      assert.deepEqual(reports, reason === "lost" ? ["lost | link"] : []);
      // «Перенести звонок сюда», «Вернуться в звонок».
      await engine.restart({ takeover: reason === "moved" });
      await settle();
      assert.deepEqual([now().status, now().ended, server.takeovers.at(-1), now().cameraOn], ["connected", null, reason === "moved", true]);
    }
  });

  it("leaving during a drop leaves the broken room, too, and stops the attempts", async () => {
    const { engine, now, server, joined } = setUp();
    await joined();
    server.say({ type: "disconnected", reason: "network" });
    engine.leave();
    await tick(200_000);
    assert.deepEqual([now().ended, server.passes, server.connections[0]?.left], ["left", 1, true]);
  });

  it("dispose frees the camera and silences everything", async () => {
    const { engine, now, server, joined, view, emits } = setUp();
    await joined();
    const before = [emits(), now()];
    engine.dispose();
    engine.dispose();
    server.say({ type: "people" });
    engine.setPinned("usr_anna:camera");
    await engine.join();
    await tick(200_000);
    assert.deepEqual([emits(), now()], before);
    assert.deepEqual([view.mounted, server.connections[0]?.left], [false, true]);
  });

  it("several changes at once are one emit", async () => {
    const { engine, server, joined, emits } = setUp();
    await joined();
    const before = emits();
    server.show([ANNA, KIRILL, POLINA]);
    engine.setPinned("usr_anna:camera");
    engine.rotate("usr_anna:camera");
    server.say({ type: "own", link: "poor" });
    assert.equal(emits(), before);
    await settle();
    assert.equal(emits(), before + 1);
  });
});

describe("the camera", () => {
  it("a refusal does not stop the entry, is not asked about again by itself, and «Повторить» asks", async () => {
    const { engine, now, port, reports } = setUp();
    port.answer = "blocked";
    await engine.prepare();
    await settle();
    assert.deepEqual([now().cameraProblem, now().permissionBlocked, now().cameraOn, now().tiles[0]?.video], ["denied", true, false, null]);
    assert.deepEqual(reports, ["camera_denied | camera NotAllowed"]);
    await engine.join();
    await settle();
    assert.equal(now().status, "connected");
    engine.dismissDeviceProblems();
    engine.setForeground(false);
    engine.setForeground(true);
    await settle();
    assert.deepEqual([port.asked, now().cameraProblem], [1, null]);
    port.answer = "granted";
    await engine.retryCamera();
    await settle();
    assert.deepEqual([port.asked, now().cameraOn, now().cameraProblem], [2, true, null]);
  });

  it("no camera, a camera somebody else holds, a camera that never starts", async () => {
    const missing = setUp();
    missing.port.has = false;
    await missing.engine.prepare();
    assert.deepEqual([missing.port.asked, missing.reports], [0, ["device_missing | camera NotFound"]]);

    const busy = setUp();
    busy.view.fails = "busy";
    await busy.engine.prepare();
    await settle();
    assert.deepEqual([busy.now().cameraProblem, busy.now().tiles[0]?.video], ["busy", null]);

    const silent = setUp();
    silent.view.auto = false;
    void silent.engine.prepare();
    await settle();
    await tick(CAMERA_START_TIMEOUT_MS);
    assert.deepEqual([silent.now().cameraProblem, silent.now().cameraBusy], ["busy", false]);
    // Not hopeless: it is tried again on the return to the app.
    silent.view.auto = true;
    silent.engine.setForeground(false);
    silent.engine.setForeground(true);
    await settle();
    assert.equal(silent.now().cameraOn, true);
  });

  it("a camera whose view is not on the screen yet is waited for", async () => {
    const camera = new OwnCamera();
    let outcome = "waiting";
    camera.open("user").then(
      () => (outcome = "started"),
      () => (outcome = "failed"),
    );
    await tick(10 * CAMERA_START_TIMEOUT_MS);
    assert.equal(outcome, "waiting");
    camera.mounted();
    await tick(CAMERA_START_TIMEOUT_MS - 1);
    assert.equal(outcome, "waiting");
    await tick(1);
    assert.equal(outcome, "failed");
  });

  it("the armed problems of «Демо-данные» look like real ones", async () => {
    const { engine, now, server } = setUp();
    server.override = { camera: "denied", mic: "denied" };
    await engine.prepare();
    await settle();
    assert.deepEqual([now().cameraProblem, now().micProblem, now().permissionBlocked, now().micOn], ["denied", "denied", true, false]);
    server.override = { camera: null, mic: null };
    await engine.retryMic();
    await engine.retryCamera();
    await settle();
    assert.deepEqual([now().cameraOn, now().micOn], [true, true]);
  });

  it("off and on: what the person wants is remembered, and closing frees the camera", async () => {
    const { engine, now, joined, saved, view, server } = setUp();
    await joined();
    await engine.setCamera(false);
    await settle();
    assert.deepEqual([now().cameraOn, view.mounted, now().tiles.at(-1)?.video, saved.at(-1)?.camera], [false, false, null, false]);
    assert.deepEqual(server.connections[0]?.sent.at(-1), { micOn: true, cameraOn: false });
    await engine.setCamera(true);
    await settle();
    assert.deepEqual([now().cameraOn, view.opened, saved.at(-1)?.camera], [true, 2, true]);
  });

  it("switched off before it has started: nothing waits, nothing is reported", async () => {
    const { engine, now, view, reports } = setUp();
    view.auto = false;
    void engine.prepare();
    await settle();
    await engine.setCamera(false);
    await tick(CAMERA_START_TIMEOUT_MS);
    assert.deepEqual([now().cameraOn, now().cameraBusy, now().cameraProblem, view.mounted], [false, false, null, false]);
    assert.deepEqual(reports, []);
  });

  it("turns over in place; a failure keeps the old side and says so for seven seconds", async () => {
    const { engine, now, joined, view, saved, server, reports } = setUp();
    await joined();
    await engine.flipCamera();
    await settle();
    assert.deepEqual([now().facing, view.facing, view.opened, saved.at(-1)?.facing, now().cameraOn], ["environment", "environment", 1, "environment", true]);
    server.say({ type: "flipFails" });
    await engine.flipCamera();
    await settle();
    assert.deepEqual([now().facing, now().notice?.kind, now().cameraOn, saved.at(-1)?.facing], ["environment", "flipFailed", true, "environment"]);
    assert.deepEqual(reports, ["other | camera Unknown"]);
    await tick(CALL_NOTICE_MS - 1);
    assert.ok(now().notice);
    await tick(1);
    assert.equal(now().notice, null);
    // The camera was off: the other side is turned on.
    await engine.setCamera(false);
    await engine.flipCamera();
    await settle();
    assert.deepEqual([now().facing, now().cameraOn], ["user", true]);
  });

  it("one camera has no other side", async () => {
    const { engine, now, joined } = setUp({ canFlip: false });
    await joined();
    await engine.flipCamera();
    assert.deepEqual([now().facing, now().canFlip], ["user", false]);
  });

  it("is lent to a photo: nested loans, and it comes back only when it was wanted", async () => {
    const { engine, now, joined, view, port } = setUp();
    await joined();
    const [first, second] = [await engine.suspendCamera(), await engine.suspendCamera()];
    await settle();
    assert.deepEqual([now().cameraOn, view.mounted], [false, false]);
    first();
    first();
    await settle();
    assert.equal(now().cameraOn, false);
    second();
    await settle();
    assert.deepEqual([now().cameraOn, port.asked], [true, 1]);

    await engine.setCamera(false);
    (await engine.suspendCamera())();
    await settle();
    assert.equal(now().cameraOn, false);
  });

  it("the borrower waits until the view has gone", async () => {
    const { engine, joined, view } = setUp();
    await joined();
    const camera = view.camera!;
    const stayed = camera.mounted();
    let free = false;
    void engine.suspendCamera().then(() => (free = true));
    await settle();
    assert.equal(free, false);
    stayed();
    await settle();
    assert.equal(free, true);
  });

  it("the background and a loan: the camera returns when both are over", async () => {
    const { engine, now, joined } = setUp();
    await joined();
    const giveBack = await engine.suspendCamera();
    engine.setForeground(false);
    giveBack();
    await settle();
    assert.equal(now().cameraOn, false);
    engine.setForeground(true);
    await settle();
    assert.equal(now().cameraOn, true);
  });

  it("a tablet is turned over: the picture has other proportions, the view stays", async () => {
    const { now, joined, port, view } = setUp();
    await joined();
    port.aspect = 4 / 3;
    port.turned();
    await settle();
    assert.deepEqual([now().tiles.at(-1)?.video?.aspect, now().tiles.at(-1)?.video?.id, view.opened], [4 / 3, "own", 1]);
  });
});

describe("the microphone: a state only", () => {
  it("is remembered, and no level is made up", async () => {
    const { engine, now, joined, saved, server } = setUp({ prefs: { mic: false } });
    await joined();
    assert.equal(now().micOn, false);
    await engine.setMic(true);
    await settle();
    assert.deepEqual([now().micOn, saved.at(-1)?.mic, server.connections[0]?.sent.at(-1)?.micOn], [true, true, true]);
    assert.equal(engine.micLevel(), null);
    assert.equal(now().can.pickAudioRoute, false);
  });

  it("a leader has muted it: a notice, and it stays off until the person turns it on", async () => {
    const { engine, now, joined, server, saved } = setUp();
    await joined();
    server.say({ type: "mutedByLeader" });
    await settle();
    assert.deepEqual([now().micOn, now().notice?.kind, now().micProblem], [false, "mutedByLeader", null]);
    // Not his own wish: the next lesson starts with the microphone on.
    assert.equal(saved.length, 0);
    server.say({ type: "disconnected", reason: "network" });
    await tick(rejoinDelay(0) ?? 0);
    assert.deepEqual([now().status, now().micOn], ["connected", false]);
    await engine.setMic(true);
    await settle();
    assert.equal(now().micOn, true);
  });

  // 102 · 3.8: the whole state was written at the next press, and a pupil who was muted once began every later lesson silent.
  it("muted by a leader he keeps his own wish for the next call, whatever he presses afterwards", async () => {
    const { engine, now, joined, server, saved } = setUp();
    await joined();
    server.say({ type: "mutedByLeader" });
    await settle();
    await engine.setCamera(false);
    await engine.flipCamera();
    await settle();
    await engine.flipCamera();
    await settle();
    assert.equal(now().micOn, false);
    assert.deepEqual(saved, [
      { camera: false, mic: true, facing: "user" },
      { camera: true, mic: true, facing: "environment" },
      { camera: true, mic: true, facing: "user" },
    ]);
    // Off by his own press it is his wish.
    await engine.setMic(false);
    assert.equal(saved.at(-1)?.mic, false);
  });

  it("the system has taken it: a problem, not the leader", async () => {
    const { engine, now, joined } = setUp();
    await joined();
    (engine as unknown as { micSilenced(by: "system"): void }).micSilenced("system");
    await settle();
    assert.deepEqual([now().micOn, now().micProblem, now().notice], [false, "busy", null]);
    await engine.retryMic();
    await settle();
    assert.deepEqual([now().micOn, now().micProblem], [true, null]);
  });
});

describe("how it is shown", () => {
  it("a leader starts with the grid, a student with one large; a shared screen takes the main place", async () => {
    const student = setUp();
    await student.joined();
    assert.equal(student.now().grid, false);
    const { engine, now, joined, server } = setUp({ role: "leader", people: [KIRILL, POLINA] });
    await joined();
    assert.equal(now().grid, true);
    server.show([{ ...KIRILL, screen: { key: "screen" } }, POLINA]);
    await settle();
    assert.equal(now().grid, false);
    assert.deepEqual(now().tiles.map((tile) => tile.key), ["usr_kirill:camera", "usr_kirill:screen", "usr_polina:camera", "usr_artem:camera"]);
    engine.setGrid(true);
    await settle();
    assert.equal(now().grid, true);
  });

  it("a pin beats the grid and gives it back; a person who left is not pinned", async () => {
    const { engine, now, joined, server } = setUp({ role: "leader", people: [KIRILL, POLINA] });
    await joined();
    engine.setPinned("usr_kirill:camera");
    await settle();
    assert.deepEqual([now().pinnedKey, now().grid], ["usr_kirill:camera", false]);
    server.show([POLINA]);
    await settle();
    assert.deepEqual([now().pinnedKey, now().grid], [null, true]);
    server.show([KIRILL, POLINA]);
    await settle();
    assert.equal(now().pinnedKey, "usr_kirill:camera");
    engine.setPinned(null);
    await settle();
    assert.deepEqual([now().pinnedKey, now().grid], [null, true]);
    engine.setPinned("usr_kirill:camera");
    engine.setGrid(true);
    await settle();
    assert.equal(now().pinnedKey, null);
  });

  it("the speaker is held for a moment, and stays after the silence; the viewer is never the one", async () => {
    const { now, joined, server } = setUp({ people: [ANNA, KIRILL] });
    await joined();
    const say = async (...speaking: string[]) => {
      server.show([ANNA, KIRILL].map((person) => ({ ...person, micOn: true, speaking: speaking.includes(person.id) })));
      await settle();
    };
    await say("usr_anna");
    assert.equal(now().speakerId, "usr_anna");
    await tick(500);
    await say("usr_kirill");
    assert.equal(now().speakerId, "usr_anna");
    // Nothing else happens in the room, and still he gets his place.
    await tick(1_300);
    assert.equal(now().speakerId, "usr_kirill");
    await say();
    assert.equal(now().speakerId, "usr_kirill");
  });

  it("a turn is a quarter; the tiles that have not changed keep their reference", async () => {
    const { engine, now, joined, server } = setUp({ people: [ANNA, KIRILL] });
    await joined();
    for (const angle of [90, 180, 270, 0]) {
      engine.rotate("usr_kirill:camera");
      await settle();
      assert.equal(now().rotation["usr_kirill:camera"], angle);
    }
    const before = now().tiles;
    server.show([{ ...ANNA, speaking: true }, KIRILL]);
    await settle();
    assert.notEqual(now().tiles[0], before[0]);
    assert.equal(now().tiles[1], before[1]);
    server.say({ type: "people" });
    await settle();
    assert.equal(now().tiles[1]?.video, before[1]?.video);
  });

  it("the last opened place decides the sizes", async () => {
    const { engine, joined } = setUp();
    await joined();
    const seen: string[] = [];
    (engine as unknown as { onQuality(plan: ReadonlyMap<string, string>): void }).onQuality = (plan) => seen.push([...plan.values()].join());
    const [page, window] = [{}, {}];
    engine.setQuality(page, new Map([["usr_anna:camera", "high"]]));
    engine.setQuality(window, new Map([["usr_anna:camera", "low"]]));
    engine.clearQuality(window);
    engine.clearQuality(page);
    assert.deepEqual(seen, ["high", "low", "high"]);
  });
});

it("a poster tells its view only what has changed", () => {
  const source = new PosterSource("usr_anna:camera", { video: { key: "room" }, weak: false, frozen: false });
  let told = 0;
  source.subscribe(() => {
    told += 1;
  });
  source.update({ weak: false });
  source.update({ frozen: true });
  assert.deepEqual([told, source.getState().frozen], [1, true]);
});
