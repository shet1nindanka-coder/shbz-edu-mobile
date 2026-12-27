// The board mock: `applyOps` (the site's `applyWhiteboardOps`, 93-sync-whiteboard §3.6.2; 94 R6, R7;
// 95-sync-whiteboard C1, C2, C5): rights, the lock, condition cards, the volume budget over every row (removed ones
// included), the page limit, taken ids, skipped ops, all-or-nothing batches and the published `items` / `state` events.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import type { TextData } from "@/api/types";
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { WHITEBOARD_MAX_ITEMS, WHITEBOARD_MAX_ITEMS_PER_STUDENT, WHITEBOARD_LEADER_RESERVE } from "../src/domain/whiteboard";
import type { MockBoardItem } from "../src/mock/store/schema";
import type { TestMock } from "../src/mock/testing";
import { ID, LIVE, LOGIN, as, boardMock, flush, record, strokeOp } from "./mock-board-support";

async function rejectsWith(promise: Promise<unknown>, code: string, status?: number): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  });
}

const text = (id: string, page = 0) => ({ type: "create" as const, items: [{ id, page, kind: "TEXT" as const, data: { x: 10, y: 10, text: "x", color: "#1f2328", size: 22, card: true as const } }] });

/** Adds `count` rows of `authorId` straight to the store (removed ones when `deleted`). */
function fill(mock: TestMock, authorId: string, count: number, deleted = false): void {
  const rows: MockBoardItem[] = [];
  for (let index = 0; index < count; index += 1) {
    rows.push({
      id: `wb_fill_${authorId}_${deleted ? "d" : "a"}_${index}`,
      lessonId: LIVE,
      page: 0,
      kind: "STROKE",
      authorId,
      data: { tool: "pen", color: "#1f2328", width: 2, points: [0, 0, 1, 1] },
      createdAt: mock.ctx.nowIso(),
      deletedAt: deleted ? mock.ctx.nowIso() : null,
      sample: null,
      localUri: null,
      imageMime: null,
      imageBytes: 0,
    });
  }
  mock.store.boardItems.insertMany(rows);
}

describe("applyOps: creating", () => {
  it("a leader and a student create; the row carries the author and the mock time", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_new01"), text("wb_anna_text1", 1)] }), { skipped: 0, taken: [] });
    await as(mock, LOGIN.artem);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_new1")] }), { skipped: 0, taken: [] });
    const row = mock.store.boardItems.get("wb_artem_new1");
    assert.equal(row?.authorId, ID.artem);
    assert.equal(row?.createdAt, mock.ctx.nowIso());
    assert.equal(row?.deletedAt, null);
    assert.equal(mock.store.boardItems.get("wb_anna_text1")?.page, 1);
  });

  it("a repeated create of the own id is skipped (not an error, nothing taken); a foreign id is taken", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_dup01")] });
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_dup01")] }), { skipped: 1, taken: [] });
    // Полина picks Артём's id (it came to her in a `live` event): it is taken, the rest of her batch is written.
    await as(mock, LOGIN.polina);
    const result = await mock.api.board.applyOps(LIVE, { clientId: "c_polina", ops: [strokeOp("wb_artem_dup01"), strokeOp("wb_polina_own1")] });
    assert.deepEqual(result, { skipped: 1, taken: ["wb_artem_dup01"] });
    assert.equal(mock.store.boardItems.get("wb_artem_dup01")?.authorId, ID.artem);
    assert.equal(mock.store.boardItems.get("wb_polina_own1")?.authorId, ID.polina);
  });

  it("an id of another lesson's board is taken as well", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.getBoard("les_dasha_soon");
    await mock.api.board.applyOps("les_dasha_soon", { clientId: "c_anna", ops: [strokeOp("wb_other_lesson")] });
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_other_lesson")] }), { skipped: 1, taken: ["wb_other_lesson"] });
    assert.equal(mock.store.boardItems.get("wb_other_lesson")?.lessonId, "les_dasha_soon");
  });

  it("one id twice in a batch: the first is written; a page past pageCount is skipped", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const result = await mock.api.board.applyOps(LIVE, {
      clientId: "c_anna",
      ops: [{ type: "create", items: [...strokeOp("wb_twice_once", 0, [1, 1, 2, 2]).items, ...strokeOp("wb_twice_once", 1, [5, 5, 6, 6]).items] }, strokeOp("wb_page_five", 5)],
    });
    assert.deepEqual(result, { skipped: 2, taken: [] });
    const row = mock.store.boardItems.get("wb_twice_once");
    assert.equal(row?.page, 0);
    assert.equal(mock.store.boardItems.has("wb_page_five"), false);
  });

  it("a malformed batch is 400 invalidData as a whole", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const bad: unknown[] = [
      [],
      [{ type: "create", items: [{ id: "short", page: 0, kind: "STROKE", data: { tool: "pen", color: "#1f2328", width: 4, points: [1, 1, 2, 2] } }] }],
      [{ type: "create", items: [{ id: "wb_bad_image", page: 0, kind: "IMAGE", data: { x: 0, y: 0, w: 10, h: 10 } }] }],
      [{ type: "create", items: [{ id: "wb_bad_points", page: 0, kind: "STROKE", data: { tool: "pen", color: "#1f2328", width: 4, points: [1] } }] }],
      [{ type: "create", items: [{ id: "wb_bad_page30", page: 30, kind: "STROKE", data: { tool: "pen", color: "#1f2328", width: 4, points: [1, 1, 2, 2] } }] }],
      [{ type: "state", pageCount: 31 }],
      [{ type: "state", teacherPage: 1.5 }],
      [{ type: "paint" }],
      [strokeOp("wb_good_first"), { type: "remove", ids: [] }],
    ];
    for (const ops of bad) {
      // @ts-expect-error — the mock accepts unknown input, like the route.
      await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops }), "invalidData", 400);
    }
    assert.equal(mock.store.boardItems.has("wb_good_first"), false);
  });
});

