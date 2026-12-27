// The board mock: access, roles and phases (docs/spec/93-sync-whiteboard.md §3.6.1, §3.6.4, §3.7; 94 R6, R7).
// `getBoard` resolves in every phase; every write refuses a board that is not open with the phase codes.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { whiteboardWindow } from "../src/domain/whiteboard";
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

const JPEG = { uri: "file:///board.jpg", name: "board.jpg", mimeType: "image/jpeg" as const, size: 1000 };

describe("board access (getWhiteboardAccess)", () => {
  it("leaders, the developer and participants see the board with their role", async () => {
    const mock = boardMock();
    for (const [login, role] of [
      [LOGIN.anna, "leader"],
      [LOGIN.igor, "leader"],
      [LOGIN.dev, "leader"],
      [LOGIN.artem, "student"],
      [LOGIN.polina, "student"],
    ] as const) {
      await as(mock, login);
      const view = await mock.api.board.getBoard(LIVE);
      assert.equal(view.role, role, login);
      assert.equal(view.phase, "open");
    }
  });

  it("a foreign teacher, a non-participant, a pending join request and a homework draft are a 404", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.olga);
    await rejectsWith(mock.api.board.getBoard(LIVE), "lessonNotFound", 404);
    // Мария asked to join (PENDING): a request is not a participation.
    await as(mock, LOGIN.maria);
    await rejectsWith(mock.api.board.getBoard(LIVE), "lessonNotFound", 404);
    await as(mock, LOGIN.dasha);
    await rejectsWith(mock.api.board.getBoard(LIVE), "lessonNotFound");
    // A homework draft is not a lesson, not even for its author or the developer.
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.getBoard("hp_ready"), "lessonNotFound");
    await as(mock, LOGIN.dev);
    await rejectsWith(mock.api.board.getBoard("hp_ready"), "lessonNotFound");
    await rejectsWith(mock.api.board.getBoard("les_nope"), "lessonNotFound");
    await rejectsWith(mock.api.board.getBoard("x".repeat(65)), "lessonNotFound");
    await rejectsWith(mock.api.board.getBoard(""), "lessonNotFound");
  });

  it("the 404 covers every method, the stream included", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.olga);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_olga", ops: [strokeOp("wb_olga_line")] }), "lessonNotFound");
    await rejectsWith(mock.api.board.readImage(LIVE, "wb_live_photo"), "lessonNotFound");
    await rejectsWith(mock.api.board.uploadImage(LIVE, { clientId: "c_olga", id: "wb_olga_photo", page: 0, x: 0, y: 0, w: 100, h: 100, file: JPEG }), "lessonNotFound");
    assert.equal(mock.store.boardItems.has("wb_olga_line"), false);
  });

  it("no session is 401 sessionExpired", async () => {
    const mock = boardMock();
    await rejectsWith(mock.api.board.getBoard(LIVE), "sessionExpired", 401);
  });
});

