// The whiteboard's sync engine (docs/spec/93-sync-whiteboard.md §3.8.5, §6; 94 R6; 95-sync-whiteboard C6 – C8): the outbox (one
// request in flight, merged creates, growing pauses 2 … 15 s on network / 429, a hung request, `taken` re-created, `skipped` →
// resync, 410 → closed), the own echo, the remote live strokes (order, cancel, stale, dropped when the stored line arrives),
// undo / redo, the stream's `connected` → a read repeated until it works, why the board closed, `moved`, busy pictures.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload } from "../src/api/types";
import type { ImageData, StrokeData, WhiteboardState } from "../src/domain/whiteboard";
import { BoardEngine, type BoardEngineApi, type BoardToast } from "../src/screens/board/board-engine";
import { keepOutbox } from "../src/screens/board/board-kept-outbox";
import { IMAGE_BUSY_PAUSE_MS, LIVE_STALE_MS, LONG_TIMEOUT_MS, SAVE_TIMEOUT_MS, SNAPSHOT_TIMEOUT_MS, type ClientOp } from "../src/screens/board/board-logic";
import { createBoardParking } from "../src/services/board-outbox/board-parking";
import { BOARD_STATE, FakeBoardApi, ManualClock, apiError, openView, settle, strokeItem } from "./board-support";

/** Copies lie 24 to the right and under. */
const SHIFT = { dx: 24, dy: 24 };
const PEN: StrokeData = { tool: "pen", color: "#1f2328", width: 4, points: [0, 0, 5, 5, 10, 10] };

function setup(options: { role?: "leader" | "student"; state?: WhiteboardState } = {}) {
  const clock = new ManualClock();
  const api = new FakeBoardApi();
  let counter = 0;
  const engine = new BoardEngine({
    api,
    userId: "me",
    role: options.role ?? "leader",
    clientId: "cAAAA1",
    initial: { state: options.state ?? BOARD_STATE, items: [strokeItem("old", "someone")] },
    timers: clock,
    newId: () => `id${++counter}`,
  });
  engine.start();
  const toasts: BoardToast[] = [];
  engine.onToast((toast) => toasts.push(toast));
  return { clock, api, engine, toasts };
}

const createdIds = (ops: ClientOp[]) => ops.flatMap((op) => (op.type === "create" ? op.items.map((item) => item.id) : []));

describe("board engine outbox", () => {
  it("sends a finished stroke as one create and keeps one undo entry", async () => {
    const { clock, api, engine } = setup();
    engine.create("STROKE", 0, PEN);
    assert.equal(engine.getSnapshot().undo, 1);
    assert.ok(engine.items.has("id1"));
    await clock.advance(0);
    assert.equal(api.applied.length, 1);
    assert.deepEqual(createdIds(api.applied[0]), ["id1"]);
  });

  it("keeps one request in flight and glues what was queued meanwhile into the next one", async () => {
    const { clock, api, engine } = setup();
    api.manual = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.create("STROKE", 0, PEN);
    engine.create("STROKE", 0, PEN);
    await clock.advance(100);
    assert.equal(api.applied.length, 1, "the second batch waits for the first answer");
    api.answer();
    await clock.advance(0);
    assert.equal(api.applied.length, 2);
    assert.equal(api.applied[1].length, 1, "two creates went as one op");
    assert.deepEqual(createdIds(api.applied[1]), ["id2", "id3"]);
  });

  it("retries after 2 s on a network failure and shows offline meanwhile", async () => {
    const { clock, api, engine } = setup();
    api.failWith = apiError("network", 0);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.equal(engine.getSnapshot().connection, "offline");
    assert.equal(api.applied.length, 1);
    await clock.advance(1999);
    assert.equal(api.applied.length, 1);
    await clock.advance(1);
    assert.equal(api.applied.length, 2);
    assert.deepEqual(createdIds(api.applied[1]), ["id1"]);
  });

  it("the pause grows 2, 4, 8, 15, 15 s while the server is down, and starts over after a success", async () => {
    const { clock, api, engine } = setup();
    const down = () => {
      api.failWith = apiError("serviceUnavailable", 503);
    };
    down();
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    for (const pause of [2000, 4000, 8000, 15_000, 15_000]) {
      const sent = api.applied.length;
      down();
      await clock.advance(pause - 1);
      assert.equal(api.applied.length, sent, `not before ${pause} ms`);
      await clock.advance(1);
      assert.equal(api.applied.length, sent + 1);
    }
    api.failWith = null;
    await clock.advance(15_000);
    assert.equal(engine.queued.length, 0);
    down();
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    const sent = api.applied.length;
    await clock.advance(2000);
    assert.equal(api.applied.length, sent + 1);
  });

  // Site 66ab6fd8: every line drawn without a connection counted as one more failure, and the next pause was fifteen seconds.
  it("lines drawn while a retry waits try at once and do not make its pause, or the next one, longer", async () => {
    const { clock, api, engine } = setup();
    const down = () => {
      api.failWith = apiError("network", 0);
    };
    down();
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    for (let line = 0; line < 10; line += 1) {
      down();
      engine.create("STROKE", 0, PEN);
      await clock.advance(10);
    }
    const sent = api.applied.length;
    assert.equal(sent, 11);
    down();
    await clock.advance(1900);
    assert.equal(api.applied.length, sent + 1, "the one retry, two seconds after the first failure");
    down();
    await clock.advance(3999);
    assert.equal(api.applied.length, sent + 1);
    await clock.advance(1);
    assert.equal(api.applied.length, sent + 2, "the second pause is four seconds, not fifteen");
  });

  // Site 465cffcd: a line went through before the retry, the old timer stayed, and the next failure waited for it.
  it("a success before the retry takes its timer away", async () => {
    const { clock, api, engine } = setup();
    for (const pause of [0, 2000, 4000]) {
      api.failWith = apiError("network", 0);
      if (pause === 0) engine.create("STROKE", 0, PEN);
      await clock.advance(pause);
    }
    // The next retry is eight seconds away; a new line goes through now.
    api.failWith = null;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.equal(engine.queued.length, 0);
    api.failWith = apiError("network", 0);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    const sent = api.applied.length;
    await clock.advance(2000);
    assert.equal(api.applied.length, sent + 1, "two seconds, not what was left of the eight");
  });

  it("a hung save counts as no connection after its limit — 10 s and a millisecond per point — and is sent again", async () => {
    const { clock, api, engine, toasts } = setup();
    api.hang = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.create("STROKE", 0, PEN);
    await clock.advance(SAVE_TIMEOUT_MS + 2);
    assert.equal(api.applied.length, 1);
    assert.notEqual(engine.getSnapshot().connection, "offline");
    await clock.advance(1);
    assert.equal(engine.getSnapshot().connection, "offline");
    await clock.advance(2000);
    // The hung batch goes first, what was drawn meanwhile is glued to it.
    assert.deepEqual(createdIds(api.applied[1]), ["id1", "id2"]);
    assert.deepEqual(toasts, []);
  });

  it("retries a rate-limited batch too, and never shows a toast for it", async () => {
    const { clock, api, engine, toasts } = setup();
    api.failWith = apiError("rateLimited", 429);
    engine.create("STROKE", 0, PEN);
    await clock.advance(2000);
    assert.equal(api.applied.length, 2);
    assert.equal(toasts.length, 0);
  });

  it("re-creates the own stroke under a new id when its id was taken", async () => {
    const { clock, api, engine } = setup();
    api.nextResult = { skipped: 0, taken: ["id1"] };
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    api.nextResult = { skipped: 0, taken: [] };
    await clock.advance(0);
    assert.equal(engine.items.has("id1"), false);
    assert.ok(engine.items.has("id2"));
    assert.deepEqual(createdIds(api.applied[1]), ["id2"]);
  });

  it("reads the board again when the server skipped something", async () => {
    const { clock, api, engine } = setup();
    api.nextResult = { skipped: 1, taken: [] };
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.equal(api.boardReads, 1);
  });

  it("stops writing when the board closed (410)", async () => {
    const { clock, api, engine } = setup();
    api.failWith = apiError("boardClosed", 410);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.equal(engine.getSnapshot().closed, true);
    assert.equal(engine.getSnapshot().closeReason, "expired");
    assert.equal(engine.canDraw(), false);
    engine.create("STROKE", 0, PEN);
    await clock.advance(4000);
    assert.equal(api.applied.length, 1);
  });

  it("shows a refused batch as a toast and reads the board again", async () => {
    const { clock, api, engine, toasts } = setup();
    api.failWith = apiError("invalidData", 400);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.deepEqual(toasts, [{ kind: "saveFailed", error: "invalidData" }]);
    assert.equal(api.boardReads, 1);
  });
});