describe("applyOps: rights", () => {
  it("a student edits only his own items; a leader edits everyone's", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const moved = { tool: "pen", color: "#7048e8", width: 2, points: [10, 10, 20, 20] };
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "update", id: "wb_live_artem_line", data: moved }] }), { skipped: 0, taken: [] });
    const own = mock.store.boardItems.get("wb_live_artem_line");
    assert.ok(own && "points" in own.data);
    assert.deepEqual(own.data.points, [10, 10, 20, 20]);
    // Someone else's: every op is skipped, nothing changes.
    const foreign = await mock.api.board.applyOps(LIVE, {
      clientId: "c_artem",
      ops: [
        { type: "update", id: "wb_live_derivation", data: moved },
        { type: "remove", ids: ["wb_live_underline", "wb_live_arrow"] },
      ],
    });
    assert.deepEqual(foreign, { skipped: 3, taken: [] });
    assert.equal(mock.store.boardItems.get("wb_live_underline")?.deletedAt, null);

    await as(mock, LOGIN.igor);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_igor", ops: [{ type: "remove", ids: ["wb_live_underline", "wb_live_artem_line"] }] }), { skipped: 0, taken: [] });
    assert.notEqual(mock.store.boardItems.get("wb_live_artem_line")?.deletedAt, null);
  });

  it("an update with data of another kind, a gone id or a removed item is skipped", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_live_arrow"] }] });
    const result = await mock.api.board.applyOps(LIVE, {
      clientId: "c_anna",
      ops: [
        { type: "update", id: "wb_live_card_010205", data: { tool: "pen", color: "#1f2328", width: 4, points: [1, 1, 2, 2] } },
        { type: "update", id: "wb_never_was1", data: { x: 1, y: 1 } },
        { type: "update", id: "wb_live_arrow", data: { tool: "pen", color: "#1f2328", width: 4, points: [1, 1, 2, 2] } },
        { type: "update", id: "wb_live_photo", data: { x: 10, y: 20, w: 100, h: 120 } },
      ],
    });
    assert.deepEqual(result, { skipped: 3, taken: [] });
    assert.deepEqual(mock.store.boardItems.get("wb_live_photo")?.data, { x: 10, y: 20, w: 100, h: 120 });
  });

  it("remove and restore: only rows in the other state count; restore brings the item back", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "restore", ids: ["wb_live_arrow"] }] }), { skipped: 1, taken: [] });
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_live_arrow"] }] });
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_live_arrow"] }] }), { skipped: 1, taken: [] });
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "restore", ids: ["wb_live_arrow"] }] }), { skipped: 0, taken: [] });
    assert.equal(mock.store.boardItems.get("wb_live_arrow")?.deletedAt, null);
    const view = await mock.api.board.getBoard(LIVE);
    assert.ok(view.snapshot?.items.some((item) => item.id === "wb_live_arrow"));
  });

  it("locked: a student's create is 403 boardLocked, his edits are skipped; a leader still draws", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_locked")] }), "boardLocked", 403);
    // All or nothing: the update in the same batch is not applied either.
    await rejectsWith(
      mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "remove", ids: ["wb_live_artem_line"] }, strokeOp("wb_artem_locked")] }),
      "boardLocked",
    );
    assert.equal(mock.store.boardItems.get("wb_live_artem_line")?.deletedAt, null);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "remove", ids: ["wb_live_artem_line"] }] }), { skipped: 1, taken: [] });
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_locked")] }), { skipped: 0, taken: [] });
  });

  it("a student's state op is 403 boardLeaderOnly and nothing of the batch is applied", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    await rejectsWith(
      mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_state"), { type: "state", teacherPage: 1 }] }),
      "boardLeaderOnly",
      403,
    );
    assert.equal(mock.store.boardItems.has("wb_artem_state"), false);
    assert.deepEqual(mock.store.boards.get(LIVE)?.teacherPage, 0);
  });

  it("a condition card is the leader's: a student's batch that puts or edits one is 403 boardLeaderOnly as a whole", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_beside"), text("wb_artem_card1")] }), "boardLeaderOnly", 403);
    assert.equal(mock.store.boardItems.has("wb_artem_beside"), false);
    const card = { x: 1, y: 2, text: "№ 1", color: "#1f2328", size: 16, card: true };
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "update", id: "wb_live_card_010203", data: card }] }), "boardLeaderOnly");
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [text("wb_anna_card01")] }), { skipped: 0, taken: [] });
  });

  it("a free text is 400 invalidData; one left from an old board can be deleted, not moved", async () => {
    const mock = boardMock();
    // The type has cards alone; the database may still hold a free text of an old board.
    const free = { x: 10, y: 10, text: "x² = 4", color: "#1f2328", size: 22 } as unknown as TextData;
    const old = mock.store.boardItems.get("wb_live_card_010203");
    assert.ok(old);
    mock.store.boardItems.insert({ ...old, id: "wb_old_free_text", data: free });
    await as(mock, LOGIN.anna);
    await rejectsWith(
      mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_beside"), { type: "create", items: [{ id: "wb_anna_free01", page: 0, kind: "TEXT", data: free }] }] }),
      "invalidData",
      400,
    );
    assert.equal(mock.store.boardItems.has("wb_anna_beside"), false);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "update", id: "wb_old_free_text", data: { ...free, x: 300 } }] }), { skipped: 1, taken: [] });
    assert.deepEqual(mock.store.boardItems.get("wb_old_free_text")?.data, free);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_old_free_text"] }] }), { skipped: 0, taken: [] });
    assert.notEqual(mock.store.boardItems.get("wb_old_free_text")?.deletedAt, null);
  });
});

