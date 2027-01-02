// The board mock: the PDF of a closed board (95-sync-whiteboard A2, §3.5.4, §3.5.5; 96 R27) — who gets it, when it is made,
// how long it is kept, and `boardPdfUntil` on both schedules and the lesson page.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { WHITEBOARD_PDF_KEEP_MS, whiteboardWindow } from "../src/domain/whiteboard";
import type { MockDocumentRequest } from "../src/mock/assets";
import type { TestMock } from "../src/mock/testing";
import { ID, LIVE, LOGIN, as, boardMock, flush, record } from "./mock-board-support";

async function rejectsWith(promise: Promise<unknown>, code: string, status?: number): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  });
}

const closesAtOf = (mock: TestMock, lessonId: string): number => whiteboardWindow(mock.store.lessons.get(lessonId)!)!.closesAt.getTime();
const notices = (mock: TestMock, lessonId: string) => mock.store.notifications.filter((row) => row.type === "whiteboard-pdf" && row.href === `/board/${lessonId}/pdf`);

describe("the PDF of a closed board", () => {
  it("closing saves the sheets with something on them for 7 days and tells every student", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    const closesAt = closesAtOf(mock, LIVE);
    mock.clock.set(closesAt);
    await flush();
    assert.equal(mock.ctx.board.prune(), 1);
    const until = new Date(closesAt + WHITEBOARD_PDF_KEEP_MS).toISOString();
    const pdf = mock.store.boardPdfs.get(LIVE);
    assert.deepEqual(pdf, { id: LIVE, lessonId: LIVE, pageCount: 5, createdAt: mock.ctx.nowIso(), expiresAt: until });
    assert.equal(mock.ctx.board.pdfUntil(LIVE), until);
    assert.equal(mock.store.boards.has(LIVE), false);
    const sent = notices(mock, LIVE);
    assert.deepEqual(sent.map((row) => row.userId).sort(), [ID.artem, ID.kirill, ID.polina].sort());
    assert.ok(sent.every((row) => row.params && "until" in row.params && row.params.until === until && row.readAt === null));
    assert.ok(sent.every((row) => row.body && row.title));
    // A second sweep has nothing to save.
    assert.equal(mock.ctx.board.prune(), 0);
    assert.equal(notices(mock, LIVE).length, 3);
    assert.deepEqual(artem.events.at(-1), { type: "closed", reason: "expired" });
    artem.unsubscribe();
  });

  it("an empty board, one with only erased items and a board moved ahead leave nothing", async () => {
    const empty = boardMock();
    await as(empty, LOGIN.dasha);
    empty.clock.set(Date.parse(empty.store.lessons.get("les_dasha_soon")!.startsAt!));
    await empty.api.board.getBoard("les_dasha_soon");
    assert.ok(empty.store.boards.has("les_dasha_soon"));
    empty.clock.set(closesAtOf(empty, "les_dasha_soon"));
    empty.ctx.board.prune();
    assert.equal(empty.store.boards.has("les_dasha_soon"), false);
    assert.equal(empty.store.boardPdfs.has("les_dasha_soon"), false);
    assert.equal(notices(empty, "les_dasha_soon").length, 0);

    const erased = boardMock();
    for (const row of erased.store.boardItems.by("lessonId", LIVE)) erased.store.boardItems.update(row.id, { deletedAt: erased.ctx.nowIso() });
    erased.clock.set(closesAtOf(erased, LIVE));
    erased.ctx.board.prune();
    assert.equal(erased.store.boardPdfs.has(LIVE), false);

    const moved = boardMock();
    moved.store.lessons.update(LIVE, { startsAt: new Date(moved.ctx.now() + 48 * 60 * MINUTE_MS).toISOString() });
    moved.ctx.board.prune();
    assert.equal(moved.store.boards.has(LIVE), false);
    assert.equal(moved.store.boardPdfs.has(LIVE), false);
    assert.equal(notices(moved, LIVE).length, 0);
  });

  it("leaders, the developer and the students of the lesson download it under the site's name; for the others there is no lesson", async () => {
    const requests: MockDocumentRequest[] = [];
    const mock = boardMock({
      materializeDocument: async (request) => {
        requests.push(request);
        return `file:///cache/${request.sample}.pdf`;
      },
    });
    const day = "2026-11-15";
    for (const login of [LOGIN.artem, LOGIN.anna, LOGIN.dev]) {
      await as(mock, login);
      const file = await mock.api.board.downloadPdf("les_g_unfinalized");
      assert.deepEqual(file, { uri: "file:///cache/pdfBoard.pdf", fileName: `Доска занятия ${day}.pdf` }, login);
    }
    assert.deepEqual(requests[0], { kind: "boardPdf", sample: "pdfBoard", mimeType: "application/pdf", fileName: `Доска занятия ${day}.pdf` });
    await as(mock, LOGIN.maria);
    await rejectsWith(mock.api.board.downloadPdf("les_g_unfinalized"), "lessonNotFound", 404);
    // No PDF yet (the board is open), no such lesson.
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.downloadPdf(LIVE), "lessonNotFound", 404);
    await rejectsWith(mock.api.board.downloadPdf("les_nope"), "lessonNotFound", 404);
    mock.api.controls.exhaust("whiteboard-pdf", ID.anna);
    await rejectsWith(mock.api.board.downloadPdf("les_g_unfinalized"), "rateLimited", 429);
  });

  it("seven days after the closing it is gone: 404, no date, and the row is swept", async () => {
    const mock = boardMock();
    const expiresAt = Date.parse(mock.store.boardPdfs.get("les_g_unfinalized")!.expiresAt);
    await as(mock, LOGIN.artem);
    mock.clock.set(expiresAt - 1000);
    await mock.api.board.downloadPdf("les_g_unfinalized");
    mock.clock.set(expiresAt);
    assert.equal(mock.ctx.board.pdfUntil("les_g_unfinalized"), null);
    await rejectsWith(mock.api.board.downloadPdf("les_g_unfinalized"), "lessonNotFound", 404);
    assert.equal(mock.store.boardPdfs.has("les_g_unfinalized"), false);
  });

  it("boardPdfUntil on the student's schedule, the teacher's schedule and the lesson page", async () => {
    const mock = boardMock();
    const until = mock.store.boardPdfs.get("les_g_unfinalized")!.expiresAt;
    await as(mock, LOGIN.artem);
    const student = await mock.api.studentStudy.getSchedule();
    const rows = student.lessons.filter((row) => row.boardPdfUntil !== null);
    assert.ok(rows.some((row) => row.id === "les_g_unfinalized" && row.boardPdfUntil === until));
    await as(mock, LOGIN.anna);
    const teacher = await mock.api.planner.getSchedule();
    assert.equal(teacher.lessons.find((row) => row.id === "les_g_unfinalized")?.boardPdfUntil, until);
    assert.equal(teacher.lessons.find((row) => row.id === LIVE)?.boardPdfUntil, null);
    assert.equal((await mock.api.planner.getLessonBoard("les_g_unfinalized")).boardPdfUntil, until);
  });

  it("deleting the lesson deletes its PDF", async () => {
    const mock = boardMock();
    mock.ctx.cascade.deleteLesson("les_g_unfinalized");
    assert.equal(mock.store.boardPdfs.has("les_g_unfinalized"), false);
    assert.equal(mock.ctx.board.pdfUntil("les_g_unfinalized"), null);
  });
});
