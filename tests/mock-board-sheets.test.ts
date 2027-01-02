// The board mock: A4 sheets with names (docs/spec/101-sync-contract.md §4, §8) — the site's `tests/whiteboard.integration.ts` «новый лист», «именные листы»,
// «один на один» on the mock store, and on top of it the calls of a leader, the presence with a sheet and that no full name leaves the server.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { WHITEBOARD_MAX_PAGES_PER_STUDENT, whiteboardPagesFor, type WhiteboardState } from "../src/domain/whiteboard";
import { MINUTE_MS } from "../src/domain/moscow-time";
import type { TestMock } from "../src/mock/testing";
import { ID, LIVE, LOGIN, as, boardMock, flush, lastPresence, record, strokeOp } from "./mock-board-support";

async function rejectsWith(promise: Promise<unknown>, code: string, status?: number): Promise<ApiError> {
  let caught: unknown;
  await assert.rejects(promise, (error: unknown) => {
    caught = error;
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  });
  return caught as ApiError;
}

/** Sheets of `les_live` by page: shared, Артём, Кирилл, Полина, Полина · 2, shared · 2. */
const SHARED = 0;
const ARTEM = 1;
const KIRILL = 2;
const POLINA = 3;

const ownerIds = (state: Pick<WhiteboardState, "owners"> | undefined) => state?.owners.map((owner) => owner?.id ?? null) ?? [];
const stateOf = async (mock: TestMock, lessonId = LIVE): Promise<WhiteboardState> => {
  const { snapshot } = await mock.api.board.getBoard(lessonId);
  assert.ok(snapshot);
  return snapshot.state;
};
const photo = (id: string, page: number) => ({
  clientId: "c_any", id, page, x: 0, y: 0, w: 50, h: 50, file: { uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg" as const, size: 1000 },
});
/** One group lesson of Артём and Полина, and one of Полина alone, both running now. */
const running = (mock: TestMock, patch: { isOpen: boolean }, students: readonly string[], id = "les_sheets") => {
  const row = mock.store.lessons.get(LIVE)!;
  mock.store.lessons.insert({ ...row, id, isOpen: patch.isOpen });
  const participant = mock.ctx.q.participantOf(LIVE, ID.artem)!;
  students.forEach((studentId, index) => mock.store.participants.insert({ ...participant, id: `${id}_${index}`, lessonId: id, studentId }));
  return id;
};

describe("sheets of a new board", () => {
  it("a group: one shared, then one for each pupil by the alphabet; one to one: one shared and no names", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const group = running(mock, { isOpen: false }, [ID.polina, ID.artem]);
    assert.deepEqual(await stateOf(mock, group), {
      pageCount: 3, studentsLocked: false, teacherPage: 0, owners: [null, { id: ID.artem, name: "Артём К." }, { id: ID.polina, name: "Полина М." }],
    });
    const alone = running(mock, { isOpen: false }, [ID.polina], "les_alone");
    assert.deepEqual(await stateOf(mock, alone), { pageCount: 1, studentsLocked: false, teacherPage: 0, owners: [] });
    // An open lesson is a group with one pupil too: others may come.
    const open = running(mock, { isOpen: true }, [ID.polina], "les_open_one");
    assert.deepEqual(ownerIds(await stateOf(mock, open)), [null, ID.polina]);
  });

  it("a board from before the named sheets keeps its sheets shared, and everybody gets one at the end", async () => {
    const mock = boardMock();
    mock.store.boards.update(LIVE, { pageCount: 3, sheetOwners: [] });
    await as(mock, LOGIN.artem);
    assert.deepEqual(ownerIds(await stateOf(mock)), [null, null, null, ID.artem, ID.kirill, ID.polina]);
  });
});

