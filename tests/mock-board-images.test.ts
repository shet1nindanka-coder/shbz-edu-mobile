// The board mock: pictures (`uploadImage` / `readImage`, the site's `addWhiteboardImage` / `readWhiteboardImage`,
// 93-sync-whiteboard §3.6.2; 94 R7; 95-sync-whiteboard C5, C9): the form, the size and the header of the bytes, the lock,
// the page, the idempotent retry, taken ids, the room, and reading a picture back (a removed one — for those who can undo).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { BoardImageUpload } from "../src/api/types";
import { WHITEBOARD_MAX_IMAGE_BYTES, WHITEBOARD_MAX_IMAGES, WHITEBOARD_LEADER_IMAGE_RESERVE, WHITEBOARD_MAX_IMAGES_PER_STUDENT } from "../src/domain/whiteboard";
import type { MockDocumentRequest } from "../src/mock/assets";
import type { MockBoardItem } from "../src/mock/store/schema";
import type { TestMock } from "../src/mock/testing";
import { ID, LIVE, LOGIN, as, boardMock, flush, jpegHeader, pngHeader, record, strokeOp } from "./mock-board-support";

async function rejectsWith(promise: Promise<unknown>, code: string, status?: number): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  });
}

/** The bytes the "device" reads for each picked URI. */
const BYTES: Record<string, Uint8Array> = {
  "file:///photo.jpg": jpegHeader(1600, 1200),
  "file:///scan.png": pngHeader(900, 1200),
  // A bare signature: the frame size cannot be read.
  "file:///cut.jpg": new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]),
  "file:///limit.png": pngHeader(10_000, 6_000),
  "file:///huge.png": pngHeader(20_000, 20_000),
  "file:///fake.jpg": new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]),
};

function imagesMock(extra: { materializeDocument?: (request: MockDocumentRequest) => Promise<string> } = {}): TestMock {
  return boardMock({ readUploadBytes: async (uri) => BYTES[uri] ?? null, ...extra });
}

function upload(id: string, overrides: Partial<BoardImageUpload> = {}, uri = "file:///photo.jpg"): BoardImageUpload {
  return {
    clientId: "c_upload",
    id,
    page: 0,
    x: 40,
    y: 50,
    w: 300,
    h: 200,
    file: { uri, name: "photo.jpg", mimeType: "image/jpeg", size: 120_000 },
    ...overrides,
  };
}

function fillImages(mock: TestMock, authorId: string, count: number): void {
  const rows: MockBoardItem[] = [];
  for (let index = 0; index < count; index += 1) {
    rows.push({
      id: `wb_img_${authorId}_${index}`,
      lessonId: LIVE,
      page: 0,
      kind: "IMAGE",
      authorId,
      data: { x: 0, y: 0, w: 10, h: 10 },
      createdAt: mock.ctx.nowIso(),
      deletedAt: mock.ctx.nowIso(),
      sample: "photo3",
      localUri: null,
      imageMime: "image/jpeg",
      imageBytes: 1000,
    });
  }
  mock.store.boardItems.insertMany(rows);
}

describe("uploadImage: the request", () => {
  it("a JPEG and a PNG are stored with the sniffed type, published once, progress 0 … 100", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    artem.clear();
    await as(mock, LOGIN.anna);
    const progress: number[] = [];
    const { item } = await mock.api.board.uploadImage(LIVE, upload("wb_anna_photo1"), { onProgress: (percent) => progress.push(percent) });
    assert.deepEqual(item, { id: "wb_anna_photo1", page: 0, kind: "IMAGE", authorId: ID.anna, data: { x: 40, y: 50, w: 300, h: 200 }, createdAt: mock.ctx.nowIso() });
    assert.equal(progress[0], 0);
    assert.equal(progress.at(-1), 100);
    assert.deepEqual(progress, [...progress].sort((left, right) => left - right));
    // The declared type is ignored: the bytes say PNG.
    const png = await mock.api.board.uploadImage(LIVE, upload("wb_anna_scan01", { file: { uri: "file:///scan.png", name: "scan.jpg", mimeType: "image/jpeg", size: 9000 } }));
    assert.equal(mock.store.boardItems.get(png.item.id)?.imageMime, "image/png");
    await flush();
    const items = artem.of("items");
    assert.equal(items.length, 2);
    assert.equal(items[0]?.clientId, "c_upload");
    assert.equal(items[0]?.actorId, ID.anna);
    assert.deepEqual(items[0]?.items, [item]);
    artem.unsubscribe();
  });

  it("an id, a page or a file missing from the form is 400 invalidData", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("short")), "invalidData", 400);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_page_x", { page: 60 })), "invalidData");
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_page_x", { page: 0.5 })), "invalidData");
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_nofile", { file: { uri: "", name: "x.jpg", mimeType: "image/jpeg", size: 10 } })), "invalidData");
  });

  it("the size, the geometry and the bytes are 400 boardBadImage", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    const file = upload("wb_anna_bad001").file;
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", { file: { ...file, size: WHITEBOARD_MAX_IMAGE_BYTES + 1 } })), "boardBadImage", 400);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", { file: { ...file, size: 0 } })), "boardBadImage");
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", { w: 4 })), "boardBadImage");
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", { h: 20_001 })), "boardBadImage");
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", { x: Number.NaN })), "boardBadImage");
    // A PDF renamed to .jpg.
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", {}, "file:///fake.jpg")), "boardBadImage");
    // A frame size nobody can read is refused too: letting it through would go around the ceiling.
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_bad001", {}, "file:///cut.jpg")), "boardBadImage");
    assert.equal(mock.store.boardItems.has("wb_anna_bad001"), false);
    // The full size is accepted.
    await mock.api.board.uploadImage(LIVE, upload("wb_anna_big001", { file: { ...file, size: WHITEBOARD_MAX_IMAGE_BYTES } }));
    assert.ok(mock.store.boardItems.has("wb_anna_big001"));
  });

  it("a frame over 60 megapixels is 400 boardTooManyPixels, however light the file is", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_huge01", {}, "file:///huge.png")), "boardTooManyPixels", 400);
    assert.equal(mock.store.boardItems.has("wb_anna_huge01"), false);
    // Exactly the ceiling still goes.
    await mock.api.board.uploadImage(LIVE, upload("wb_anna_limit0", {}, "file:///limit.png"));
    assert.ok(mock.store.boardItems.has("wb_anna_limit0"));
  });

  it("unreadable bytes fall back to the declared PNG / JPEG type", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    const { item } = await mock.api.board.uploadImage(LIVE, upload("wb_anna_unread", { file: { uri: "file:///unknown.png", name: "a.png", mimeType: "image/png", size: 100 } }, "file:///unknown.png"));
    assert.equal(mock.store.boardItems.get(item.id)?.imageMime, "image/png");
  });

  it("an aborted upload writes nothing (an abort surfaces as the client's network error)", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    const controller = new AbortController();
    controller.abort();
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_abort1"), { signal: controller.signal }), "network");
    assert.equal(mock.store.boardItems.has("wb_anna_abort1"), false);
  });
});

