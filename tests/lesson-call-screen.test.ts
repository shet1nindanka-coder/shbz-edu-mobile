// What the screens of a lesson call show (docs/spec/95-sync-lesson-call.md §3.8.4, §3.9): the states of the page, names on
// narrow tiles, the one message, the one card, the main button of the check.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  balancedWidth,
  callMessage,
  callPageState,
  callProblem,
  callShape,
  canModerate,
  fitsLine,
  isUnheard,
  joinBlocked,
  joinButton,
  mainTileOf,
  pressedTile,
  qualityPlan,
  saidOnJoin,
  sharedBehindPin,
  shortNames,
  smallTiles,
  weakNow,
  windowTileOf,
} from "@/screens/lesson-call/logic";
import type { CallSnapshot, CallTile, CallVideo } from "@/services/call";

const video = (id: string, aspect = 3 / 4): CallVideo => ({ id, aspect, View: () => null });
const tile = (userId: string, patch: Partial<CallTile> = {}): CallTile => ({
  key: `${userId}:${patch.screen ? "screen" : "camera"}`,
  userId,
  name: userId,
  role: "student",
  self: false,
  screen: false,
  video: video(userId),
  micOn: true,
  speaking: false,
  link: "good",
  sentSize: 1080,
  ...patch,
});
const ANNA = tile("anna", { role: "leader", name: "Анна Петрова" });
const KIRILL = tile("kirill", { name: "Кирилл Зайцев" });
const ME = tile("me", { self: true, name: "Артём Кузнецов" });
const snapshot = (patch: Partial<CallSnapshot> = {}): CallSnapshot => ({
  status: "connected",
  ended: null,
  problem: null,
  cameraProblem: null,
  micProblem: null,
  permissionBlocked: false,
  notice: null,
  tiles: [ANNA, KIRILL, ME],
  speakerId: null,
  ownLink: "good",
  micOn: true,
  cameraOn: true,
  cameraBusy: false,
  facing: "user",
  canFlip: true,
  pinnedKey: null,
  grid: false,
  rotation: {},
  can: { shareScreen: false, pickAudioRoute: false },
  demo: true,
  ...patch,
});

// Артём, round 6: he pressed «Анна», Полина had just come to that place, and it was Полина who was pinned.
describe("the small tiles", () => {
  const POLINA = tile("polina");
  it("a pupil has the teacher first, whoever is large; a teacher has the pupils as they came in", () => {
    const tiles = [POLINA, KIRILL, ANNA, ME];
    assert.deepEqual(smallTiles(tiles, null, "student"), [ANNA, POLINA, KIRILL]);
    assert.deepEqual(smallTiles(tiles, ANNA.key, "student"), [POLINA, KIRILL]);
    assert.deepEqual(smallTiles(tiles, POLINA.key, "leader"), [KIRILL, ANNA]);
  });
  it("right after another speaker has become large a press is for who stood there before", () => {
    const inCall = [ANNA.key, POLINA.key, ME.key];
    const press = (now: number, patch: Partial<Parameters<typeof pressedTile>[0]> = {}) => pressedTile({ index: 0, keys: [POLINA.key], before: { at: 1000, keys: [ANNA.key] }, inCall, now, ...patch });
    assert.equal(press(1200), ANNA.key);
    assert.equal(press(1699), ANNA.key);
    assert.equal(press(1700), POLINA.key);
    // He has left the call meanwhile, nobody stood there, nothing has changed yet.
    assert.equal(press(1200, { inCall: [POLINA.key, ME.key] }), POLINA.key);
    assert.equal(press(1200, { before: { at: 1000, keys: [] } }), POLINA.key);
    assert.equal(press(1200, { before: null }), POLINA.key);
    assert.equal(press(1200, { index: 3 }), null);
  });
});