describe("board phases (whiteboardPhase on the mock clock)", () => {
  it("getBoard resolves in every phase; the snapshot and the conditions come only when open", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);

    const live = await mock.api.board.getBoard(LIVE);
    assert.equal(live.phase, "open");
    assert.ok(live.snapshot);
    assert.deepEqual(live.snapshot.state, { pageCount: 2, studentsLocked: false, teacherPage: 0 });
    assert.ok(live.conditions && live.conditions.length > 0);
    const lesson = mock.store.lessons.get(LIVE);
    assert.ok(lesson);
    const window = whiteboardWindow(lesson);
    assert.equal(live.opensAt, window?.opensAt.toISOString());
    assert.equal(live.closesAt, window?.closesAt.toISOString());
    assert.equal(live.serverNow, mock.ctx.nowIso());
    assert.equal(live.lessonId, LIVE);

    const upcoming = await mock.api.board.getBoard("les_ilya_tomorrow");
    assert.equal(upcoming.phase, "upcoming");
    assert.equal(upcoming.snapshot, null);
    assert.equal(upcoming.conditions, null);
    assert.ok(upcoming.opensAt && Date.parse(upcoming.opensAt) > mock.ctx.now());

    const unscheduled = await mock.api.board.getBoard("les_unscheduled");
    assert.equal(unscheduled.phase, "unscheduled");
    assert.equal(unscheduled.opensAt, null);
    assert.equal(unscheduled.closesAt, null);
    assert.equal(unscheduled.snapshot, null);

    const closed = await mock.api.board.getBoard("les_g_unfinalized");
    assert.equal(closed.phase, "closed");
    assert.equal(closed.snapshot, null);
    assert.ok(closed.closesAt && Date.parse(closed.closesAt) <= mock.ctx.now());

    // Not open: no board row is created by the read.
    for (const id of ["les_ilya_tomorrow", "les_unscheduled", "les_g_unfinalized"]) assert.equal(mock.store.boards.has(id), false, id);
  });

  it("the first open read creates the board row (les_dasha_soon opens 30 min before its start)", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.dasha);
    assert.equal(mock.store.boards.has("les_dasha_soon"), false);
    const view = await mock.api.board.getBoard("les_dasha_soon");
    assert.equal(view.phase, "open");
    assert.equal(view.role, "student");
    assert.deepEqual(view.snapshot, { state: { pageCount: 1, studentsLocked: false, teacherPage: 0 }, items: [] });
    assert.equal(view.conditions, null);
    assert.deepEqual(mock.store.boards.get("les_dasha_soon"), { id: "les_dasha_soon", lessonId: "les_dasha_soon", pageCount: 1, studentsLocked: false, teacherPage: 0 });
  });

  it("a board opens 30 minutes before the start", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.ilya);
    const lesson = mock.store.lessons.get("les_ilya_tomorrow");
    assert.ok(lesson?.startsAt);
    mock.clock.set(Date.parse(lesson.startsAt) - 30 * MINUTE_MS - 1);
    assert.equal((await mock.api.board.getBoard(lesson.id)).phase, "upcoming");
    mock.clock.advance(1);
    assert.equal((await mock.api.board.getBoard(lesson.id)).phase, "open");
  });

  it("writes outside the open phase answer 409 boardNotOpenYet / 409 boardUnscheduled / 410 boardClosed", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const cases = [
      ["les_ilya_tomorrow", "boardNotOpenYet", 409],
      ["les_unscheduled", "boardUnscheduled", 409],
      ["les_g_unfinalized", "boardClosed", 410],
    ] as const;
    for (const [lessonId, code, status] of cases) {
      await rejectsWith(mock.api.board.applyOps(lessonId, { clientId: "c_anna", ops: [strokeOp("wb_phase_line")] }), code, status);
      await rejectsWith(mock.api.board.sendLive(lessonId, { clientId: "c_anna", strokeId: "wb_phase_live", page: 0, seq: 0, tool: "pen", color: "#1f2328", width: 4, points: [1, 1] }), code, status);
      await rejectsWith(mock.api.board.sendPresence(lessonId, { clientId: "c_anna", page: 0, x: 1, y: 1, laser: false, trail: [], view: null }), code, status);
      await rejectsWith(mock.api.board.uploadImage(lessonId, { clientId: "c_anna", id: "wb_phase_photo", page: 0, x: 0, y: 0, w: 100, h: 100, file: JPEG }), code, status);
      await rejectsWith(mock.api.board.readImage(lessonId, "wb_live_photo"), code, status);
    }
    assert.equal(mock.store.boardItems.has("wb_phase_line"), false);
    assert.equal(mock.store.boardItems.has("wb_phase_photo"), false);
  });

  it("a phase code wins over a bad request body (the route checks the window first)", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.applyOps("les_g_unfinalized", { clientId: "c_anna", ops: [] }), "boardClosed");
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [] }), "invalidData", 400);
  });
});