describe("«Нет связи» is over as soon as the server has said anything", () => {
  const said = ({ connection, waiting }: ReturnType<BoardEngine["getSnapshot"]>) => [connection, waiting];
  const connected = async (role: "leader" | "student" = "leader") => {
    const board = setup({ role });
    board.engine.handleEvent({ type: "connected" });
    await board.clock.advance(0);
    return board;
  };
  const LOCKED = { ...BOARD_STATE, studentsLocked: true };

  // The banner stood over a board that was all right until the teacher's next press, and a lock pressed as he left was thrown away.
  it("a lock whose echo has come and whose answer is lost is saved: nothing waits, and the next one still goes out as he leaves", async () => {
    const { clock, api, engine } = await connected();
    api.manual = true;
    engine.sendState({ studentsLocked: true });
    await clock.advance(0);
    engine.handleEvent({ type: "state", clientId: "cAAAA1", actorId: "me", state: LOCKED });
    api.refuse(apiError("network", 0));
    await clock.advance(0);
    assert.deepEqual(said(engine.getSnapshot()), ["live", false]);
    engine.sendState({ studentsLocked: false });
    engine.park(() => undefined);
    await clock.advance(0);
    assert.deepEqual(api.applied.at(-1), [{ type: "state", studentsLocked: false }]);
  });

  it("… also when it is the second attempt: the first one had found no server", async () => {
    const { clock, api, engine } = await connected();
    api.failWith = apiError("network", 0);
    engine.sendState({ studentsLocked: true });
    await clock.advance(0);
    assert.deepEqual(said(engine.getSnapshot()), ["offline", true]);
    api.manual = true;
    await clock.advance(2000);
    engine.handleEvent({ type: "state", clientId: "cAAAA1", actorId: "me", state: LOCKED });
    api.refuse(apiError("network", 0));
    await clock.advance(0);
    assert.deepEqual(said(engine.getSnapshot()), ["live", false]);
  });

  it("a line, a picture that is refused after a lost connection: the server is there", async () => {
    const line = await connected();
    line.api.failWith = apiError("network", 0);
    line.engine.create("STROKE", 0, PEN);
    await line.clock.advance(0);
    line.api.failWith = apiError("boardLocked", 403);
    await line.clock.advance(2000);
    assert.deepEqual(said(line.engine.getSnapshot()), ["live", false]);

    const picture = await connected();
    picture.api.imageFailures = [apiError("network", 0), apiError("boardTooMany", 413)];
    picture.engine.uploadImage({ uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: 1 }, { x: 0, y: 0, w: 9, h: 9 }, 0);
    await picture.clock.advance(0);
    assert.deepEqual(said(picture.engine.getSnapshot()), ["offline", true]);
    await picture.clock.advance(2000);
    assert.deepEqual(said(picture.engine.getSnapshot()), ["live", false]);
  });
});

describe("board engine undo", () => {
  it("undoes a stroke with a remove and redoes it with a restore", async () => {
    const { clock, api, engine } = setup();
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.undo();
    assert.equal(engine.items.has("id1"), false);
    assert.equal(engine.getSnapshot().undo, 0);
    assert.equal(engine.getSnapshot().redo, 1);
    engine.redo();
    assert.ok(engine.items.has("id1"));
    await clock.advance(0);
    const types = api.applied.flat().map((op) => op.type);
    assert.deepEqual(types, ["create", "remove", "restore"]);
  });

  it("does nothing for a student while the board is locked", () => {
    const { engine } = setup({ role: "student", state: { ...BOARD_STATE, studentsLocked: false } });
    engine.create("STROKE", 0, PEN);
    engine.handleEvent({ type: "state", clientId: "other", actorId: "teacher", state: { ...BOARD_STATE, studentsLocked: true } });
    engine.undo();
    assert.ok(engine.items.has("id1"));
  });

  it("removes a cleared page in one entry", () => {
    const { engine } = setup();
    engine.create("STROKE", 0, PEN);
    engine.create("STROKE", 0, PEN);
    const before = engine.getSnapshot().undo;
    engine.remove(["id1", "id2", "old"]);
    assert.equal(engine.getSnapshot().undo, before + 1);
    engine.undo();
    assert.ok(engine.items.has("old") && engine.items.has("id1") && engine.items.has("id2"));
  });

  it("is of the open sheet alone: a step on another one is not seen and stays for it", async () => {
    const { engine } = setup();
    const counts = () => [engine.getSnapshot().undo, engine.getSnapshot().redo];
    engine.create("STROKE", 0, PEN);
    engine.create("STROKE", 1, PEN);
    engine.create("STROKE", 1, PEN);
    assert.deepEqual(counts(), [1, 0]);
    engine.undo();
    assert.deepEqual([engine.items.has("id1"), engine.items.has("id3")], [false, true]);
    engine.showPage(1);
    assert.deepEqual(counts(), [2, 0]);
    engine.undo();
    assert.equal(engine.items.has("id3"), false);
    // A new line here takes «Вернуть» of this sheet, not of the other one.
    engine.create("STROKE", 1, PEN);
    assert.deepEqual(counts(), [2, 0]);
    engine.showPage(0);
    assert.deepEqual(counts(), [0, 1]);
    engine.redo();
    assert.ok(engine.items.has("id1"));
  });

  it("a photo that was put on the sheet it was chosen for is a step of that sheet", () => {
    const { engine } = setup();
    const id = engine.uploadImage({ uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: 1 }, { x: 0, y: 0, w: 10, h: 10 }, 1);
    engine.pushUndo({ kind: "add", ids: [id] });
    assert.equal(engine.getSnapshot().undo, 0);
    engine.showPage(1);
    assert.equal(engine.getSnapshot().undo, 1);
  });
});

describe("the sheets of the board", () => {
  const NAMED: WhiteboardState = { pageCount: 3, studentsLocked: false, teacherPage: 0, owners: [null, { id: "me", name: "Я" }, { id: "artem", name: "Артём К." }] };
  const state = (patch: Partial<WhiteboardState>, clientId = "cT", actorId = "teacher") => ({ type: "state" as const, clientId, actorId, state: { ...NAMED, ...patch } });

  it("a student draws on his own sheet and on the shared one, on another's nothing", () => {
    const { engine } = setup({ role: "student", state: NAMED });
    assert.deepEqual([0, 1, 2].map((page) => engine.canDraw(page)), [true, true, false]);
    engine.showPage(2);
    assert.equal(engine.canDraw(), false);
    assert.equal(setup({ state: NAMED }).engine.canDraw(2), true, "a leader everywhere");
  });

  it("the own echo of a state is applied, in the order of the server; sheets and names never get fewer", () => {
    const { engine } = setup({ role: "student", state: NAMED });
    const heard: [number, boolean, string | null][] = [];
    engine.onState((next, _previous, { clientId, first }) => heard.push([next.pageCount, first, clientId]));
    // He has added a sheet a moment before the lock: the event of it came after, and the lock looked open.
    engine.addSheet({ page: 3, owners: [...NAMED.owners, { id: "me", name: "Я" }] });
    assert.equal(heard.length, 0, "what is done here is not news of the server");
    engine.handleEvent(state({ studentsLocked: true }));
    assert.deepEqual([engine.state.pageCount, engine.state.owners.length, engine.state.studentsLocked], [4, 4, true]);
    engine.handleEvent(state({ pageCount: 4, studentsLocked: false }, "cAAAA1", "me"));
    assert.equal(engine.state.studentsLocked, false);
    assert.deepEqual(heard, [[4, true, "cT"], [4, false, "cAAAA1"]]);
  });

  it("what a leader has pressed and not sent yet is not taken back by an older event", async () => {
    const { clock, api, engine } = setup({ state: NAMED });
    api.manual = true;
    engine.sendState({ teacherPage: 1 });
    await clock.advance(0);
    engine.sendState({ teacherPage: 2 });
    engine.handleEvent(state({ teacherPage: 1 }, "cAAAA1", "me"));
    assert.equal(engine.state.teacherPage, 2);
  });

  // Two teachers turn within half a second: the press of the first, its answer still on the way, lay over the turn of the second.
  it("… but a newer one of another leader is: the own echo has come before it, so the press was applied", async () => {
    const { clock, api, engine } = setup({ state: NAMED });
    api.manual = true;
    engine.sendState({ teacherPage: 1 });
    await clock.advance(0);
    engine.handleEvent(state({ teacherPage: 2 }, "cOTHER", "igor"));
    assert.equal(engine.state.teacherPage, 1, "applied before the own press: it is the older one");
    engine.handleEvent(state({ teacherPage: 1 }, "cAAAA1", "me"));
    engine.handleEvent(state({ teacherPage: 2 }, "cOTHER", "igor"));
    assert.equal(engine.state.teacherPage, 2);
    // The answer is lost: the press is not sent once more over the turn that came after it.
    api.refuse(apiError("network", 0));
    await clock.advance(2000);
    assert.equal(engine.state.teacherPage, 2);
    assert.equal(api.applied.length, 1);
  });

  it("the answer to «Новый лист»: a leader's is where the teacher is, a student's is not", () => {
    for (const role of ["leader", "student"] as const) {
      const { engine } = setup({ role, state: NAMED });
      engine.addSheet({ page: 3, owners: [...NAMED.owners, null] });
      assert.deepEqual([engine.state.pageCount, engine.state.teacherPage], [4, role === "leader" ? 3 : 0]);
      // The event of it has come first: nothing is taken away.
      engine.addSheet({ page: 2, owners: NAMED.owners });
      assert.deepEqual([engine.state.pageCount, engine.state.owners.length], [4, 4]);
    }
  });

  it("a turn that waits behind a line does not take the class back from the new sheet of a leader", async () => {
    const { clock, api, engine } = setup({ state: NAMED });
    api.manual = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.sendState({ teacherPage: 2, studentsLocked: true });
    engine.addSheet({ page: 3, owners: [...NAMED.owners, null] });
    api.answer();
    await clock.advance(0);
    const told = api.applied.slice(1).flat().filter((op) => op.type === "state");
    assert.equal(told.findLast((op) => op.teacherPage !== undefined)?.teacherPage, 3, "the last word is where he is");
    assert.ok(told.some((op) => op.studentsLocked === true), "the lock beside it is not lost");
    assert.ok(!told.some((op) => op.teacherPage === 2));
  });

  it("… nor one that is on its way while the sheet is added: he says once more where he is; a student says nothing", async () => {
    for (const role of ["leader", "student"] as const) {
      const { clock, api, engine } = setup({ role, state: NAMED });
      api.manual = true;
      if (role === "leader") engine.sendState({ teacherPage: 2 });
      await clock.advance(0);
      engine.addSheet({ page: 3, owners: [...NAMED.owners, null] });
      api.answer();
      await clock.advance(0);
      assert.deepEqual(api.applied.flat(), role === "leader" ? [{ type: "state", teacherPage: 2 }, { type: "state", teacherPage: 3 }] : []);
    }
  });

  it("until the server has told its state on this visit nobody knows whether the kept answer is right; after a pause of the page again", async () => {
    const { clock, api, engine } = setup({ state: NAMED });
    assert.equal(engine.stateReceived, false);
    api.board = openView([], NAMED);
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    assert.equal(engine.stateReceived, true);
    engine.dispose();
    engine.start();
    assert.equal(engine.stateReceived, false);
  });

  it("a call goes to the one who follows, not to the board", () => {
    const { engine } = setup({ role: "student", state: NAMED });
    const calls: unknown[] = [];
    engine.onCall((call) => calls.push(call));
    engine.handleEvent({ type: "call", to: "teacher", guide: "cT", page: 2 });
    assert.deepEqual([calls, engine.state.teacherPage], [[{ to: "teacher", guide: "cT", page: 2 }], 0]);
    engine.noteTeacherPage(2);
    assert.equal(engine.state.teacherPage, 2);
  });

  // The lesson was moved, its board swept and begun anew: the sheet of his line is somebody else's now.
  it("a line the server has skipped is said once the board has been read: another's sheet, no such sheet; anything else is not", async () => {
    for (const [page, why] of [[2, "foreignSheet"], [7, "badPage"], [1, null]] as const) {
      const { clock, api, engine, toasts } = setup({ role: "student", state: { ...NAMED, owners: [] } });
      api.nextResult = { skipped: 1, taken: [] };
      api.board = openView([], NAMED);
      engine.create("STROKE", page, PEN);
      await clock.advance(0);
      assert.equal(engine.items.has("id1"), false);
      assert.deepEqual(toasts, why ? [{ kind: "lineLost", why }] : []);
      api.nextResult = { skipped: 0, taken: [] };
      engine.requestSnapshot();
      await clock.advance(0);
      assert.equal(toasts.length, why ? 1 : 0, "once");
    }
  });
});