describe("a latecomer", () => {
  it("who was let in has his sheet at once, everybody on the board sees it, and it is given once", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    artem.clear();
    await as(mock, LOGIN.anna);
    const request = mock.store.joinRequests.find((row) => row.lessonId === LIVE && row.studentId === "usr_maria" && row.status === "PENDING");
    assert.ok(request);
    await mock.api.planner.decideJoinRequest(LIVE, request.id, "approve");
    await flush();
    const events = artem.of("state");
    assert.equal(events.length, 1);
    assert.deepEqual([events[0]?.clientId, events[0]?.actorId, events[0]?.state.pageCount, events[0]?.state.teacherPage], ["", "", 7, 0]);
    assert.deepEqual(events[0]?.state.owners[6], { id: "usr_maria", name: "Мария В." });
    // Opening the board and a check of the people give nothing more.
    await as(mock, LOGIN.maria);
    assert.equal((await stateOf(mock)).pageCount, 7);
    mock.ctx.board.recheck(LIVE);
    await flush();
    assert.equal(artem.of("state").length, 1);
    artem.unsubscribe();
  });

  it("who signs up while the board is open has it at once; a cancelled sign-up takes nothing away", async () => {
    const mock = boardMock();
    const lesson = mock.store.lessons.get("les_open_empty")!;
    mock.store.lessons.update(lesson.id, { startsAt: new Date(mock.ctx.now() + 20 * MINUTE_MS).toISOString() });
    await as(mock, LOGIN.dev);
    assert.deepEqual(ownerIds(await stateOf(mock, lesson.id)), []);
    await as(mock, LOGIN.ilya);
    await mock.api.studentStudy.signUpForLesson(lesson.id);
    await as(mock, LOGIN.dev);
    assert.deepEqual(ownerIds(await stateOf(mock, lesson.id)), [null, "usr_ilya"]);
    await as(mock, LOGIN.ilya);
    await mock.api.studentStudy.cancelLessonSignup(lesson.id);
    await mock.api.studentStudy.signUpForLesson(lesson.id);
    await as(mock, LOGIN.dev);
    assert.deepEqual(ownerIds(await stateOf(mock, lesson.id)), [null, "usr_ilya"]);
  });
});

describe("addPage", () => {
  it("pressed at once: each has his own number; a pupil's is his and leads nobody, a leader's is shared and leads", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    anna.clear();
    await as(mock, LOGIN.artem);
    const first = mock.api.board.addPage(LIVE, { clientId: "c_artem" });
    await as(mock, LOGIN.polina);
    const second = mock.api.board.addPage(LIVE, { clientId: "c_polina" });
    const [artem, polina] = [await first, await second];
    assert.deepEqual([artem.page, polina.page], [6, 7]);
    assert.deepEqual(artem.owners[6], { id: ID.artem, name: "Артём К." });
    assert.deepEqual(polina.owners[7], { id: ID.polina, name: "Полина М." });
    await flush();
    assert.deepEqual(anna.of("state").map((event) => [event.clientId, event.actorId, event.state.pageCount, event.state.teacherPage]), [
      ["c_artem", ID.artem, 7, 0],
      ["c_polina", ID.polina, 8, 0],
    ]);

    await as(mock, LOGIN.igor);
    const shared = await mock.api.board.addPage(LIVE, { clientId: "c_igor" });
    assert.deepEqual([shared.page, shared.owners[8], shared.owners.length], [8, null, 9]);
    assert.equal((await stateOf(mock)).teacherPage, 8);
    anna.unsubscribe();
  });

  it("one to one a new sheet of either has no owner", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.dasha);
    assert.deepEqual(await mock.api.board.addPage("les_dasha_soon", { clientId: "c_dasha" }), { page: 1, owners: [] });
    assert.deepEqual(mock.store.boards.get("les_dasha_soon")?.sheetOwners, []);
  });

  it("ten of one pupil, the last five are the leader's, thirty in all — each refusal in its own words", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    for (let index = 0; index < WHITEBOARD_MAX_PAGES_PER_STUDENT; index += 1) await mock.api.board.addPage(LIVE, { clientId: "c_artem" });
    const ten = await rejectsWith(mock.api.board.addPage(LIVE, { clientId: "c_artem" }), "boardStudentPagesLimit", 403);
    assert.equal(ten.message, mock.ctx.dict().apiCommon.whiteboard.studentPagesLimit);
    assert.equal(mock.store.boards.get(LIVE)?.pageCount, 16);
    // A neighbour still adds his.
    await as(mock, LOGIN.polina);
    await mock.api.board.addPage(LIVE, { clientId: "c_polina" });

    await as(mock, LOGIN.anna);
    while (mock.store.boards.get(LIVE)!.pageCount < 25) await mock.api.board.addPage(LIVE, { clientId: "c_anna" });
    await as(mock, LOGIN.polina);
    assert.equal(whiteboardPagesFor("student", await stateOf(mock).then(({ owners }) => owners)), 25);
    await rejectsWith(mock.api.board.addPage(LIVE, { clientId: "c_polina" }), "boardStudentPagesLimit", 403);
    await as(mock, LOGIN.anna);
    while (mock.store.boards.get(LIVE)!.pageCount < 30) await mock.api.board.addPage(LIVE, { clientId: "c_anna" });
    const all = await rejectsWith(mock.api.board.addPage(LIVE, { clientId: "c_anna" }), "boardPagesLimit", 403);
    assert.equal(all.message, mock.ctx.dict().apiCommon.whiteboard.pagesLimit);
  });

  it("locked students add nothing; the phase and the access are asked as for every write", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.addPage(LIVE, { clientId: "c_artem" }), "boardLocked", 403);
    await as(mock, LOGIN.ilya);
    await rejectsWith(mock.api.board.addPage(LIVE, { clientId: "c_ilya" }), "lessonNotFound", 404);
    await rejectsWith(mock.api.board.addPage("les_ilya_tomorrow", { clientId: "c_ilya" }), "boardNotOpenYet", 409);
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.addPage("les_g_unfinalized", { clientId: "c_anna" }), "boardClosed", 410);
    mock.api.controls.exhaust("api:whiteboard-page", ID.anna);
    await rejectsWith(mock.api.board.addPage(LIVE, { clientId: "c_anna" }), "rateLimited", 429);
  });
});