describe("the board page model", () => {
  it("the title is the display title of the session language (94 R1)", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const ru = await mock.api.board.getBoard("les_unscheduled");
    mock.setLocale("en");
    const en = await mock.api.board.getBoard("les_unscheduled");
    const lesson = mock.store.lessons.get("les_unscheduled");
    assert.ok(lesson);
    assert.equal(en.title, mock.ctx.titles.lesson(lesson));
    assert.notEqual(ru.title, en.title);
  });

  it("conditions: leaders only, groups by student name, main part first, a docx homework file is not offered", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const view = await mock.api.board.getBoard(LIVE);
    assert.ok(view.conditions);
    const names = view.conditions.map((group) => group.studentName);
    assert.deepEqual(names, [...names].sort((left, right) => left.localeCompare(right, "ru")));
    const artem = view.conditions.find((group) => group.studentName === "Артём Кузнецов");
    assert.ok(artem);
    const participant = mock.ctx.q.participantOf(LIVE, "usr_artem");
    assert.ok(participant);
    const expected = mock.store.lessonItems
      .by("participantId", participant.id)
      .sort((left, right) => Number(left.isExtra) - Number(right.isExtra) || left.order - right.order)
      .map((item) => item.id);
    assert.deepEqual(
      artem.items.map((item) => item.id),
      expected,
    );
    const first = artem.items[0];
    assert.ok(first);
    assert.equal(first.number, "010203");
    assert.equal(first.homeworkFile?.mimeType, "application/pdf");
    // Never an answer.
    assert.equal(JSON.stringify(view.conditions).includes("answer"), false);

    // A docx cannot go on the board.
    const topicId = mock.store.numbers.get("num_010203")?.topicId;
    assert.ok(topicId);
    mock.store.topics.update(topicId, { homeworkFileId: "file_quadratic_homework" });
    const again = await mock.api.board.getBoard(LIVE);
    assert.equal(again.conditions?.find((group) => group.studentName === "Артём Кузнецов")?.items[0]?.homeworkFile, null);

    // A student never gets the conditions.
    await as(mock, LOGIN.artem);
    assert.equal((await mock.api.board.getBoard(LIVE)).conditions, null);
  });

  it("an open lesson without numbers has no condition groups", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const participant = mock.ctx.q.participantOf("les_dasha_soon", "usr_dasha");
    assert.ok(participant);
    for (const item of mock.store.lessonItems.by("participantId", participant.id)) mock.ctx.cascade.deleteLessonItem(item.id);
    assert.deepEqual((await mock.api.board.getBoard("les_dasha_soon")).conditions, []);
  });

  it("the snapshot has the items without removed ones, createdAt asc then id, and a student sees the same", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: ["wb_live_underline"] }] });
    await as(mock, LOGIN.artem);
    const view = await mock.api.board.getBoard(LIVE);
    const items = view.snapshot?.items ?? [];
    assert.equal(items.some((item) => item.id === "wb_live_underline"), false);
    const keys = items.map((item) => `${item.createdAt}|${item.id}`);
    assert.deepEqual(keys, [...keys].sort());
    assert.equal(items.filter((item) => item.page === 1).length, 2);
    // A DTO never shares arrays with the store.
    const stroke = items.find((item) => item.id === "wb_live_derivation");
    assert.ok(stroke && "points" in stroke.data);
    stroke.data.points.push(1, 2);
    const stored = mock.store.boardItems.get("wb_live_derivation");
    assert.ok(stored && "points" in stored.data);
    assert.notEqual(stored.data.points.length, stroke.data.points.length);
  });

  it("reads are limited by api:whiteboard-read", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    mock.api.controls.exhaust("api:whiteboard-read", "usr_anna");
    await rejectsWith(mock.api.board.getBoard(LIVE), "rateLimited", 429);
  });
});