// A real server reads the board when the request comes, and the answer may be seconds on its way: what has happened since is newer than it.
describe("a read of the board whose answer is late", () => {
  const LOCKED: WhiteboardState = { ...BOARD_STATE, pageCount: 7, teacherPage: 5, studentsLocked: true };
  async function reading(role: "leader" | "student" = "student") {
    const room = setup({ role });
    const { api, clock, engine } = room;
    api.board = openView([strokeItem("old", "me")]);
    api.holdReads = true;
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    const answer = async () => {
      api.answerRead();
      await clock.advance(0);
    };
    return { ...room, answer };
  }

  it("does not take back a turn and a lock that came while it was on its way", async () => {
    const { engine, answer } = await reading();
    const heard: [number, string | null, boolean][] = [];
    engine.onState((next, _previous, { clientId, first }) => heard.push([next.teacherPage, clientId, first]));
    engine.handleEvent({ type: "state", clientId: "cT", actorId: "teacher", state: LOCKED });
    await answer();
    assert.deepEqual([engine.state.teacherPage, engine.state.studentsLocked, engine.state.pageCount], [5, true, 7]);
    assert.deepEqual(heard.map(([page]) => page), [5, 5], "nobody is led back");
    // The next read begins after them: it is the truth again.
    engine.requestSnapshot();
    await answer();
    assert.equal(engine.state.teacherPage, 0);
  });

  it("does not take back what a leader has just pressed, also while the press is on its way", async () => {
    const { api, clock, engine, answer } = await reading("leader");
    api.manual = true;
    engine.sendState({ teacherPage: 1 });
    await clock.advance(0);
    await answer();
    assert.equal(engine.state.teacherPage, 1);
  });

  it("keeps the line that was saved meanwhile, does not bring back what was rubbed out, and leaves a move where it was made", async () => {
    const { api, clock, engine, answer } = await reading();
    engine.create("STROKE", 0, PEN);
    engine.addLocal(strokeItem("gone", "me"));
    api.board = openView([strokeItem("gone", "me")]);
    engine.remove(["old"]);
    await clock.advance(0);
    const moved: StrokeData = { ...PEN, points: [100, 100, 110, 110] };
    engine.applyChanges([{ id: "id1", before: PEN, after: moved }]);
    await clock.advance(0);
    assert.equal(engine.queued.length, 0);
    await answer();
    assert.deepEqual(engine.items.get("id1")?.data, moved, "on the sheet of the one who has drawn it, as the server has it");
    assert.equal(engine.items.has("old"), false);
  });

  it("keeps a line brought back by «Отменить» and a picture that has arrived", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    engine.addLocal(strokeItem("mine", "me"));
    engine.remove(["mine"]);
    await clock.advance(0);
    api.board = openView([]);
    api.holdReads = true;
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    engine.undo();
    const picture = engine.uploadImage({ uri: "file:///p.jpg", name: "p.jpg", mimeType: "image/jpeg", size: 10 } as PhotoUpload, { x: 0, y: 0, w: 1, h: 1 } as ImageData, 0);
    await clock.advance(0);
    assert.equal(engine.queued.length, 0);
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual([...engine.items.keys()].sort(), ["mine", picture].sort());
  });

  it("what somebody else has done to the line since is newer than both", async () => {
    const { clock, engine, answer } = await reading();
    engine.create("STROKE", 0, PEN);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.applyChanges([{ id: "id1", before: PEN, after: { ...PEN, color: "#ff0000" } }]);
    await clock.advance(0);
    const theirs = { ...engine.items.get("id1")!, data: { ...PEN, points: [7, 7, 8, 8] } };
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [theirs], removed: ["id2"] });
    await answer();
    assert.deepEqual(engine.items.get("id1")?.data, theirs.data);
    assert.equal(engine.items.has("id2"), false, "the teacher has rubbed it out");
  });

  // The answer to the first line was lost, so the batch that repeats it has «skipped» something: of its other two lines nothing was kept over the answer.
  it("keeps the new lines of a save of which the server had one already; the next read is the truth about all of them", async () => {
    const { api, clock, engine, toasts } = setup({ role: "student" });
    for (let line = 0; line < 3; line += 1) {
      api.failWith = apiError("network", 0);
      engine.create("STROKE", 0, PEN);
      await clock.advance(0);
    }
    api.board = openView([strokeItem("id1", "me")]);
    api.holdReads = true;
    api.nextResult = { skipped: 1, taken: [] };
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    assert.deepEqual([createdIds(api.applied.at(-1)!), engine.queued.length], [["id1", "id2", "id3"], 0]);
    api.board = openView(["id1", "id2"].map((id) => strokeItem(id, "me")));
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual([...engine.items.keys()].sort(), ["id1", "id2", "id3"]);
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual([...engine.items.keys()].sort(), ["id1", "id2"], "what the server does not have is not on the sheet");
    assert.deepEqual(toasts, []);
  });

  it("… and a line that is lost is said by that next read, not taken for saved by the one that was on its way", async () => {
    const { api, clock, engine, toasts } = setup({ role: "student" });
    api.board = openView([]);
    api.holdReads = true;
    api.nextResult = { skipped: 1, taken: [] };
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    engine.create("STROKE", 7, PEN);
    await clock.advance(0);
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual(toasts, []);
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual(toasts, [{ kind: "lineLost", why: "badPage" }]);
  });

  // «Отменить» went with the line in one save, «Вернуть» came after it: the answer to that save took the mark of the press that was still waiting.
  it("keeps a line that was brought back while its first save was on its way", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    api.failWith = apiError("network", 0);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    api.manual = true;
    engine.undo();
    await clock.advance(0);
    engine.redo();
    api.answer();
    await clock.advance(0);
    assert.deepEqual(engine.unconfirmed, [{ type: "restore", ids: ["id1"] }]);
    const said: boolean[] = [];
    void engine.saved(0).then((saved) => said.push(saved));
    api.board = openView([]);
    engine.requestSnapshot();
    await clock.advance(0);
    assert.ok(engine.items.has("id1"));
    assert.deepEqual(said, [], "«Сдать» waits for it, too");
    api.answer();
    await clock.advance(0);
    assert.deepEqual(said, [true]);
  });

  // «К занятию» and back while the first read was still on its way.
  it("of an earlier visit changes nothing: what is saved on this one stays", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    const parking = createBoardParking<BoardEngine>(() => () => undefined);
    api.manual = true;
    api.holdReads = true;
    api.board = openView([]);
    engine.create("STROKE", 0, PEN);
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    parking.leave("me les", engine, parking.era());
    parking.take("me les");
    engine.start();
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    api.answer();
    await clock.advance(0);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    api.answer();
    await clock.advance(0);
    api.answerRead();
    await clock.advance(0);
    assert.equal(engine.stateReceived, false, "nobody has asked for it any more");
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual([...engine.items.keys()].sort(), ["id1", "id2"]);
    assert.equal(engine.stateReceived, true);
  });

  it("is over with that read: a line the server has lost since is gone after the next one", async () => {
    const { clock, engine, answer } = await reading();
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    await answer();
    assert.ok(engine.items.has("id1"));
    engine.requestSnapshot();
    await answer();
    assert.equal(engine.items.has("id1"), false);
  });
});