describe("uploadImage: the write", () => {
  it("a locked student is 403 boardLocked; a page past pageCount is 400 boardBadPage", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_page9", { page: 9 })), "boardBadPage", 400);
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await as(mock, LOGIN.artem);
    // The lock is checked before the page, as on the site.
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_page9", { page: 9 })), "boardLocked", 403);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_lockd")), "boardLocked", 403);
    await as(mock, LOGIN.igor);
    await mock.api.board.uploadImage(LIVE, upload("wb_igor_locked", { page: 1 }));
    assert.equal(mock.store.boardItems.get("wb_igor_locked")?.page, 1);
  });

  it("a retry of the same upload resolves with the stored item and publishes nothing; a foreign id is 409 boardIdTaken", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    anna.clear();
    await as(mock, LOGIN.artem);
    const first = await mock.api.board.uploadImage(LIVE, upload("wb_artem_photo"));
    mock.clock.advance(1000);
    const second = await mock.api.board.uploadImage(LIVE, upload("wb_artem_photo", { x: 999 }));
    assert.deepEqual(second.item, first.item);
    await flush();
    assert.equal(anna.of("items").length, 1);
    // Someone else's id, a stroke's id: taken.
    await as(mock, LOGIN.polina);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_photo")), "boardIdTaken", 409);
    await as(mock, LOGIN.artem);
    await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_strk1")] });
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_strk1")), "boardIdTaken");
    anna.unsubscribe();
  });

  // 101-sync-contract §18.3, 3: refused by the lock, the picture that was there already was held by the app and put a second time.
  it("… also when the drawing has been switched off since, or the sheet is another pupil's by now: the picture is there", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.artem);
    const first = await mock.api.board.uploadImage(LIVE, upload("wb_artem_photo"));
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await as(mock, LOGIN.artem);
    assert.deepEqual((await mock.api.board.uploadImage(LIVE, upload("wb_artem_photo"))).item, first.item);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_other")), "boardLocked", 403);
    // Somebody else's id says nothing of itself to who may not draw.
    await as(mock, LOGIN.polina);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_photo")), "boardLocked", 403);
  });

  it("image caps count removed pictures: 15 per student, 45 for students, 60 for the board", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.artem);
    fillImages(mock, ID.artem, WHITEBOARD_MAX_IMAGES_PER_STUDENT - 1);
    await mock.api.board.uploadImage(LIVE, upload("wb_artem_img15"));
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_img16")), "boardTooMany", 413);

    // The fixture photo + 15 of Артём: students stop at 45 pictures in all.
    const present = mock.store.boardItems.by("lessonId", LIVE).filter((row) => row.kind === "IMAGE").length;
    fillImages(mock, ID.anna, WHITEBOARD_MAX_IMAGES - WHITEBOARD_LEADER_IMAGE_RESERVE - present - 1);
    await as(mock, LOGIN.polina);
    await mock.api.board.uploadImage(LIVE, upload("wb_polina_img1"));
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_polina_img2")), "boardTooMany");

    await as(mock, LOGIN.anna);
    fillImages(mock, ID.igor, WHITEBOARD_LEADER_IMAGE_RESERVE - 1);
    await mock.api.board.uploadImage(LIVE, upload("wb_anna_img060"));
    assert.equal(mock.store.boardItems.by("lessonId", LIVE).filter((row) => row.kind === "IMAGE").length, WHITEBOARD_MAX_IMAGES);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_img061")), "boardTooMany", 413);
    // The id is looked at before the room: a retry of an upload that went through resolves on a full board.
    const again = await mock.api.board.uploadImage(LIVE, upload("wb_anna_img060"));
    assert.equal(again.item.id, "wb_anna_img060");
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_img060")), "boardIdTaken", 409);
    // Two minutes later the erased pictures give up their place.
    mock.clock.advance(2 * 60_000 + 1);
    await as(mock, LOGIN.anna);
    await mock.api.board.uploadImage(LIVE, upload("wb_anna_img061"));
    assert.ok(mock.store.boardItems.has("wb_anna_img061"));
    assert.equal(mock.store.boardItems.has(`wb_img_${ID.artem}_0`), false);
  });

  it("the bytes of the pictures have a budget: 16 MiB of one student, 48 MiB of the board, a third of it the leader's", async () => {
    const mock = imagesMock();
    const four = { file: { uri: "file:///photo.jpg", name: "photo.jpg", mimeType: "image/jpeg" as const, size: WHITEBOARD_MAX_IMAGE_BYTES } };
    await as(mock, LOGIN.artem);
    for (let index = 0; index < 4; index += 1) await mock.api.board.uploadImage(LIVE, upload(`wb_artem_heavy${index}`, four));
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_artem_heavy4")), "boardTooMany", 413);
    // Полина has room of her own, until the students reach the leader's reserve (32 MiB with the fixture photo).
    await as(mock, LOGIN.polina);
    for (let index = 0; index < 3; index += 1) await mock.api.board.uploadImage(LIVE, upload(`wb_polina_heavy${index}`, four));
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_polina_heavy3", four)), "boardTooMany");
    await as(mock, LOGIN.anna);
    await mock.api.board.uploadImage(LIVE, upload("wb_anna_heavy00", four));
  });

  it("uploads are limited by api:whiteboard-image", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    mock.api.controls.exhaust("api:whiteboard-image", ID.anna);
    await rejectsWith(mock.api.board.uploadImage(LIVE, upload("wb_anna_limit1")), "rateLimited", 429);
  });
});