describe("the view: pages and «Сдать»", () => {
  it("pageLimit is the student seats + 1, by the capacity of an open lesson or the people of an individual one", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    assert.equal((await mock.api.board.getBoard(LIVE)).pageLimit, 9);
    assert.equal((await mock.api.board.getBoard("les_dasha_soon")).pageLimit, 2);
  });

  it("submitWindow: a student — 5 min before the start … 20 min after the end, with the AI or without it; nobody else", async () => {
    const mock = boardMock();
    const lesson = mock.store.lessons.get(LIVE);
    assert.ok(lesson?.startsAt);
    const start = Date.parse(lesson.startsAt);
    await as(mock, LOGIN.artem);
    const window = {
      opensAt: new Date(start - 5 * MINUTE_MS).toISOString(),
      closesAt: new Date(start + (lesson.durationMinutes + 20) * MINUTE_MS).toISOString(),
    };
    const seen = async () => {
      const { submitWindow, aiMode } = await mock.api.board.getBoard(LIVE);
      return [submitWindow, aiMode];
    };
    assert.deepEqual(await seen(), [window, "on"]);
    await as(mock, LOGIN.anna);
    assert.deepEqual(await seen(), [null, "off"]);
    // The AI is off: the solution is taken all the same, the teacher will look at it (100 §7.2).
    await as(mock, LOGIN.artem);
    mock.store.patchSettings({ lessonCheckEnabled: false });
    assert.deepEqual(await seen(), [window, "off"]);
    mock.store.patchSettings({ lessonCheckEnabled: true, aiEnabled: false });
    assert.deepEqual(await seen(), [window, "off"]);
  });
});

describe("being on the board is being at the lesson (96 R12)", () => {
  const absent = (mock: TestMock, studentId: string): string => {
    const participant = mock.ctx.q.participantOf(LIVE, studentId);
    assert.ok(participant);
    mock.store.participants.update(participant.id, { joinedAt: null, attendance: "UNKNOWN" });
    return participant.id;
  };

  it("any successful call of a student marks him present; a refused one and a leader's do not", async () => {
    const mock = boardMock();
    const artem = absent(mock, ID.artem);
    const polina = absent(mock, ID.polina);
    await as(mock, LOGIN.anna);
    await mock.api.board.getBoard(LIVE);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_anna_presence")] });
    assert.equal(mock.store.participants.get(artem)?.joinedAt, null);
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "state", pageCount: 3 }] }), "boardLeaderOnly");
    assert.equal(mock.store.participants.get(artem)?.joinedAt, null);
    await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [strokeOp("wb_artem_presence")] });
    assert.equal(mock.store.participants.get(artem)?.joinedAt, mock.ctx.nowIso());
    assert.equal(mock.store.participants.get(artem)?.attendance, "PRESENT");
    assert.equal(mock.store.participants.get(polina)?.joinedAt, null);
  });

  it("the teacher's mark stays", async () => {
    const mock = boardMock();
    const artem = absent(mock, ID.artem);
    mock.store.participants.update(artem, { attendance: "LATE" });
    await as(mock, LOGIN.artem);
    await mock.api.board.getBoard(LIVE);
    assert.equal(mock.store.participants.get(artem)?.attendance, "LATE");
    assert.notEqual(mock.store.participants.get(artem)?.joinedAt, null);
  });

  it("who opened the board early and only watches is marked by his stream once the lesson is open for work", async () => {
    const mock = boardMock();
    const lesson = mock.store.lessons.get("les_dasha_soon");
    assert.ok(lesson?.startsAt);
    // The board is open 30 minutes before the start, the lesson itself 5.
    mock.clock.set(Date.parse(lesson.startsAt) - 6 * MINUTE_MS);
    await as(mock, LOGIN.dasha);
    const dasha = record(mock, "les_dasha_soon", "c_dasha");
    await flush();
    const participant = mock.store.participants.by("lessonId", "les_dasha_soon")[0];
    assert.ok(participant);
    mock.clock.advance(40_000);
    await flush();
    assert.equal(mock.store.participants.get(participant.id)?.joinedAt, null);
    mock.clock.advance(40_000);
    await flush();
    assert.notEqual(mock.store.participants.get(participant.id)?.joinedAt, null);
    dasha.unsubscribe();
  });
});