describe("board engine stream", () => {
  it("skips the own echo only when both the client and the actor are the viewer's", () => {
    const { engine } = setup();
    engine.handleEvent({ type: "items", clientId: "cAAAA1", actorId: "me", items: [strokeItem("echo")], removed: [] });
    assert.equal(engine.items.has("echo"), false);
    engine.handleEvent({ type: "items", clientId: "cAAAA1", actorId: "intruder", items: [strokeItem("forged", "intruder")], removed: [] });
    assert.ok(engine.items.has("forged"));
    engine.handleEvent({ type: "items", clientId: "cOther", actorId: "teacher", items: [], removed: ["old"] });
    assert.equal(engine.items.has("old"), false);
  });

  // The randomized run of 01.01.2027: a thing rubbed out was back on the sheet, or stood where somebody else had left it, until the board was read again.
  it("what he has done with a thing himself lies over an older event about it; once it is saved the board is read", async () => {
    const theirs: StrokeData = { ...PEN, width: 9 };
    const { clock, api, engine } = setup();
    api.board = openView([strokeItem("old", "someone")]);
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    api.manual = true;
    engine.remove(["old"]);
    await clock.advance(0);
    const reads = api.boardReads;
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [{ ...strokeItem("old", "someone"), data: theirs }], removed: [] });
    assert.equal(engine.items.has("old"), false);
    api.board = openView([]);
    api.answer();
    await clock.advance(0);
    assert.equal(api.boardReads, reads + 1);
    // Brought back, it is as it was when it was rubbed out — by everybody.
    engine.restoreLocal(["old"]);
    assert.deepEqual(engine.items.get("old")?.data, theirs);
  });

  it("… and one that comes even later than the answer is found out by the own echo behind it", async () => {
    const { clock, api, engine } = setup();
    api.board = openView([strokeItem("old", "someone")]);
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    engine.remove(["old"]);
    await clock.advance(0);
    const reads = api.boardReads;
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [strokeItem("old", "someone")], removed: [] });
    api.board = openView([]);
    engine.handleEvent({ type: "items", clientId: "cAAAA1", actorId: "me", items: [], removed: ["old"] });
    await clock.advance(0);
    assert.deepEqual([api.boardReads, engine.items.has("old")], [reads + 1, false]);
    // Nobody else has touched it: the echo says nothing new, and nothing is read for it.
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.handleEvent({ type: "items", clientId: "cAAAA1", actorId: "me", items: [strokeItem("id1", "me")], removed: [] });
    await clock.advance(0);
    assert.equal(api.boardReads, reads + 1);
  });

  it("what is brought back comes as the server has it: somebody had moved it, and nobody has told of it here", async () => {
    const { clock, api, engine } = setup();
    api.board = openView([strokeItem("old", "me")]);
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    engine.remove(["old"]);
    await clock.advance(0);
    const theirs: StrokeData = { ...PEN, width: 9 };
    api.board = openView([{ ...strokeItem("old", "me"), data: theirs }]);
    engine.undo();
    await clock.advance(0);
    assert.deepEqual(engine.items.get("old")?.data, theirs);
  });

  it("… also when it has come during a read, and lies over that answer; «Сдать» waits for the read that knows", async () => {
    const { clock, api, engine } = setup();
    api.board = openView([strokeItem("old", "someone")]);
    engine.handleEvent({ type: "connected" });
    await clock.advance(0);
    engine.remove(["old"]);
    await clock.advance(0);
    api.holdReads = true;
    api.board = openView([]);
    engine.requestSnapshot();
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [strokeItem("old", "someone")], removed: [] });
    api.answerRead();
    await clock.advance(0);
    const reads = api.boardReads;
    engine.handleEvent({ type: "items", clientId: "cAAAA1", actorId: "me", items: [], removed: ["old"] });
    const handedIn = engine.saved(0);
    assert.equal(api.boardReads, reads + 1);
    api.answerRead();
    assert.equal(await handedIn, false, "what stood there at the press was not on the board");
    assert.equal(engine.items.has("old"), false);
  });

  it("tells the screen about a new state (a student follows the leader's page)", () => {
    const { engine } = setup({ role: "student" });
    const seen: [number, number][] = [];
    engine.onState((state, previous) => seen.push([previous.teacherPage, state.teacherPage]));
    engine.handleEvent({ type: "state", clientId: "cT", actorId: "teacher", state: { ...BOARD_STATE, teacherPage: 1 } });
    assert.deepEqual(seen, [[0, 1]]);
  });

  it("resyncs on `connected` and lays the events of the read over the snapshot", async () => {
    const { clock, api, engine } = setup();
    api.board = openView([strokeItem("fromServer", "teacher")], { ...BOARD_STATE, pageCount: 3 });
    engine.handleEvent({ type: "connected" });
    // An event that arrives while the snapshot is being read.
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [strokeItem("during", "teacher")], removed: [] });
    await clock.advance(0);
    assert.equal(engine.getSnapshot().connection, "live");
    assert.ok(engine.items.has("fromServer"));
    assert.ok(engine.items.has("during"));
    assert.equal(engine.items.has("old"), false, "the snapshot is the truth for the rest");
    assert.equal(engine.getSnapshot().state.pageCount, 3);
  });

  it("closes on a `closed` event with its reason; the first reason stays", async () => {
    const { clock, api, engine } = setup();
    engine.handleEvent({ type: "closed", reason: "cancelled" });
    assert.equal(engine.getSnapshot().closed, true);
    assert.equal(engine.getSnapshot().closeReason, "cancelled");
    // The next answer is a 404: «отменено» must not turn into «нет доступа».
    engine.setClosed("noAccess");
    assert.equal(engine.getSnapshot().closeReason, "cancelled");
    engine.requestSnapshot();
    await clock.advance(60_000);
    assert.equal(api.boardReads, 0, "a closed board is not read any more");
  });

  it("a read that fails is repeated until it works, and says so meanwhile", async () => {
    const { clock, api, engine } = setup();
    api.boardFailures = [apiError("network", 0), apiError("serviceUnavailable", 503), "hang"];
    api.board = openView([strokeItem("fromServer", "teacher")]);
    engine.handleEvent({ type: "connected" });
    await settle();
    assert.equal(api.boardReads, 1);
    assert.equal(engine.getSnapshot().snapshotFailing, true);
    // 1.5 s × 2ⁿ, spread ×0.7 … ×1.3.
    await clock.advance(1950);
    assert.equal(api.boardReads, 2);
    await clock.advance(3900);
    assert.equal(api.boardReads, 3);
    await clock.advance(SNAPSHOT_TIMEOUT_MS + 7800);
    assert.equal(api.boardReads, 4);
    assert.equal(engine.getSnapshot().snapshotFailing, false);
    assert.ok(engine.items.has("fromServer"));
  });

  it("a read answers why the board is gone: 404 — no access, 410 or a closed phase — expired, a session that ended — nothing", async () => {
    for (const [failure, reason] of [
      [apiError("lessonNotFound", 404), "noAccess"],
      [apiError("boardClosed", 410), "expired"],
      [apiError("sessionExpired", 401), null],
    ] as const) {
      const { clock, api, engine } = setup();
      api.boardFailures = [failure];
      engine.requestSnapshot();
      await clock.advance(20_000);
      assert.equal(engine.getSnapshot().closeReason, reason);
      assert.equal(api.boardReads, 1);
      assert.equal(engine.getSnapshot().snapshotFailing, false);
    }
    const closed = setup();
    closed.api.board = { ...openView(), phase: "closed", snapshot: null };
    closed.engine.requestSnapshot();
    await settle();
    assert.equal(closed.engine.getSnapshot().closeReason, "expired");
  });

  it("a refused stream asks the board why; a moved lesson hands over to the page", async () => {
    const { api, engine } = setup();
    let moved = 0;
    engine.onMoved(() => (moved += 1));
    engine.handleEvent({ type: "moved" });
    assert.equal(moved, 1);
    assert.equal(engine.getSnapshot().closed, false);
    api.board = { ...openView(), phase: "upcoming", snapshot: null };
    engine.onStreamState({ status: "refused", code: "serviceUnavailable", retryAt: "2026-12-21T10:00:05.000Z" });
    await settle();
    assert.equal(engine.getSnapshot().connection, "offline");
    assert.equal(api.boardReads, 1);
    assert.equal(moved, 2);
    assert.equal(engine.getSnapshot().closed, false);
    assert.ok(engine.items.has("old"), "nothing disappears before the page has changed");
  });
});