describe("the page of a call", () => {
  const open = { enabled: true, phase: "open", blocked: false } as const;
  const state = (patch: Partial<Parameters<typeof callPageState>[0]> = {}) => callPageState({ here: null, page: open, notFound: false, failed: false, rechecked: false, ...patch });

  it("names every state of an unopened call", () => {
    assert.equal(state({ page: undefined }), "loading");
    assert.equal(state({ page: undefined, failed: true }), "failed");
    assert.equal(state({ page: undefined, notFound: true }), "denied");
    assert.equal(state({ page: { ...open, enabled: false } }), "disabled");
    for (const phase of ["upcoming", "unscheduled", "closed"] as const) assert.equal(state({ page: { ...open, phase } }), phase);
    assert.equal(state({ page: { ...open, blocked: true } }), "blocked");
    assert.equal(state(), "ready");
  });
  it("a call that goes on here is shown whatever the last read says", () => {
    for (const status of ["preview", "connecting", "connected", "reconnecting"] as const) {
      assert.equal(state({ here: { status, ended: null }, page: { ...open, phase: "closed" } }), "call");
    }
    assert.equal(state({ here: { status: "ended", ended: "lost" } }), "call");
    assert.equal(state({ here: { status: "ended", ended: "moved" }, rechecked: true }), "call");
  });
  it("after «удалён» the check comes back by itself, once the server lets the student in", () => {
    const here = { status: "ended", ended: "removed" } as const;
    assert.equal(state({ here }), "call");
    assert.equal(state({ here, rechecked: true, page: { ...open, blocked: true } }), "call");
    assert.equal(state({ here, rechecked: true, page: { ...open, phase: "closed" } }), "call");
    assert.equal(state({ here, rechecked: true }), "reopen");
  });
  it("«завершён» stays until its card is closed", () => {
    assert.equal(state({ here: { status: "ended", ended: "finished" }, rechecked: true }), "call");
  });
});

describe("the shape of the picture", () => {
  it("the check stays while its button is joining, then the stage", () => {
    assert.equal(callShape(null, "preview"), "setup");
    assert.equal(callShape("setup", "connecting"), "setup");
    assert.equal(callShape("setup", "connected"), "stage");
    assert.equal(callShape("stage", "reconnecting"), "stage");
    assert.equal(callShape("stage", "ended"), "end");
  });
  it("coming back has no check: not on the first picture and not after an end, only after a failure", () => {
    assert.equal(callShape(null, "preview", true), "stage");
    assert.equal(callShape(null, "connecting", true), "stage");
    assert.equal(callShape("end", "connecting"), "stage");
    assert.equal(callShape("stage", "preview", true), "setup");
  });
  it("coming back has failed in the window: it stays a window with the reason, and only a check that was left goes away", () => {
    assert.equal(callShape("stage", "preview", false, true), "stage");
    assert.equal(callShape("end", "preview", false, true), "stage");
    assert.equal(callShape("setup", "preview", false, true), "setup");
    assert.equal(callShape(null, "preview", false, true), "setup");
    // Its page is in front: the check with the card and «Повторить».
    assert.equal(callShape("stage", "preview", false, false), "setup");
  });
});

describe("names on narrow tiles", () => {
  const names = (...list: string[]) => [...shortNames(list.map((name, index) => ({ userId: String(index), name }))).values()];
  it("the first name, and as much of the surname as tells namesakes apart", () => {
    assert.deepEqual(names("Полина Морозова", "Кирилл Зайцев"), ["Полина", "Кирилл"]);
    assert.deepEqual(names("Полина Морозова", "Полина Гусева"), ["Полина М.", "Полина Г."]);
    assert.deepEqual(names("Полина Морозова", "Полина Маркова"), ["Полина Морозова", "Полина Маркова"]);
  });
  it("full namesakes stay short, a name of one word is that word", () => {
    assert.deepEqual(names("Егор Лебедев", "Егор Лебедев"), ["Егор", "Егор"]);
    assert.deepEqual(names("Мария"), ["Мария"]);
  });
  it("a pupil gets the others short already (102, call-names): nothing is cut twice", () => {
    assert.deepEqual(names("Анна Петрова", "Артём К.", "Кирилл З."), ["Анна", "Артём", "Кирилл"]);
    assert.deepEqual(names("Полина М.", "Полина Г."), ["Полина М.", "Полина Г."]);
    assert.deepEqual(names("Полина Мо.", "Полина Ма."), ["Полина Мо.", "Полина Ма."]);
    assert.deepEqual(names("Егор Л.", "Егор Л."), ["Егор", "Егор"]);
  });
  it("a person with a camera and a screen is one person", () => {
    const people = [{ userId: "anna", name: "Анна Петрова" }, { userId: "anna", name: "Анна Петрова" }];
    assert.equal(shortNames(people).get("anna"), "Анна");
  });
});