describe("readImage", () => {
  it("a fixture picture is materialised from its sample; an uploaded one is its own file", async () => {
    const requests: MockDocumentRequest[] = [];
    const mock = imagesMock({
      materializeDocument: async (request) => {
        requests.push(request);
        return `file:///cache/${request.fileName}`;
      },
    });
    await as(mock, LOGIN.artem);
    assert.deepEqual(await mock.api.board.readImage(LIVE, "wb_live_photo"), { uri: "file:///cache/wb_live_photo.jpg", mimeType: "image/jpeg" });
    assert.deepEqual(requests, [{ kind: "boardImage", sample: "photo3", mimeType: "image/jpeg", fileName: "wb_live_photo.jpg" }]);
    await mock.api.board.uploadImage(LIVE, upload("wb_artem_scan1", { file: { uri: "file:///scan.png", name: "scan.png", mimeType: "image/png", size: 10 } }, "file:///scan.png"));
    assert.deepEqual(await mock.api.board.readImage(LIVE, "wb_artem_scan1"), { uri: "file:///scan.png", mimeType: "image/png" });
  });

  it("a removed picture is served to a leader and its author only (undo); a stroke or an unknown id is 404 boardImageNotFound", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.polina);
    await mock.api.board.uploadImage(LIVE, upload("wb_polina_photo"));
    await mock.api.board.applyOps(LIVE, { clientId: "c_polina", ops: [{ type: "remove", ids: ["wb_polina_photo"] }] });
    assert.equal((await mock.api.board.readImage(LIVE, "wb_polina_photo")).uri, "file:///photo.jpg");
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.readImage(LIVE, "wb_polina_photo"), "boardImageNotFound", 404);
    await as(mock, LOGIN.anna);
    assert.equal((await mock.api.board.readImage(LIVE, "wb_polina_photo")).uri, "file:///photo.jpg");
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_live_photo"] }] });
    assert.equal((await mock.api.board.readImage(LIVE, "wb_live_photo")).mimeType, "image/jpeg");
    await rejectsWith(mock.api.board.readImage(LIVE, "wb_live_derivation"), "boardImageNotFound", 404);
    await rejectsWith(mock.api.board.readImage(LIVE, "wb_never_existed"), "boardImageNotFound", 404);
  });

  it("a picture of another lesson's board is not found through this lesson", async () => {
    const mock = imagesMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.getBoard("les_dasha_soon");
    await mock.api.board.uploadImage("les_dasha_soon", upload("wb_dasha_photo"));
    await rejectsWith(mock.api.board.readImage(LIVE, "wb_dasha_photo"), "boardImageNotFound");
    assert.equal((await mock.api.board.readImage("les_dasha_soon", "wb_dasha_photo")).uri, "file:///photo.jpg");
  });
});