// The server draws the picture of «Сдать» from what it has.
describe("«Сдать» waits for what it is going to show", () => {
  it("until the last line of that sheet is at the server; the lines of another sheet are not waited for", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    assert.equal(await engine.saved(0), true, "nothing waits");
    api.failWith = apiError("serviceUnavailable", 503);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    const said: string[] = [];
    void engine.saved(1).then((saved) => said.push(`1 ${saved}`));
    void engine.saved(0).then((saved) => said.push(`0 ${saved}`));
    assert.equal(api.applied.length, 2, "at once, not after the rest of the pause");
    await clock.advance(0);
    assert.deepEqual(said, ["1 true", "0 true"]);
  });

  it("a rubbed out line, a move and a picture count, too", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    engine.addLocal(strokeItem("mine", "me"));
    api.manual = true;
    for (const act of [
      () => engine.applyChanges([{ id: "mine", before: PEN, after: PEN }]),
      () => engine.remove(["mine"]),
      () => engine.undo(),
    ]) {
      act();
      const said: boolean[] = [];
      void engine.saved(0).then((saved) => said.push(saved));
      await clock.advance(0);
      assert.deepEqual(said, []);
      api.answer();
      await clock.advance(0);
      assert.deepEqual(said, [true]);
    }
    api.imageFailures = [apiError("rateLimited", 429, { reason: "busy" })];
    engine.uploadImage({ uri: "file:///p.jpg", name: "p.jpg", mimeType: "image/jpeg", size: 10 } as PhotoUpload, { x: 0, y: 0, w: 1, h: 1 } as ImageData, 0);
    const said: boolean[] = [];
    void engine.saved(0).then((saved) => said.push(saved));
    await clock.advance(0);
    assert.deepEqual(said, []);
    await clock.advance(IMAGE_BUSY_PAUSE_MS);
    assert.deepEqual(said, [true]);
  });

  // A save took about as long as the pause between two strokes: there was always one more line on its way, and after ten seconds «Решение не отправилось».
  it("for what was on the sheet at the press, not for what is drawn after it", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    api.manual = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.create("STROKE", 0, PEN);
    const said: boolean[] = [];
    void engine.saved(0).then((saved) => said.push(saved));
    for (const [answers, known] of [[1, []], [2, [true]]] as const) {
      engine.create("STROKE", 0, PEN);
      api.answer();
      await clock.advance(0);
      assert.deepEqual(said, known, `after ${answers}`);
    }
    assert.ok(engine.queued.length + engine.unconfirmed.length > 0, "he draws on");
  });

  it("a line whose id was taken goes out under another one: that one is waited for", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    api.manual = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    const said: boolean[] = [];
    void engine.saved(0).then((saved) => said.push(saved));
    api.board = openView([strokeItem("id2", "me")]);
    api.answer({ skipped: 1, taken: ["id1"] });
    await clock.advance(0);
    assert.deepEqual(said, []);
    api.answer();
    await clock.advance(0);
    assert.deepEqual(said, [true]);
  });

  // «Стоп, сдаём» — and the drawing is switched off: the solution went to the check without its last line.
  it("refused, it has not arrived: false, unless the board turns out to have it", async () => {
    for (const has of [false, true]) {
      const { api, clock, engine } = setup({ role: "student" });
      api.manual = true;
      engine.create("STROKE", 0, PEN);
      await clock.advance(0);
      const said: boolean[] = [];
      void engine.saved(0).then((saved) => said.push(saved));
      api.board = openView(has ? [strokeItem("id1", "me")] : [], { ...BOARD_STATE, studentsLocked: true });
      api.refuse(apiError("boardLocked", 403));
      await clock.advance(0);
      assert.deepEqual(said, [has]);
    }
  });

  // 101-sync-contract §18.3, b: the read that was on its way took the line off the sheet, the next one saw no difference, and «Сдать» went on without it.
  it("… also when the board was being read at that moment: the answer that is older than the refusal decides nothing", async () => {
    for (const has of [false, true]) {
      const { api, clock, engine } = setup({ role: "student" });
      api.manual = true;
      engine.create("STROKE", 0, PEN);
      await clock.advance(0);
      api.holdReads = true;
      api.board = openView([]);
      engine.requestSnapshot();
      const said: boolean[] = [];
      void engine.saved(0).then((saved) => said.push(saved));
      api.refuse(apiError("boardLocked", 403));
      await clock.advance(0);
      api.board = openView(has ? [strokeItem("id1", "me")] : [], { ...BOARD_STATE, studentsLocked: true });
      api.answerRead();
      await clock.advance(0);
      assert.deepEqual(said, [], "the read that knows has only begun");
      assert.ok(engine.items.has("id1"), "until then it stays on the sheet");
      api.answerRead();
      await clock.advance(0);
      assert.deepEqual([said, engine.items.has("id1")], [[has], has]);
    }
  });

  it("skipped, a line that is not there has not arrived either; one that was there already has", async () => {
    for (const has of [false, true]) {
      const { api, clock, engine } = setup({ role: "student" });
      api.manual = true;
      engine.create("STROKE", 0, PEN);
      await clock.advance(0);
      const said: boolean[] = [];
      void engine.saved(0).then((saved) => said.push(saved));
      api.board = openView(has ? [strokeItem("id1", "me")] : []);
      api.answer({ skipped: 1, taken: [] });
      await clock.advance(0);
      assert.deepEqual(said, [has]);
    }
  });

  // 101-sync-contract §18.3, 2: what was pressed by one pupil went on, and was handed in by the next one of this phone.
  it("the board is let go — he has signed out —: what has not arrived by then will not, and that is said at once", async () => {
    for (const hold of [true, false]) {
      const { clock, api, engine } = setup();
      api.holdUploads = hold;
      if (!hold) api.imageFailures = [apiError("network", 0), apiError("network", 0), apiError("network", 0)];
      engine.uploadImage({ uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: 1 }, { x: 0, y: 0, w: 9, h: 9 }, 0);
      await clock.advance(10);
      const said: boolean[] = [];
      void engine.saved(0).then((saved) => said.push(saved));
      engine.park(() => undefined);
      await clock.advance(10);
      engine.dispose();
      await settle();
      assert.deepEqual(said, [false], hold ? "on its way" : "waits for the connection");
      api.arrive(apiError("network", 0));
      await clock.advance(SAVE_TIMEOUT_MS);
      assert.equal(clock.pending, 0);
    }
  });

  it("… and nothing is missing of what he has rubbed out or brought back himself since", async () => {
    const { clock, api, engine } = setup();
    api.manual = true;
    api.holdReads = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    // Half of the save is skipped; by the time the board is read he has undone the line, and brought it back.
    const said: boolean[] = [];
    void engine.saved(0).then((saved) => said.push(saved));
    engine.undo();
    api.answer({ skipped: 1, taken: [] });
    await clock.advance(0);
    api.board = openView([]);
    api.answer();
    await clock.advance(0);
    api.answerRead();
    await clock.advance(0);
    assert.deepEqual(said, [true]);
  });

  it("… nor of what the teacher has rubbed out since: it is not on his sheet any more", async () => {
    const { clock, api, engine } = setup({ role: "student" });
    api.holdReads = true;
    api.nextResult = { skipped: 1, taken: [] };
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [], removed: ["id1"] });
    const handedIn = engine.saved(0);
    api.board = openView([]);
    api.answerRead();
    assert.equal(await handedIn, true);
  });

  it("no longer than a save may take; of a board that has closed the server says it", async () => {
    const { api, clock, engine } = setup({ role: "student" });
    api.hang = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    const said: boolean[] = [];
    void engine.saved(0).then((saved) => said.push(saved));
    await clock.advance(SAVE_TIMEOUT_MS - 1);
    assert.deepEqual(said, []);
    await clock.advance(1);
    assert.deepEqual(said, [false]);
    const other = setup({ role: "student" });
    other.api.failWith = apiError("boardClosed", 410);
    other.engine.create("STROKE", 0, PEN);
    const end = other.engine.saved(0);
    await other.clock.advance(0);
    assert.equal(await end, true);
  });
});

describe("board engine marquee and the frame of «Сдать»", () => {
  it("draws again only when the set of the outlined items changes", () => {
    const { engine } = setup();
    const before = engine.getLive();
    engine.setMarqueeHits(["old"]);
    const outlined = engine.getLive();
    assert.notEqual(outlined, before);
    assert.deepEqual(outlined.hits.map((item) => item.id), ["old"]);
    engine.setMarqueeHits(["old"]);
    assert.equal(engine.getLive(), outlined);
    engine.setMarqueeHits([]);
    const cleared = engine.getLive();
    assert.deepEqual(cleared.hits, []);
    engine.setSubmitFrame(null);
    assert.equal(engine.getLive(), cleared);
  });

  // The layers draw from these objects alone: with the same object the React Compiler shows the previous picture.
  it("every step of a line being written is a new picture with its points", async () => {
    const { clock, engine } = setup();
    const chunk = (seq: number, points: number[]) =>
      engine.handleEvent({ type: "live", clientId: "cT", authorId: "teacher", strokeId: "L1", page: 0, seq, tool: "pen", color: "#1f2328", width: 4, points });
    chunk(0, [0, 0, 1, 1]);
    await clock.advance(100);
    const first = engine.getLive();
    assert.deepEqual(first.drafts[0].points, [0, 0, 1, 1]);
    chunk(1, [2, 2, 3, 3]);
    await clock.advance(100);
    assert.notEqual(engine.getLive(), first);
    assert.deepEqual(engine.getLive().drafts[0].points, [0, 0, 1, 1, 2, 2, 3, 3]);
    assert.deepEqual(first.drafts[0].points, [0, 0, 1, 1], "the previous picture does not change under the screen");
  });
});

