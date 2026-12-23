// The whiteboard's sync engine (docs/spec/93-sync-whiteboard.md §3.8.5, §6; 94 R6): the outbox (one request in
// flight, merged creates, retry after 2 s on network / 429, `taken` re-created, `skipped` → resync, 410 →
// closed), the own echo, the remote live strokes (order, cancel, stale, dropped when the stored line arrives),
// undo / redo and the stream's `connected` → resync with the buffered events.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload } from "../src/api/types";
import type { ImageData, StrokeData, WhiteboardState } from "../src/domain/whiteboard";
import { BoardEngine, type BoardEngineApi, type BoardToast } from "../src/screens/board/board-engine";
import { LIVE_STALE_MS, RETRY_MS, type ClientOp } from "../src/screens/board/board-logic";
import { BOARD_STATE, FakeBoardApi, ManualClock, apiError, openView, settle, strokeItem } from "./board-support";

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
    await clock.advance(RETRY_MS - 1);
    assert.equal(api.applied.length, 1);
    await clock.advance(1);
    assert.equal(api.applied.length, 2);
    assert.deepEqual(createdIds(api.applied[1]), ["id1"]);
  });

  it("retries a rate-limited batch too, and never shows a toast for it", async () => {
    const { clock, api, engine, toasts } = setup();
    api.failWith = apiError("rateLimited", 429);
    engine.create("STROKE", 0, PEN);
    await clock.advance(RETRY_MS);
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
    assert.equal(engine.canDraw(), false);
    engine.create("STROKE", 0, PEN);
    await clock.advance(RETRY_MS * 2);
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

  it("closes on a `closed` event", () => {
    const { engine } = setup();
    engine.handleEvent({ type: "closed", reason: "expired" });
    assert.equal(engine.getSnapshot().closed, true);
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
    const copies = await engine.cloneItems([original], 24, 0);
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
    const copies = await engine.cloneItems([foreign], 24, 0);
    assert.equal(reads(), 1);
    assert.deepEqual(copies, []);
    assert.deepEqual(uploads, []);
    assert.deepEqual(toasts, [{ kind: "generic" }]);
  });
});