describe("another pupil's sheet", () => {
  it("lines: skipped and not «taken» — the board does not make them again; his own and the shared ones are written; a leader writes everywhere", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const ops = [strokeOp("wb_on_shared", SHARED), strokeOp("wb_on_own_one", ARTEM), strokeOp("wb_on_polina", POLINA)];
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops }), { skipped: 1, taken: [] });
    assert.deepEqual(["wb_on_shared", "wb_on_own_one", "wb_on_polina"].map((id) => mock.store.boardItems.has(id)), [true, true, false]);
    await as(mock, LOGIN.anna);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_by_teacher", POLINA)] }), { skipped: 0, taken: [] });
  });

  it("live pieces, pictures and hand-ins are 403 boardForeignSheet, each in its words; a cancel still passes", async () => {
    const mock = boardMock();
    const texts = mock.ctx.dict();
    await as(mock, LOGIN.artem);
    const piece = { clientId: "c_artem", strokeId: "wb_live_draft1", page: POLINA, seq: 0, tool: "pen" as const, color: "#1f2328", width: 4, points: [1, 1, 2, 2] };
    assert.equal((await rejectsWith(mock.api.board.sendLive(LIVE, piece), "boardForeignSheet", 403)).message, texts.apiCommon.whiteboard.foreignSheet);
    await mock.api.board.sendLive(LIVE, { ...piece, points: [], cancel: true });
    await rejectsWith(mock.api.board.uploadImage(LIVE, photo("wb_artem_photo", POLINA)), "boardForeignSheet", 403);
    assert.equal(mock.store.boardItems.has("wb_artem_photo"), false);
    await mock.api.board.uploadImage(LIVE, photo("wb_artem_photo", ARTEM));

    const box = { minX: 20, minY: 0, maxX: 660, maxY: 220 };
    const refused = await rejectsWith(mock.api.board.submitRegion(LIVE, { page: POLINA, box }), "boardForeignSheet", 403);
    assert.equal(refused.message, texts.apiStudent.lessonSubmissions.boardForeignSheet);
    assert.equal((await mock.api.board.submitRegion(LIVE, { page: ARTEM, box })).status, "submitted");
    // The lock is asked before the sheet, a sheet that is not there before whose it is.
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.sendLive(LIVE, piece), "boardLocked", 403);
  });

  it("his own things on a sheet that is somebody else's now can be moved and rubbed out", async () => {
    const mock = boardMock();
    mock.store.boardItems.update("wb_live_artem_line", { page: POLINA });
    await as(mock, LOGIN.artem);
    assert.deepEqual(await mock.api.board.applyOps(LIVE, { clientId: "c_artem", ops: [{ type: "remove", ids: ["wb_live_artem_line"] }] }), { skipped: 0, taken: [] });
  });
});

describe("what does not lie on the sheet", () => {
  it("is cut or moved onto it, whoever sends it", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_over_edge", SHARED, [800, 1100, 5000, 9000])] });
    assert.deepEqual((mock.store.boardItems.get("wb_over_edge")?.data as { points: number[] }).points, [800, 1100, 880, 1228]);
    const { item } = await mock.api.board.uploadImage(LIVE, { ...photo("wb_big_photo", SHARED), x: 700, y: -30, w: 1680, h: 840 });
    assert.deepEqual(item.data, { x: 0, y: 0, w: 840, h: 420 });
  });
});