describe("board engine pictures", () => {
  const PHOTO: PhotoUpload = { uri: "file:///picked.jpg", name: "photo.jpg", mimeType: "image/jpeg", size: 2048 };
  const BOX: ImageData = { x: 10, y: 10, w: 200, h: 100 };
  const busy = () => apiError("rateLimited", 429, { reason: "busy" });

  it("a busy board is asked again three times, five seconds apart, with the same id", async () => {
    const { clock, api, engine, toasts } = setup();
    api.imageFailures = [busy(), busy(), busy()];
    const id = engine.uploadImage(PHOTO, BOX, 0);
    await clock.advance(IMAGE_BUSY_PAUSE_MS - 1);
    assert.equal(api.uploads.length, 1);
    await clock.advance(1);
    assert.equal(api.uploads.length, 2);
    await clock.advance(2 * IMAGE_BUSY_PAUSE_MS);
    assert.deepEqual(api.uploads, [id, id, id, id]);
    assert.ok(engine.items.has(id));
    assert.deepEqual(toasts, []);
  });

  it("after the third time and on another refusal the picture goes with a toast, and its step of «Отменить» with it", async () => {
    const full = setup();
    full.api.imageFailures = [busy(), busy(), busy(), busy()];
    const first = full.engine.uploadImage(PHOTO, BOX, 0);
    await full.clock.advance(4 * IMAGE_BUSY_PAUSE_MS);
    assert.equal(full.engine.items.has(first), false);
    assert.equal(full.toasts.length, 1);

    const limited = setup();
    limited.api.imageFailures = [apiError("rateLimited", 429)];
    limited.engine.pushUndo({ kind: "add", ids: [limited.engine.uploadImage(PHOTO, BOX, 0)] });
    await limited.clock.advance(IMAGE_BUSY_PAUSE_MS);
    assert.equal(limited.api.uploads.length, 1);
    assert.deepEqual(limited.toasts, [{ kind: "imageFailed", error: "rateLimited" }]);

    assert.equal(limited.engine.getSnapshot().undo, 0);
  });

  it("without a connection it stays on the sheet and waits, as a line does; a hung upload counts as that", async () => {
    const { clock, api, engine, toasts } = setup();
    engine.handleEvent({ type: "connected" });
    api.board = openView([]);
    api.holdUploads = true;
    const id = engine.uploadImage(PHOTO, BOX, 0);
    engine.pushUndo({ kind: "add", ids: [id] });
    await clock.advance(LONG_TIMEOUT_MS);
    assert.deepEqual([engine.items.has(id), engine.getSnapshot().waiting, engine.getSnapshot().connection], [true, true, "offline"]);
    await clock.advance(2000);
    assert.deepEqual(api.uploads, [id, id]);
    // A line that gets through does not say that everything has.
    engine.setConnection("offline");
    const line = engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.equal(engine.getSnapshot().connection, "live");
    api.board = openView([line, { ...strokeItem(id, "me"), kind: "IMAGE", data: BOX }]);
    api.arrive();
    api.arrive();
    await clock.advance(0);
    assert.deepEqual([engine.items.has(id), engine.getSnapshot().waiting, engine.getSnapshot().undo], [true, false, 2]);
    assert.deepEqual(toasts, []);
  });

  // The camera puts an Android app in the background: that the drawing was switched off it learns from the refusal.
  it("refused because the drawing is switched off, it goes back to the page with its sheet; nothing is left of it here", async () => {
    const { clock, api, engine, toasts } = setup({ role: "student" });
    const back: unknown[] = [];
    engine.onPhotoBack((photo) => back.push(photo));
    api.board = openView([], { ...BOARD_STATE, studentsLocked: true });
    api.imageFailures = [apiError("boardLocked", 403)];
    const id = engine.uploadImage(PHOTO, BOX, 1);
    engine.pushUndo({ kind: "add", ids: [id] });
    engine.showPage(1);
    assert.equal(engine.getSnapshot().undo, 1);
    const handedIn = engine.saved(1);
    await clock.advance(0);
    assert.deepEqual(back, [{ id, file: PHOTO, width: 200, height: 100, at: 1 }]);
    assert.deepEqual([engine.items.has(id), engine.getSnapshot().undo, engine.state.studentsLocked], [false, 0, true]);
    assert.deepEqual(toasts, []);
    assert.equal(await handedIn, false, "a solution is not handed in without its photo");
    // Put again it goes under the same id: the server may have had it since an attempt whose answer was lost, and has the say where it stands.
    api.board = openView([{ ...strokeItem(id, "me"), page: 1, kind: "IMAGE", data: BOX }]);
    assert.equal(engine.uploadImage(PHOTO, { ...BOX, y: 300 }, 1, id), id);
    await clock.advance(0);
    assert.deepEqual([api.uploads, engine.items.get(id)?.data], [[id, id], BOX]);
  });

  it("refused when he has taken it off already, it holds no hand-in back", async () => {
    const { clock, api, engine, toasts } = setup();
    api.holdUploads = true;
    const id = engine.uploadImage(PHOTO, BOX, 0);
    const handedIn = engine.saved(0);
    engine.remove([id]);
    await clock.advance(0);
    api.arrive(apiError("boardTooMany", 413));
    await clock.advance(0);
    assert.deepEqual([await handedIn, toasts], [true, []]);
  });

  // The answer to the first attempt was lost, and with it the stream: what has become of the picture since, nobody has told.
  it("arrived with an attempt whose answer was lost, it is as the board has it: moved or rubbed out by the teacher", async () => {
    for (const left of [[{ ...BOX, x: 400 }], []]) {
      const { clock, api, engine } = setup({ role: "student" });
      engine.handleEvent({ type: "connected" });
      await clock.advance(0);
      api.imageFailures = [apiError("network", 0)];
      const id = engine.uploadImage(PHOTO, BOX, 0);
      await clock.advance(0);
      api.board = openView(left.map((data) => ({ ...strokeItem(id, "me"), kind: "IMAGE", data })));
      const handedIn = engine.saved(0);
      await clock.advance(0);
      assert.deepEqual([engine.items.get(id)?.data], [left[0]]);
      assert.equal(await handedIn, left.length > 0, "what he has framed is not there any more");
    }
  });

  it("… and when every attempt after that one is refused: what the server has is there", async () => {
    const { clock, api, engine } = setup();
    api.imageFailures = [apiError("network", 0), busy(), busy(), busy(), busy()];
    const id = engine.uploadImage(PHOTO, BOX, 0);
    api.board = openView([{ ...strokeItem(id, "me"), kind: "IMAGE", data: BOX }]);
    await clock.advance(60_000);
    assert.deepEqual(engine.items.get(id)?.data, BOX);
  });

  it("moved and then taken off while it was on its way: «Вернуть» brings it back to where he had moved it, for everybody", async () => {
    const { clock, api, engine } = setup();
    api.holdUploads = true;
    const id = engine.uploadImage(PHOTO, BOX, 0);
    const moved = { ...BOX, y: 400 };
    engine.applyChanges([{ id, before: BOX, after: moved }]);
    engine.remove([id]);
    await clock.advance(0);
    api.arrive();
    await clock.advance(0);
    assert.deepEqual(api.applied.at(-1), [
      { type: "update", id, data: moved },
      { type: "remove", ids: [id] },
    ]);
  });

  // The `remove` of «Отменить» is at the server before the picture is, and is skipped there: everybody but he had it on the sheet.
  it("taken off while it is on its way, it is taken off once more when it has arrived; «Вернуть» brings it back", async () => {
    const { clock, api, engine } = setup();
    api.holdUploads = true;
    const id = engine.uploadImage(PHOTO, BOX, 0);
    engine.pushUndo({ kind: "add", ids: [id] });
    await clock.advance(100);
    api.nextResult = { skipped: 1, taken: [] };
    engine.undo();
    await clock.advance(100);
    assert.deepEqual(api.applied.flat(), [{ type: "remove", ids: [id] }]);
    api.nextResult = { skipped: 0, taken: [] };
    api.board = openView([{ ...strokeItem(id), kind: "IMAGE", data: BOX }]);
    // A read that has the picture and not yet its removal.
    engine.requestSnapshot();
    api.arrive();
    await clock.advance(0);
    assert.deepEqual(api.applied.flat().slice(1), [{ type: "remove", ids: [id] }]);
    assert.equal(engine.items.has(id), false);
    engine.redo();
    await clock.advance(0);
    assert.deepEqual(api.applied.flat().at(-1), { type: "restore", ids: [id] });
    assert.ok(engine.items.has(id));
  });

  it("moved while it is on its way, it is moved once more when it has arrived: the others had it where it was put", async () => {
    const { clock, api, engine } = setup();
    api.holdUploads = true;
    const id = engine.uploadImage(PHOTO, BOX, 0);
    const moved = { ...BOX, y: 400 };
    api.nextResult = { skipped: 1, taken: [] };
    api.board = openView([]);
    engine.applyChanges([{ id, before: BOX, after: moved }]);
    await clock.advance(0);
    api.nextResult = { skipped: 0, taken: [] };
    api.arrive();
    await clock.advance(0);
    assert.deepEqual(api.applied.at(-1), [{ type: "update", id, data: moved }]);
    assert.deepEqual(engine.items.get(id)?.data, moved);
  });

  it("… and brought back before it has arrived, it is left alone", async () => {
    const { clock, api, engine } = setup();
    api.holdUploads = true;
    const id = engine.uploadImage(PHOTO, BOX, 0);
    engine.pushUndo({ kind: "add", ids: [id] });
    engine.undo();
    engine.redo();
    await clock.advance(0);
    const sent = api.applied.length;
    api.arrive();
    await clock.advance(0);
    assert.equal(api.applied.length, sent);
    assert.ok(engine.items.has(id));
  });
});