describe("the large tile", () => {
  it("is the very tile of the snapshot, by the rules of the site", () => {
    assert.equal(mainTileOf(snapshot(), null), ANNA);
    assert.equal(mainTileOf(snapshot({ speakerId: "kirill" }), ANNA.key), KIRILL);
    assert.equal(mainTileOf(snapshot({ pinnedKey: ME.key, speakerId: "kirill" }), null), ME);
    assert.equal(mainTileOf(snapshot({ tiles: [ME] }), null), ME);
  });
  it("in the window it is somebody with a picture: a speaker without a camera does not take the place of the teacher", () => {
    const silent = tile("maria", { video: null });
    const dasha = tile("dasha");
    const tiles = [silent, KIRILL, dasha, ANNA, ME];
    const shown = (patch: Partial<CallSnapshot>, previous: string | null = null) => windowTileOf(snapshot({ tiles, ...patch }), previous);
    assert.equal(shown({}), ANNA);
    assert.equal(shown({ speakerId: "maria" }), ANNA);
    assert.equal(shown({ speakerId: "maria" }, KIRILL.key), KIRILL);
    assert.equal(shown({ speakerId: "maria" }, silent.key), ANNA);
    assert.equal(shown({ speakerId: "dasha" }, KIRILL.key), dasha);
    // What was pinned by hand, and a shared screen, are first as everywhere; the page keeps the rules of the site.
    assert.equal(shown({ pinnedKey: silent.key, speakerId: "dasha" }), silent);
    const screen = tile("anna", { role: "leader", screen: true });
    assert.equal(shown({ tiles: [...tiles, screen], speakerId: "dasha" }), screen);
    assert.equal(mainTileOf(snapshot({ tiles, speakerId: "maria" }), KIRILL.key), silent);
  });
  it("without the teacher's picture anybody with one is shown, and with nobody's it is as on the page", () => {
    const anna = tile("anna", { role: "leader", video: null });
    const silent = tile("maria", { video: null });
    assert.equal(windowTileOf(snapshot({ tiles: [anna, silent, KIRILL, ME] }), null), KIRILL);
    assert.equal(windowTileOf(snapshot({ tiles: [silent, anna, ME], speakerId: "maria" }), null), silent);
    assert.equal(windowTileOf(snapshot({ tiles: [ME] }), null), ME);
  });
});

describe("the quality of the tiles", () => {
  const plan = (patch: Partial<Parameters<typeof qualityPlan>[0]> = {}) =>
    Object.fromEntries(qualityPlan({ tiles: [ANNA, KIRILL, ME], mainKey: ANNA.key, pinnedKey: null, visible: true, showOthers: true, zoomed: false, mainWidth: 1100, tileWidth: 330, ...patch }));
  it("a large one is asked for in full, the small ones are not, the own one is not asked for at all", () => {
    assert.deepEqual(plan(), { [ANNA.key]: "high", [KIRILL.key]: "low" });
  });
  it("what is not on the screen is not asked for: a narrow window, a collapsed one, the background", () => {
    assert.deepEqual(plan({ showOthers: false }), { [ANNA.key]: "high", [KIRILL.key]: "off" });
    assert.deepEqual(plan({ visible: false }), { [ANNA.key]: "off", [KIRILL.key]: "off" });
  });
});