describe("callStudents", () => {
  it("goes to everybody on the board with who has called and from which sheet, and is stored nowhere", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    artem.clear();
    const rows = JSON.stringify(mock.store.boards.get(LIVE));
    await as(mock, LOGIN.anna);
    await mock.api.board.callStudents(LIVE, { clientId: "c_anna", to: "teacher", page: KIRILL });
    await mock.api.board.callStudents(LIVE, { clientId: "c_anna", to: "own", page: 0 });
    await flush();
    assert.deepEqual(artem.of("call"), [
      { type: "call", to: "teacher", guide: "c_anna", page: KIRILL },
      { type: "call", to: "own", guide: "c_anna", page: 0 },
    ]);
    assert.equal(JSON.stringify(mock.store.boards.get(LIVE)), rows);
    artem.unsubscribe();
  });

  it("is a leader's; a broken request and a closed board are refused", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.callStudents(LIVE, { clientId: "c_artem", to: "teacher", page: 0 }), "boardLeaderOnly", 403);
    await as(mock, LOGIN.anna);
    // @ts-expect-error — the mock accepts unknown input, like the route.
    await rejectsWith(mock.api.board.callStudents(LIVE, { clientId: "c_anna", to: "home", page: 0 }), "invalidData", 400);
    await rejectsWith(mock.api.board.callStudents(LIVE, { clientId: "c_anna", to: "own", page: 60 }), "invalidData", 400);
    await rejectsWith(mock.api.board.callStudents("les_g_unfinalized", { clientId: "c_anna", to: "own", page: 0 }), "boardClosed", 410);
    mock.api.controls.exhaust("api:whiteboard-call", ID.anna);
    await rejectsWith(mock.api.board.callStudents(LIVE, { clientId: "c_anna", to: "own", page: 0 }), "rateLimited", 429);
  });
});

describe("presence", () => {
  it("the server remembers on which sheet somebody is: who comes later sees it in the list", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    assert.equal(artem.of("presence").at(-1)?.members[0]?.page, undefined);
    await mock.api.board.sendPresence(LIVE, { clientId: "c_artem", page: ARTEM, x: 1, y: 1, laser: false, trail: [], view: null });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    assert.deepEqual(lastPresence(anna), ["c_artem", "c_anna"]);
    assert.deepEqual(anna.of("presence").at(-1)?.members.map((member) => member.page), [ARTEM, undefined]);
    artem.unsubscribe();
    anna.unsubscribe();
  });
});

describe("names", () => {
  it("only short ones leave the server: no surname in the board, in an event of it, in the answer to a new sheet", async () => {
    const mock = boardMock();
    const surnames = mock.ctx.q.participants(LIVE).map(({ studentId }) => mock.ctx.q.user(studentId)!.name.split(" ")[1]!);
    assert.deepEqual(surnames, ["Кузнецов", "Зайцев", "Морозова"]);
    await as(mock, LOGIN.polina);
    const polina = record(mock, LIVE, "c_polina");
    await flush();
    const seen: unknown[] = [await mock.api.board.getBoard(LIVE), await mock.api.board.addPage(LIVE, { clientId: "c_polina" })];
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", teacherPage: 2 }] });
    await mock.api.board.addPage(LIVE, { clientId: "c_anna" });
    await mock.api.board.callStudents(LIVE, { clientId: "c_anna", to: "own", page: 2 });
    await flush();
    // … in the list of those who are there, too: Артём is on the board beside her, and the demo participant.
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    assert.ok(polina.of("presence").at(-1)?.members.some((member) => member.name === "Артём К."));
    assert.equal(polina.of("state").length, 3);
    const text = JSON.stringify([seen, polina.events]);
    for (const surname of surnames) assert.ok(!text.includes(surname), surname);
    assert.ok(text.includes("Полина М."));
    // The rows keep the full ones: alike names are told apart by them.
    assert.equal(mock.store.boards.get(LIVE)?.sheetOwners[POLINA]?.name, "Полина Морозова");
    artem.unsubscribe();
    polina.unsubscribe();
  });

  it("the first name recorded stays: nobody renames himself into a neighbour", async () => {
    const mock = boardMock();
    mock.store.users.update(ID.polina, { name: "Артём Кузнецов" });
    await as(mock, LOGIN.polina);
    const added = await mock.api.board.addPage(LIVE, { clientId: "c_polina" });
    assert.deepEqual(added.owners[6], { id: ID.polina, name: "Полина М." });
  });

  it("the picture for the AI has no name in it", async () => {
    const requests: unknown[] = [];
    const mock = boardMock({
      renderBoardRegion: async (request) => {
        requests.push(request);
        return { uri: "file:///cache/region.png", size: 48_000 };
      },
    });
    await as(mock, LOGIN.polina);
    await mock.api.board.submitRegion(LIVE, { page: POLINA, box: { minX: 20, minY: 0, maxX: 840, maxY: 220 } });
    assert.equal(requests.length, 1);
    assert.doesNotMatch(JSON.stringify(requests), /Полина|Морозова/);
  });
});