describe("board engine live strokes", () => {
  const chunk = (seq: number, points: number[], extra: { cancel?: boolean; authorId?: string; strokeId?: string } = {}) => ({
    type: "live" as const,
    clientId: "cT",
    authorId: extra.authorId ?? "teacher",
    strokeId: extra.strokeId ?? "L1",
    page: 0,
    seq,
    tool: "pen" as const,
    color: "#1f2328",
    width: 4,
    points,
    ...(extra.cancel ? { cancel: true } : {}),
  });

  it("puts chunks in order and reveals them over a few frames", async () => {
    const { clock, engine } = setup();
    engine.handleEvent(chunk(0, [0, 0, 1, 1]));
    engine.handleEvent(chunk(2, [4, 4, 5, 5]));
    engine.handleEvent(chunk(1, [2, 2, 3, 3]));
    await clock.advance(200);
    const live = engine.remoteLive.get("L1");
    assert.ok(live);
    assert.deepEqual(live.points, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    assert.equal(live.shown, live.points.length);
  });

  it("ignores chunks of the same stroke from another author", () => {
    const { engine } = setup();
    engine.handleEvent(chunk(0, [0, 0, 1, 1]));
    engine.handleEvent(chunk(1, [9, 9], { authorId: "intruder" }));
    assert.deepEqual(engine.remoteLive.get("L1")?.points, [0, 0, 1, 1]);
  });

  it("drops a cancelled stroke and remembers it", () => {
    const { engine } = setup();
    engine.handleEvent(chunk(0, [0, 0, 1, 1]));
    engine.handleEvent(chunk(1, [], { cancel: true }));
    assert.equal(engine.remoteLive.has("L1"), false);
    engine.handleEvent(chunk(2, [2, 2]));
    assert.equal(engine.remoteLive.has("L1"), false);
  });

  it("drops a draft whose writer went silent for 8 s", async () => {
    const { clock, engine } = setup();
    engine.handleEvent(chunk(0, [0, 0, 1, 1]));
    await clock.advance(LIVE_STALE_MS + 2000);
    assert.equal(engine.remoteLive.has("L1"), false);
  });

  it("keeps the draft until the render after its stored line arrived", () => {
    const { engine } = setup();
    engine.handleEvent(chunk(0, [0, 0, 1, 1]));
    engine.handleEvent({ type: "items", clientId: "cT", actorId: "teacher", items: [strokeItem("L1", "teacher")], removed: [] });
    assert.ok(engine.remoteLive.has("L1"), "no blink: the draft stays for this render");
    engine.dropArrivedLive();
    assert.equal(engine.remoteLive.has("L1"), false);
  });

  it("sends the own stroke in chunks while it is drawn and a cancel when it is dropped", async () => {
    const { clock, api, engine } = setup();
    const draft = engine.startDraft({ page: 0, tool: "pen", color: "#1f2328", width: 4, x: 1, y: 1 });
    await settle();
    draft.points.push(2, 2, 3, 3);
    engine.scheduleLive(draft);
    await clock.advance(40);
    assert.ok(api.live.length >= 2);
    assert.deepEqual(
      api.live.map((sent) => sent.seq),
      api.live.map((_, index) => index),
    );
    engine.cancelDraft(draft);
    await settle();
    assert.equal(api.live[api.live.length - 1].cancel, true);
  });
});

describe("board engine duplicate of a picture", () => {
  const PHOTO: PhotoUpload = { uri: "file:///picked.jpg", name: "photo.jpg", mimeType: "image/jpeg", size: 2048 };
  const BOX: ImageData = { x: 10, y: 10, w: 200, h: 100 };

  function withUploads() {
    const fake = new FakeBoardApi();
    const uploads: { id: string; file: PhotoUpload }[] = [];
    let reads = 0;
    let counter = 0;
    const api: BoardEngineApi = {
      getBoard: fake.getBoard,
      applyOps: fake.applyOps,
      sendLive: fake.sendLive,
      // The upload of the original never answers: it is still in flight while the copy is made.
      uploadImage: (input) => {
        uploads.push({ id: input.id, file: input.file });
        return new Promise<unknown>(() => undefined);
      },
      readImageFile: async () => {
        reads += 1;
        throw apiError("boardImageNotFound", 404);
      },
    };
    const engine = new BoardEngine({
      api,
      userId: "me",
      role: "leader",
      clientId: "cAAAA1",
      initial: { state: BOARD_STATE, items: [] },
      timers: new ManualClock(),
      newId: () => `id${++counter}`,
    });
    engine.start();
    const toasts: BoardToast[] = [];
    engine.onToast((toast) => toasts.push(toast));
    return { engine, toasts, uploads, reads: () => reads };
  }

  it("copies a picture put from this device from the device, without reading it from the server", async () => {
    const { engine, uploads, reads, toasts } = withUploads();
    const id = engine.uploadImage(PHOTO, BOX, 0);
    const original = engine.items.get(id);
    assert.ok(original);
    const copies = await engine.cloneItems([original], SHIFT, 0);
    await settle();
    assert.equal(copies.length, 1);
    assert.equal(reads(), 0);
    assert.deepEqual(toasts, []);
    assert.deepEqual(
      uploads.map((upload) => upload.file),
      [PHOTO, PHOTO],
    );
    assert.deepEqual(engine.items.get(copies[0])?.data, { x: 34, y: 34, w: 200, h: 100 });
  });

  it("reads someone else's picture from the server, and shows a toast when that fails", async () => {
    const { engine, uploads, reads, toasts } = withUploads();
    const foreign = { id: "img1", page: 0, kind: "IMAGE" as const, authorId: "teacher", data: BOX, createdAt: "2026-12-21T09:00:00.000Z" };
    const copies = await engine.cloneItems([foreign], SHIFT, 0);
    assert.equal(reads(), 1);
    assert.deepEqual(copies, []);
    assert.deepEqual(uploads, []);
    assert.deepEqual(toasts, [{ kind: "generic" }]);
  });
});

describe("a board left before its lines have arrived (round 5)", () => {
  /** A phone whose connection the test turns off and on; `leave` is «К занятию». */
  function phone() {
    const room = setup({ role: "student" });
    const listeners = new Set<(online: boolean) => void>();
    const parking = createBoardParking<BoardEngine>((listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    });
    const { api, clock, engine } = room;
    const era = parking.era();
    return {
      ...room,
      parking,
      listeners,
      online: () => listeners.forEach((listener) => listener(true)),
      leave: () => parking.leave("artem les_live", engine, era),
      drawOffline: async () => {
        api.failWith = apiError("network", 0);
        engine.create("STROKE", 0, PEN);
        await clock.advance(0);
      },
    };
  }

  it("the outbox goes on: 2, 4 s, and at once when the connection is back; then the engine is let go", async () => {
    const { api, clock, engine, parking, listeners, online, leave, drawOffline } = phone();
    await drawOffline();
    assert.equal(engine.getSnapshot().waiting, true);
    leave();
    assert.equal(parking.find("artem les_live"), engine);
    api.failWith = apiError("network", 0);
    await clock.advance(2000);
    assert.equal(api.applied.length, 2, "tried again without the page");
    online();
    await clock.advance(0);
    assert.equal(api.applied.length, 3, "not after the rest of the pause");
    assert.deepEqual(createdIds(api.applied[2]), ["id1"]);
    assert.equal(parking.find("artem les_live"), null);
    assert.equal(listeners.size, 0);
    assert.equal(clock.pending, 0, "no timer is left behind");
  });

  it("nothing but the outbox runs meanwhile: the board is not read for nobody", async () => {
    const { api, clock, engine, leave, drawOffline } = phone();
    await drawOffline();
    leave();
    const reads = api.boardReads;
    api.nextResult = { skipped: 1, taken: [] };
    await clock.advance(20_000);
    assert.equal(engine.queued.length, 0);
    assert.equal(api.boardReads, reads);
  });

  it("back before it is sent: the same engine with its line, and «Отменить» takes it off once", async () => {
    const { api, clock, engine, parking, leave, drawOffline } = phone();
    await drawOffline();
    const added = engine.additions;
    leave();
    const back = parking.find("artem les_live");
    assert.equal(back, engine);
    parking.take("artem les_live");
    engine.start();
    engine.restoreAdditions(added);
    api.board = openView([]);
    engine.handleEvent({ type: "connected", clientId: "cAAAA1" } as never);
    await clock.advance(0);
    assert.ok(engine.items.has("id1"));
    assert.equal(engine.getSnapshot().undo, 1);
    assert.equal(engine.getSnapshot().waiting, false);
    // Sent while he is on the board: it is not stopped under him.
    await clock.advance(5000);
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    assert.deepEqual(createdIds(api.applied.at(-1) ?? []), ["id2"]);
  });

  // The teacher's phone had no internet as he turned on it; a minute later it took the class away from the sheet his laptop had led it to.
  it("a turn and a lock are of their minute: they do not go out after he has left, the line beside them does", async () => {
    const { api, clock, engine, parking, leave, online, drawOffline } = phone();
    await drawOffline();
    engine.sendState({ teacherPage: 1, studentsLocked: true });
    // … and while the request with both of them is on its way.
    api.manual = true;
    online();
    await clock.advance(2000);
    leave();
    assert.equal(parking.find("artem les_live"), engine, "the line waits");
    api.manual = false;
    const sent = api.applied.length;
    await clock.advance(60_000);
    assert.ok(api.applied.length > sent);
    assert.deepEqual(api.applied.slice(sent).flat().map((op) => op.type), ["create"]);
    assert.equal(parking.find("artem les_live"), null);
  });

  it("… and alone they keep no board", async () => {
    const { api, clock, engine, parking, leave, online } = phone();
    api.failWith = apiError("network", 0);
    engine.sendState({ teacherPage: 1 });
    await clock.advance(0);
    leave();
    assert.equal(parking.find("artem les_live"), null);
    online();
    await clock.advance(60_000);
    assert.equal(api.applied.length, 1);
  });

  // On a slow line the teacher writes, presses the lock, and goes: the lock stood behind the line, and the class went on drawing.
  it("with a connection they go out: they only wait for the answer to the line before them", async () => {
    for (const isLost of [false, true]) {
      const { api, clock, engine, parking, leave } = phone();
      engine.handleEvent({ type: "connected" });
      api.manual = true;
      engine.create("STROKE", 0, PEN);
      await clock.advance(0);
      engine.sendState({ studentsLocked: true });
      leave();
      assert.equal(parking.find("artem les_live"), engine);
      if (isLost) api.refuse(apiError("network", 0));
      else api.answer();
      api.manual = false;
      await clock.advance(60_000);
      assert.deepEqual(api.applied.flat().map((op) => op.type), isLost ? ["create", "create"] : ["create", "state"], "no connection after all — not any more");
      assert.equal(parking.find("artem les_live"), null);
      assert.equal(clock.pending, 0);
    }
  });

  it("a lock alone: the board is let go once it is at the server", async () => {
    const { api, clock, engine, parking, leave } = phone();
    engine.handleEvent({ type: "connected" });
    engine.sendState({ studentsLocked: true });
    leave();
    await clock.advance(0);
    assert.deepEqual(api.applied, [[{ type: "state", studentsLocked: true }]]);
    assert.equal(parking.find("artem les_live"), null);
  });

  // Полина, a slow line: the shot stood on her sheet, she went to «Занятие», the connection went — and it was nowhere, without a word.
  it("a picture goes on by itself as a line does: 2, 4 s, and at once when the connection is back", async () => {
    const { api, clock, engine, parking, leave, online } = phone();
    api.imageFailures = [apiError("network", 0), apiError("serviceUnavailable", 503), apiError("network", 0)];
    const id = engine.uploadImage({ uri: "file:///p.jpg", name: "p.jpg", mimeType: "image/jpeg", size: 10 } as PhotoUpload, { x: 0, y: 0, w: 1, h: 1 } as ImageData, 0);
    leave();
    await clock.advance(1999);
    assert.equal(api.uploads.length, 1);
    await clock.advance(1);
    await clock.advance(3999);
    assert.equal(api.uploads.length, 2);
    await clock.advance(1);
    assert.equal(api.uploads.length, 3);
    online();
    await clock.advance(0);
    assert.deepEqual(api.uploads, [id, id, id, id]);
    assert.ok(engine.items.has(id));
    assert.equal(parking.find("artem les_live"), null);
    assert.equal(clock.pending, 0);
  });

  it("… after a sign-out it does not", async () => {
    const { api, clock, engine, parking, leave, online } = phone();
    api.imageFailures = [apiError("network", 0)];
    engine.uploadImage({ uri: "file:///p.jpg", name: "p.jpg", mimeType: "image/jpeg", size: 10 } as PhotoUpload, { x: 0, y: 0, w: 1, h: 1 } as ImageData, 0);
    await clock.advance(0);
    leave();
    parking.forgetAll();
    online();
    await clock.advance(60_000);
    assert.equal(api.uploads.length, 1);
    assert.equal(clock.pending, 0);
  });

  it("a board that has closed takes nothing more, and nothing is asked of it again", async () => {
    const { api, clock, parking, leave, drawOffline } = phone();
    await drawOffline();
    leave();
    api.failWith = apiError("boardClosed", 410);
    await clock.advance(2000);
    assert.equal(api.applied.length, 2);
    assert.equal(parking.find("artem les_live"), null);
    await clock.advance(60_000);
    assert.equal(api.applied.length, 2);
  });

  it("a picture on its way is waited for; a board with nothing to send is stopped at once", async () => {
    const { clock, engine, parking, leave } = phone();
    leave();
    assert.equal(parking.find("artem les_live"), null);
    engine.start();
    engine.uploadImage({ uri: "file:///p.jpg", name: "p.jpg", mimeType: "image/jpeg", size: 10 } as PhotoUpload, { x: 0, y: 0, w: 1, h: 1 } as ImageData, 0);
    leave();
    assert.equal(parking.find("artem les_live"), engine);
    await clock.advance(0);
    assert.equal(parking.find("artem les_live"), null);
  });

  it("the sign-out drops what waits, also of a page that is still leaving: the next account sends nothing of it", async () => {
    const { api, clock, parking, leave, drawOffline, online } = phone();
    await drawOffline();
    parking.forgetAll();
    leave();
    online();
    await clock.advance(60_000);
    assert.equal(api.applied.length, 1);
    assert.equal(parking.find("artem les_live"), null);
  });
});

// Мария, round 10: a line drawn without a connection, the app closed — and the pill had promised to send it.
describe("the outbox of an app that was closed", () => {
  const line = (id: string, page = 0) => ({ type: "create" as const, items: [{ id, page, kind: "STROKE" as const, data: PEN }] });

  it("is told at every change, the request on its way included, and once the board has closed it is empty", async () => {
    const { clock, api, engine } = setup();
    const told: number[] = [];
    engine.onQueue((left) => told.push(left.length));
    api.manual = true;
    engine.create("STROKE", 0, PEN);
    await clock.advance(0);
    engine.create("STROKE", 0, PEN);
    assert.deepEqual([told, engine.queued.length, engine.unconfirmed.length], [[1, 2], 1, 2]);
    api.answer();
    await clock.advance(0);
    assert.deepEqual(told, [1, 2, 1]);
    engine.setClosed("expired");
    assert.deepEqual([told.at(-1), engine.unconfirmed.length], [0, 0]);
  });

  it("goes onto the sheet and out before what is drawn now; «Отменить» takes its lines off one by one", async () => {
    const { clock, api, engine } = setup();
    const now = engine.create("STROKE", 0, PEN);
    engine.takeUp([line("a"), line("b"), { type: "remove", ids: ["old"] }]);
    assert.deepEqual([engine.items.has("a"), engine.items.has("b"), engine.items.has("old")], [true, true, false]);
    assert.equal(engine.items.get("a")?.authorId, "me");
    api.board = openView([strokeItem("a"), strokeItem("b"), strokeItem(now.id)]);
    await clock.advance(0);
    assert.deepEqual(createdIds(api.applied[0]), ["a", "b", now.id]);
    engine.undo();
    engine.undo();
    assert.deepEqual([engine.items.has(now.id), engine.items.has("b"), engine.items.has("a")], [false, false, true]);
  });

  // The page is drawn from a kept answer first, and that has the unsent line as well as the saved ones.
  it("a line that is on the sheet already is sent all the same: the same id is not written twice", async () => {
    const { clock, api, engine } = setup();
    engine.addLocal({ ...strokeItem("a"), data: PEN });
    engine.takeUp([line("a")]);
    await clock.advance(0);
    assert.deepEqual(createdIds(api.applied[0]), ["a"]);
    assert.equal(engine.getSnapshot().undo, 1);
  });

  it("waits with the pill while there is no connection, survives a read of the board, and then the board is read once more", async () => {
    const { clock, api, engine } = setup();
    engine.setConnection("offline");
    api.failWith = apiError("network", 0);
    engine.takeUp([line("a")]);
    assert.equal(engine.getSnapshot().waiting, true);
    await clock.advance(0);
    engine.requestSnapshot();
    await clock.advance(0);
    assert.equal(engine.items.has("a"), true);
    const read = api.boardReads;
    await clock.advance(2000);
    assert.deepEqual([engine.getSnapshot().waiting, engine.queued.length, api.boardReads], [false, 0, read + 1]);
  });

  it("does not take back what was moved while the disk was read, and does nothing to a board that has closed", async () => {
    const { clock, api, engine } = setup();
    const moved = { ...PEN, points: [50, 50, 60, 60] };
    engine.setItemData("old", moved);
    engine.enqueue({ type: "update", id: "old", data: moved });
    engine.takeUp([{ type: "update", id: "old", data: PEN }]);
    assert.deepEqual(engine.items.get("old")?.data, moved);
    await clock.advance(0);
    assert.deepEqual(api.applied[0].at(-1), { type: "update", id: "old", data: moved });
    engine.setClosed("expired");
    engine.takeUp([line("a")]);
    assert.equal(engine.items.has("a"), false);
  });
});

describe("the outbox on the disk", () => {
  const line = (id: string) => ({ type: "create" as const, items: [{ id, page: 0, kind: "STROKE" as const, data: PEN }] });
  function disk(left: ClientOp[] = []) {
    const kept: { ops: readonly ClientOp[]; reads: number } = { ops: left, reads: 0 };
    return {
      kept,
      read: async () => {
        kept.reads += 1;
        return [...kept.ops];
      },
      save: (_place: string, ops: readonly ClientOp[]) => {
        kept.ops = ops;
      },
      forget: () => {
        kept.ops = [];
      },
    };
  }

  it("a line that could not go lies there; the next start sends it, and then nothing is left", async () => {
    const first = setup();
    const paper = disk();
    keepOutbox(first.engine, "me les", { disk: paper, isHis: () => true });
    await settle();
    first.api.failWith = apiError("network", 0);
    first.engine.create("STROKE", 0, PEN);
    await first.clock.advance(0);
    assert.deepEqual(createdIds([...paper.kept.ops]), ["id1"]);
    // The app is closed here. Its next start:
    const second = setup();
    keepOutbox(second.engine, "me les", { disk: paper, isHis: () => true });
    await settle();
    assert.equal(second.engine.items.has("id1"), true);
    await second.clock.advance(0);
    assert.deepEqual([createdIds(second.api.applied[0]), paper.kept.ops], [["id1"], []]);
  });

  it("a line drawn before the disk was read does not take the place of what lies there", async () => {
    const { clock, api, engine } = setup();
    const paper = disk([line("left")]);
    keepOutbox(engine, "me les", { disk: paper, isHis: () => true });
    engine.create("STROKE", 0, PEN);
    assert.deepEqual(createdIds([...paper.kept.ops]), ["left"]);
    await settle();
    await clock.advance(0);
    assert.deepEqual(api.applied.flatMap(createdIds), ["left", "id1"]);
  });

  it("the disk is read once for an engine; after a sign-out nothing is written and nothing is taken", async () => {
    const { engine } = setup();
    const paper = disk([line("left")]);
    let isHis = true;
    keepOutbox(engine, "me les", { disk: paper, isHis: () => isHis });
    keepOutbox(engine, "me les", { disk: paper, isHis: () => isHis });
    await settle();
    assert.equal(paper.kept.reads, 1);
    isHis = false;
    engine.create("STROKE", 0, PEN);
    assert.deepEqual(createdIds([...paper.kept.ops]), ["left"]);
    const other = setup();
    keepOutbox(other.engine, "me les", { disk: paper, isHis: () => false });
    await settle();
    assert.equal(other.engine.items.has("left"), false);
  });

  it("the board has closed by then: nothing is drawn, and the disk is emptied; a page left before that leaves it alone", async () => {
    const { engine } = setup();
    const paper = disk([line("left")]);
    engine.setClosed("expired");
    keepOutbox(engine, "me les", { disk: paper, isHis: () => true });
    await settle();
    assert.deepEqual([engine.items.has("left"), paper.kept.ops.length], [false, 0]);
    const gone = setup();
    const left = disk([line("left")]);
    keepOutbox(gone.engine, "me les", { disk: left, isHis: () => true });
    gone.engine.dispose();
    await settle();
    assert.deepEqual(createdIds([...left.kept.ops]), ["left"]);
  });
});