describe("whose link is weak", () => {
  it("one's own first, then of the large one, and nothing while the call is not connected", () => {
    assert.equal(weakNow(snapshot({ ownLink: "poor" }), ANNA, "high", 1080), "own");
    assert.equal(weakNow(snapshot(), { ...ANNA, link: "poor" }, "high", 1080), "remote");
    assert.equal(weakNow(snapshot(), ANNA, "high", 360), "remote");
    assert.equal(weakNow(snapshot(), ANNA, "high", 1080), null);
    assert.equal(weakNow(snapshot({ status: "reconnecting", ownLink: "poor" }), ANNA, "high", 0), null);
    assert.equal(weakNow(snapshot({ ownLink: "lost" }), null, "off", 0), "own");
  });
});

describe("the one message", () => {
  const message = (patch: Partial<Parameters<typeof callMessage>[0]> = {}) => callMessage({ snapshot: snapshot(), online: true, failed: false, link: undefined, frozen: false, weak: null, ...patch });
  it("the most important one wins", () => {
    const notice = { kind: "flipFailed" as const, at: 0 };
    assert.deepEqual(message({ failed: true, link: null, snapshot: snapshot({ notice }) }), { kind: "failed" });
    assert.deepEqual(message({ link: null, snapshot: snapshot({ notice }) }), { kind: "link", address: null });
    assert.deepEqual(message({ snapshot: snapshot({ notice, status: "reconnecting" }) }), { kind: "notice", notice: "flipFailed" });
    assert.deepEqual(message({ snapshot: snapshot({ status: "reconnecting" }), frozen: true }), { kind: "reconnecting" });
    // Without the internet the strip over the app has said it.
    assert.equal(message({ snapshot: snapshot({ status: "reconnecting", tiles: [ME] }), online: false, weak: "own" }), null);
    assert.deepEqual(message({ snapshot: snapshot({ tiles: [ME] }), weak: "own" }), { kind: "alone" });
    assert.deepEqual(message({ frozen: true, weak: "remote" }), { kind: "frozen" });
    assert.deepEqual(message({ weak: "own" }), { kind: "weakOwn" });
    assert.equal(message(), null);
  });
  // Даша, Софья, round 8: the buttons answered with a glyph alone, and a pinned picture hid the teacher's screen.
  it("a press is answered over the lines that stand there for long, and a shared screen is told before it", () => {
    const sharing = { key: "anna:screen", name: "Анна" };
    assert.deepEqual(message({ said: "micOff", frozen: true, weak: "own" }), { kind: "said", said: "micOff" });
    assert.deepEqual(message({ said: "micOff", snapshot: snapshot({ tiles: [ME] }) }), { kind: "said", said: "micOff" });
    assert.deepEqual(message({ said: "micOff", sharing }), { kind: "sharing", ...sharing });
    assert.deepEqual(message({ said: "micOff", sharing, snapshot: snapshot({ status: "reconnecting" }) }), { kind: "reconnecting" });
  });
  it("right after joining it names what is off", () => {
    const joined = (micOn: boolean, cameraOn: boolean, cameraBusy = false) => saidOnJoin({ micOn, cameraOn, cameraBusy });
    assert.deepEqual([joined(false, false), joined(true, false), joined(false, true), joined(true, true)], ["unseen", "cameraOff", "micOff", null]);
    // The camera is still being opened.
    assert.equal(joined(true, false, true), null);
  });
  // 102 · 3.8: a pupil comes in silent. Alone with the teacher he has to find out at once that nobody hears him.
  it("a pupil alone with his teacher is told that he is not heard, until his microphone has been on once", () => {
    const silent = (patch: Partial<CallSnapshot> = {}) => snapshot({ micOn: false, cameraOn: false, tiles: [ANNA, ME], ...patch });
    assert.equal(isUnheard(silent(), "student", false), true);
    // The teacher shares his screen: that is no second person.
    assert.equal(isUnheard(silent({ tiles: [ANNA, tile("anna", { role: "leader", screen: true }), ME] }), "student", false), true);
    const quiet: [string, ReturnType<typeof isUnheard>][] = [
      ["a teacher", isUnheard(silent(), "leader", false)],
      ["he has been heard", isUnheard(silent(), "student", true)],
      ["it is on", isUnheard(silent({ micOn: true }), "student", false)],
      ["it does not work: the card says so", isUnheard(silent({ micProblem: "denied" }), "student", false)],
      ["a lesson of several", isUnheard(silent({ tiles: [ANNA, KIRILL, ME] }), "student", false)],
      ["two leaders", isUnheard(silent({ tiles: [ANNA, tile("igor", { role: "leader" }), ME] }), "student", false)],
      ["alone with a pupil", isUnheard(silent({ tiles: [KIRILL, ME] }), "student", false)],
      ["nobody is there", isUnheard(silent({ tiles: [ME] }), "student", false)],
      ["still on his way", isUnheard(silent({ status: "connecting" }), "student", false)],
      ["the link is broken", isUnheard(silent({ status: "reconnecting" }), "student", false)],
    ];
    for (const [when, told] of quiet) assert.equal(told, false, when);
  });
  it("that line takes the place of what is off after joining, and waits for everything that is more important", () => {
    for (const said of ["unseen", "micOff"] as const) assert.deepEqual(message({ said, unheard: true }), { kind: "unheard" });
    for (const said of ["cameraOn", "cameraOff", "rotated", "enlarged"] as const) assert.deepEqual(message({ said, unheard: true }), { kind: "said", said });
    assert.deepEqual(message({ unheard: true, frozen: true, weak: "own" }), { kind: "unheard" });
    const sharing = { key: "anna:screen", name: "Анна" };
    assert.deepEqual(message({ unheard: true, sharing }), { kind: "sharing", ...sharing });
    assert.deepEqual(message({ unheard: true, link: null }), { kind: "link", address: null });
    assert.deepEqual(message({ unheard: true, snapshot: snapshot({ notice: { kind: "flipFailed", at: 0 } }) }), { kind: "notice", notice: "flipFailed" });
    assert.deepEqual(message({ said: "unseen", unheard: false }), { kind: "said", said: "unseen" });
  });
  it("a leader's screen that comes behind a pinned picture is told of until the pin is off", () => {
    const screen = tile("anna", { role: "leader", screen: true });
    const own = tile("kirill", { screen: true });
    const asks = (patch: Partial<Parameters<typeof sharedBehindPin>[0]>) => sharedBehindPin({ tiles: [ANNA, KIRILL, screen, ME], pinnedKey: KIRILL.key, known: [], asked: null, ...patch });
    assert.equal(asks({}), screen.key);
    assert.equal(asks({ known: [screen.key], asked: screen.key }), screen.key);
    // It was there when he pinned another: his own choice.
    assert.equal(asks({ known: [screen.key] }), null);
    assert.equal(asks({ pinnedKey: null, asked: screen.key }), null);
    assert.equal(asks({ pinnedKey: screen.key }), null);
    assert.equal(asks({ tiles: [ANNA, KIRILL, ME], known: [screen.key], asked: screen.key }), null);
    // Of a pupil nobody is told.
    assert.equal(asks({ tiles: [ANNA, KIRILL, own, ME], pinnedKey: ANNA.key }), null);
  });
  it("a long one is known before it is drawn", () => {
    assert.ok(fitsLine("В звонке больше никого.", 230));
    assert.ok(!fitsLine("Ведущий выключил микрофон. Включить его можно в любой момент.", 230));
  });
});