describe("applyOps: the board state", () => {
  it("pages are only added and never past the student seats + 1; teacherPage stays inside the pages", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", pageCount: 1 }] });
    assert.equal(mock.store.boards.get(LIVE)?.pageCount, 2);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", pageCount: 4, teacherPage: 3 }] });
    assert.deepEqual((await mock.api.board.getBoard(LIVE)).snapshot?.state, { pageCount: 4, studentsLocked: false, teacherPage: 3 });
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", teacherPage: 29 }] });
    assert.equal(mock.store.boards.get(LIVE)?.teacherPage, 3);
    // An open lesson of eight seats: nine pages.
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", pageCount: 30, teacherPage: 29 }] });
    const view = await mock.api.board.getBoard(LIVE);
    assert.deepEqual(view.snapshot?.state, { pageCount: 9, studentsLocked: false, teacherPage: 8 });
    assert.equal(view.pageLimit, 9);
  });

  it("pages above the limit stay: the board had them before the limit", async () => {
    const mock = boardMock();
    mock.store.boards.update(LIVE, { pageCount: 12 });
    await as(mock, LOGIN.anna);
    assert.equal((await mock.api.board.getBoard(LIVE)).pageLimit, 12);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", pageCount: 13, teacherPage: 11 }] });
    assert.deepEqual((await mock.api.board.getBoard(LIVE)).snapshot?.state, { pageCount: 12, studentsLocked: false, teacherPage: 11 });
  });

  it("a page added in a batch can be drawn on later in the same batch", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const result = await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", pageCount: 3 }, strokeOp("wb_new_page_line", 2)] });
    assert.deepEqual(result, { skipped: 0, taken: [] });
    assert.equal(mock.store.boardItems.get("wb_new_page_line")?.page, 2);
  });
});