describe("a message of several lines", () => {
  it("is narrowed until its lines are alike, and left alone when it fits", () => {
    const text = "Связь прервалась — подключаемся снова…";
    assert.equal(balancedWidth(text, 400), undefined);
    const width = balancedWidth(text, 260)!;
    assert.ok(width < 200 && width * 2 > text.length * 7.6, String(width));
    assert.ok(balancedWidth(text, 120)! <= 120);
  });
});

describe("the one card", () => {
  it("could not join, then a device, then the weak link", () => {
    assert.deepEqual(callProblem(snapshot({ problem: { kind: "server" }, cameraProblem: "busy" }), true), { source: "join", kind: "server" });
    assert.deepEqual(callProblem(snapshot({ problem: { kind: "refused", text: "Мест нет" } })), { source: "join", kind: "refused", text: "Мест нет" });
    assert.deepEqual(callProblem(snapshot({ problem: { kind: "network", offline: true } })), { source: "join", kind: "offline" });
    assert.deepEqual(callProblem(snapshot({ problem: { kind: "network", offline: false } })), { source: "join", kind: "network" });
    assert.deepEqual(callProblem(snapshot({ cameraProblem: "busy", micProblem: "missing" }), true), { source: "device", device: "camera", kind: "busy", action: "retryCamera" });
    assert.deepEqual(callProblem(snapshot({ micProblem: "missing" })), { source: "device", device: "mic", kind: "missing", action: "retryMic" });
    assert.deepEqual(callProblem(snapshot(), true), { source: "weak" });
    assert.equal(callProblem(snapshot()), null);
  });
  it("a refusal of both is one card, and leads to the settings when the phone will not ask again", () => {
    const denied = { cameraProblem: "denied", micProblem: "denied" } as const;
    assert.deepEqual(callProblem(snapshot(denied)), { source: "device", device: "both", kind: "denied", action: "retryBoth" });
    assert.equal((callProblem(snapshot({ ...denied, permissionBlocked: true })) as { action: string }).action, "settings");
    assert.equal((callProblem(snapshot({ cameraProblem: "denied", permissionBlocked: true })) as { action: string }).action, "settings");
  });
  it("an unknown failure reads as a taken camera, a browser that cannot has no button", () => {
    assert.deepEqual(callProblem(snapshot({ cameraProblem: "other" })), { source: "device", device: "camera", kind: "busy", action: "retryCamera" });
    assert.equal((callProblem(snapshot({ cameraProblem: "unsupported" })) as { action: null }).action, null);
  });
});