describe("applyOps: caps over every row", () => {
  it("a student has 3000 own items, just removed ones included", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    // The fixture has one own line of Артём.
    fill(mock, ID.artem, WHITEBOARD_MAX_ITEMS_PER_STUDENT - 2, true);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_last1")] }), { skipped: 0, taken: [] });
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_over1")] }), "boardTooMany", 413);
    // Another student is not counted against him.
    await as(mock, LOGIN.polina);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_polina", ops: [strokeOp("wb_polina_fine")] }), { skipped: 0, taken: [] });
  });

  it("students stop 1000 items before the board's 8000; the leader writes up to the cap", async () => {
    const mock = boardMock();
    const present = mock.store.boardItems.by("lessonId", LIVE).length;
    const studentCeiling = WHITEBOARD_MAX_ITEMS - WHITEBOARD_LEADER_RESERVE;
    // Spread over leaders so the per-student cap is not what stops Полина.
    fill(mock, ID.anna, studentCeiling - present - 1, true);
    await as(mock, LOGIN.polina);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_polina", ops: [strokeOp("wb_polina_7000")] }), { skipped: 0, taken: [] });
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_polina", ops: [strokeOp("wb_polina_7001")] }), "boardTooMany");
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_7001")] }), { skipped: 0, taken: [] });
    fill(mock, ID.igor, WHITEBOARD_MAX_ITEMS - studentCeiling - 2);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_8000")] }), { skipped: 0, taken: [] });
    assert.equal(mock.store.boardItems.by("lessonId", LIVE).length, WHITEBOARD_MAX_ITEMS);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_8001")] }), "boardTooMany", 413);
    // Removing frees nothing at once (undo can bring rows back); an edit is not a create.
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_anna_8000"] }] });
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_8001")] }), "boardTooMany");
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "restore", ids: ["wb_anna_8000"] }] }), { skipped: 0, taken: [] });
  });

  it("on a full board moving, erasing and a repeated create still pass: they add nothing", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_stored")] });
    fill(mock, ID.igor, WHITEBOARD_MAX_ITEMS - mock.store.boardItems.by("lessonId", LIVE).length);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_no_room")] }), "boardTooMany", 413);
    const moved = { tool: "pen", color: "#1f2328", width: 4, points: [110, 110, 140, 140] };
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "update", id: "wb_anna_stored", data: moved }] }), { skipped: 0, taken: [] });
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_stored")] }), { skipped: 1, taken: [] });
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_anna_stored"] }] }), { skipped: 0, taken: [] });
  });

  it("no room: what was erased more than two minutes ago goes for good — all of it for a leader, only his own for a student", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    fill(mock, ID.artem, WHITEBOARD_MAX_ITEMS_PER_STUDENT - 1, true);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_wait01")] }), "boardTooMany");
    mock.clock.advance(2 * 60_000 + 1);
    // An id the batch itself names is kept: «Отменить» of the same request still finds it.
    const kept = `wb_fill_${ID.artem}_d_0`;
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_wait01"), { type: "restore", ids: [kept] }] }), { skipped: 0, taken: [] });
    assert.equal(mock.store.boardItems.get(kept)?.deletedAt, null);
    assert.equal(mock.store.boardItems.has(`wb_fill_${ID.artem}_d_1`), false);

    // The board is full of what Анна erased: Полина cannot throw it away, a leader can.
    fill(mock, ID.anna, WHITEBOARD_MAX_ITEMS - WHITEBOARD_LEADER_RESERVE - mock.store.boardItems.by("lessonId", LIVE).length, true);
    mock.clock.advance(2 * 60_000 + 1);
    await as(mock, LOGIN.polina);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_polina", ops: [strokeOp("wb_polina_full1")] }), "boardTooMany", 413);
    fill(mock, ID.igor, WHITEBOARD_LEADER_RESERVE);
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_freed1")] }), { skipped: 0, taken: [] });
    assert.equal(mock.store.boardItems.has(`wb_fill_${ID.anna}_d_0`), false);
  });

  it("the weight counts too: 600 000 points of one student", async () => {
    const mock = boardMock();
    const heavy = { tool: "pen" as const, color: "#1f2328", width: 2, points: new Array<number>(6000).fill(1) };
    const template = mock.store.boardItems.get("wb_live_artem_line");
    assert.ok(template);
    mock.store.boardItems.insertMany(Array.from({ length: 199 }, (_, index) => ({ ...template, id: `wb_heavy_${index}_line`, data: heavy })));
    await as(mock, LOGIN.artem);
    const line = (id: string, pairs: number) => strokeOp(id, 0, new Array<number>(pairs * 2).fill(2));
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [line("wb_artem_heavy", 3000)] }), "boardTooMany", 413);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [line("wb_artem_light", 2900)] }), { skipped: 0, taken: [] });
  });
});