describe("the main button of the check", () => {
  it("says what the press does now", () => {
    assert.equal(joinButton(snapshot({ status: "preview" })), "join");
    assert.equal(joinButton(snapshot({ status: "preview", cameraOn: false, cameraBusy: true })), "join");
    assert.equal(joinButton(snapshot({ status: "preview", cameraOn: false })), "withoutCamera");
    assert.equal(joinButton(snapshot({ status: "preview", micOn: false })), "withoutMic");
    assert.equal(joinButton(snapshot({ status: "preview", cameraOn: false, micOn: false })), "withoutBoth");
    assert.equal(joinButton(snapshot({ status: "connecting" })), "joining");
    assert.equal(joinButton(snapshot({ status: "preview", problem: { kind: "elsewhere" } })), "moveHere");
    assert.equal(joinButton(snapshot({ status: "preview", problem: { kind: "network", offline: false } })), "retry");
    assert.equal(joinButton(snapshot({ status: "preview", problem: { kind: "refused", text: "" } })), "join");
    // No internet: «Войти в звонок» waits for it, «Повторить» would only fail once more.
    const offline = snapshot({ status: "preview", problem: { kind: "network", offline: true } });
    assert.notEqual(joinButton(offline), "retry");
    assert.equal(joinBlocked(offline), true);
    assert.equal(joinBlocked(snapshot({ status: "preview", problem: { kind: "network", offline: false } })), false);
    assert.equal(joinBlocked(snapshot({ status: "preview" })), false);
  });
});

describe("moderation", () => {
  it("a leader acts on students only, a student on nobody", () => {
    assert.equal(canModerate("leader", KIRILL), true);
    assert.equal(canModerate("leader", ANNA), false);
    assert.equal(canModerate("leader", ME), false);
    assert.equal(canModerate("student", KIRILL), false);
  });
});