describe("applyOps: events", () => {
  it("one items event per batch with the client id and the actor; one state event for a state op", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    artem.clear();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, {
      clientId: "c_anna",
      ops: [strokeOp("wb_event_line"), { type: "remove", ids: ["wb_live_underline"] }, { type: "update", id: "wb_live_card_010203", data: { x: 1, y: 2, text: "y", color: "#1e66f5", size: 22, card: true } }],
    });
    await flush();
    const items = artem.of("items");
    assert.equal(items.length, 1);
    const event = items[0];
    assert.ok(event);
    assert.equal(event.clientId, "c_anna");
    assert.equal(event.actorId, ID.anna);
    assert.deepEqual(event.items.map((item) => item.id).sort(), ["wb_event_line", "wb_live_card_010203"]);
    assert.deepEqual(event.removed, ["wb_live_underline"]);
    assert.equal(artem.of("state").length, 0);

    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await flush();
    assert.deepEqual(artem.of("state"), [{ type: "state", clientId: "c_anna", actorId: ID.anna, state: { pageCount: 2, studentsLocked: true, teacherPage: 0 } }]);
    assert.equal(artem.of("items").length, 1);
    artem.unsubscribe();
  });

  it("nothing is published when every op was skipped; a malformed client id travels as an empty string", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna_view");
    await flush();
    anna.clear();
    await as(mock, LOGIN.artem);
    await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "remove", ids: ["wb_live_underline"] }] });
    await flush();
    assert.equal(anna.events.length, 0);
    await mock.api.board.applyOps(LIVE, { clientId: "bad id!", ops: [strokeOp("wb_artem_badclient")] });
    await flush();
    assert.equal(anna.of("items")[0]?.clientId, "");
    anna.unsubscribe();
  });

  it("writes are limited by api:whiteboard-ops", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    mock.api.controls.exhaust("api:whiteboard-ops", ID.anna);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_limited")] }), "rateLimited", 429);
    assert.equal(mock.store.boardItems.has("wb_anna_limited"), false);
  });
});
