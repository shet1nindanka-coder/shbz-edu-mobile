// The board mock: the stream (`board.subscribe`), presence, live chunks and cursors (93-sync-whiteboard §3.6.3,
// §3.6.4; 94 R6; 95-sync-whiteboard C6, §3.5.3, §9: why it ends, `moved`, the check at once). Everything is delivered in later microtasks; timers run on the manual clock.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { whiteboardWindow } from "../src/domain/whiteboard";
import { WHITEBOARD_NETWORK_CHECK_MS } from "../src/mock/rules/board";
import { ID, LIVE, LOGIN, as, boardMock, flush, lastPresence, record, strokeOp } from "./mock-board-support";

async function rejectsWith(promise: Promise<unknown>, code: string, status?: number): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  });
}

const cursor = (clientId: string, page = 0) => ({ clientId, page, x: 12, y: 34, laser: false, trail: [], view: null });
const chunk = (clientId: string, seq: number, extra: Record<string, unknown> = {}) => ({
  clientId,
  strokeId: "wb_live_draft1",
  page: 0,
  seq,
  tool: "pen" as const,
  color: "#1f2328",
  width: 4,
  points: [1, 1, 2, 2],
  ...extra,
});

describe("board stream: the handshake", () => {
  it("nothing is called synchronously; then connecting → open, the connected frame first, then presence", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    assert.equal(anna.events.length, 0);
    assert.equal(anna.states.length, 0);
    await flush();
    assert.deepEqual(
      anna.states.map((state) => state.status),
      ["connecting", "open"],
    );
    const open = anna.states[1];
    assert.ok(open && open.status === "open");
    assert.equal(open.connectedAt, mock.ctx.nowIso());
    assert.deepEqual(
      anna.events.map((event) => event.type),
      ["connected", "presence"],
    );
    assert.deepEqual(anna.of("presence")[0]?.members, [{ clientId: "c_anna", userId: ID.anna, name: mock.store.users.get(ID.anna)?.name, role: "leader" }]);
    assert.deepEqual(mock.ctx.board.members(LIVE).map((member) => member.clientId), ["c_anna"]);
    anna.unsubscribe();
  });

  it("joins and leaves are published to everyone, the joiner included; a student is a student", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    assert.deepEqual(lastPresence(anna), ["c_anna", "c_artem"]);
    assert.deepEqual(lastPresence(artem), ["c_anna", "c_artem"]);
    assert.equal(artem.of("presence").at(-1)?.members[1]?.role, "student");
    artem.unsubscribe();
    await flush();
    assert.deepEqual(lastPresence(anna), ["c_anna"]);
    anna.unsubscribe();
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
  });

  it("after unsubscribe nothing more is called, queued deliveries included", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    anna.unsubscribe();
    await flush();
    // `connecting` was queued before the unsubscribe: it is dropped as well.
    assert.equal(anna.states.length, 0);
    assert.equal(anna.events.length, 0);
    await mock.api.board.applyOps(LIVE, { clientId: "c_other", ops: [strokeOp("wb_after_unsub")] });
    await flush();
    assert.equal(anna.events.length, 0);
    anna.unsubscribe();
  });

  it("a malformed client id still gets the stream but never joins the presence list", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "no");
    await flush();
    assert.deepEqual(anna.events.map((event) => event.type), ["connected"]);
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [strokeOp("wb_badclient_l")] });
    await flush();
    assert.equal(anna.of("items").length, 1);
    anna.unsubscribe();
  });

  it("a fifth stream of one user is refused tooManyConnections and connects 5 s after a slot frees", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const four = [1, 2, 3, 4].map((index) => record(mock, LIVE, `c_anna_${index}`));
    await flush();
    const fifth = record(mock, LIVE, "c_anna_5");
    await flush();
    const refused = fifth.states.at(-1);
    assert.ok(refused && refused.status === "refused");
    assert.equal(refused.code, "tooManyConnections");
    assert.equal(refused.retryAt, new Date(mock.ctx.now() + 5000).toISOString());
    assert.equal(fifth.events.length, 0);
    four[0]?.unsubscribe();
    mock.clock.advance(5000);
    await flush();
    assert.equal(fifth.states.at(-1)?.status, "open");
    assert.equal(fifth.events[0]?.type, "connected");
    // Other users are not counted against Анна.
    await as(mock, LOGIN.igor);
    const igor = record(mock, LIVE, "c_igor");
    await flush();
    assert.equal(igor.states.at(-1)?.status, "open");
    for (const recorder of [...four, fifth, igor]) recorder.unsubscribe();
  });

  it("a client id held by another user is refused serviceUnavailable and not retried", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_shared");
    await flush();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_shared");
    await flush();
    const refused = artem.states.at(-1);
    assert.ok(refused && refused.status === "refused");
    assert.equal(refused.code, "serviceUnavailable");
    mock.clock.advance(10_000);
    await flush();
    assert.equal(artem.states.at(-1)?.status, "refused");
    assert.deepEqual(lastPresence(anna), ["c_shared"]);
    assert.equal(mock.ctx.board.members(LIVE)[0]?.userId, ID.anna);
    // The same user may reopen the same client id (a reconnect replaces his own record).
    await as(mock, LOGIN.anna);
    const again = record(mock, LIVE, "c_shared");
    await flush();
    assert.equal(again.states.at(-1)?.status, "open");
    for (const recorder of [anna, artem, again]) recorder.unsubscribe();
  });

  it("an open stream drops within a second of going offline and comes back after the flat 5 s", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    assert.equal(anna.states.at(-1)?.status, "open");
    mock.setOnline(false);
    mock.clock.advance(WHITEBOARD_NETWORK_CHECK_MS);
    await flush();
    const dropped = anna.states.at(-1);
    assert.ok(dropped && dropped.status === "refused");
    assert.equal(dropped.code, "serviceUnavailable");
    // The server forgot the connection and the presence.
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
    // Still offline at the retry: refused again.
    mock.clock.advance(5000);
    await flush();
    assert.equal(anna.states.at(-1)?.status, "refused");
    mock.setOnline(true);
    mock.clock.advance(5000);
    await flush();
    assert.equal(anna.states.at(-1)?.status, "open");
    assert.equal(anna.of("connected").length, 2);
    assert.deepEqual(lastPresence(anna), ["c_anna"]);
    anna.unsubscribe();
  });

  it("offline, a forced error and the connect limit are refused and retried after 5 s", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    mock.setOnline(false);
    const offline = record(mock, LIVE, "c_offline");
    await flush();
    assert.deepEqual(offline.states.at(-1)?.status, "refused");
    mock.setOnline(true);
    mock.clock.advance(5000);
    await flush();
    assert.equal(offline.states.at(-1)?.status, "open");
    offline.unsubscribe();

    mock.api.controls.set("forceNextError", { method: "board.subscribe", error: "rateLimited", times: 1 });
    const forced = record(mock, LIVE, "c_forced");
    await flush();
    const refused = forced.states.at(-1);
    assert.ok(refused && refused.status === "refused");
    assert.equal(refused.code, "rateLimited");
    assert.equal(mock.api.controls.get().forceNextError, null);
    mock.clock.advance(5000);
    await flush();
    assert.equal(forced.states.at(-1)?.status, "open");
    forced.unsubscribe();

    mock.api.controls.exhaust("api:whiteboard-connect", ID.anna);
    const limited = record(mock, LIVE, "c_limited");
    await flush();
    const state = limited.states.at(-1);
    assert.ok(state && state.status === "refused");
    assert.equal(state.code, "rateLimited");
    limited.unsubscribe();
  });

  it("no access and a closed board end the stream with the reason; a board that is not open yet says `moved`; no session — closed", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.olga);
    const olga = record(mock, LIVE, "c_olga");
    await flush();
    assert.deepEqual(olga.events, [{ type: "closed", reason: "noAccess" }]);
    assert.deepEqual(olga.states.map((state) => state.status), ["connecting", "closed"]);

    await as(mock, LOGIN.ilya);
    const upcoming = record(mock, "les_ilya_tomorrow", "c_ilya");
    await flush();
    // Nothing has closed: the page itself says when the board opens.
    assert.deepEqual(upcoming.events, [{ type: "moved" }]);
    assert.deepEqual(upcoming.states.map((state) => state.status), ["connecting", "closed"]);

    await as(mock, LOGIN.artem);
    const over = record(mock, "les_g_unfinalized", "c_artem_over");
    await flush();
    assert.deepEqual(over.events, [{ type: "closed", reason: "expired" }]);

    mock.signOut();
    const anonymous = record(mock, LIVE, "c_anon");
    assert.equal(anonymous.states.length, 0);
    await flush();
    assert.deepEqual(anonymous.states, [{ status: "closed" }]);
    assert.deepEqual(anonymous.events, []);
    // No timer is left behind by a stream that ended.
    mock.clock.advance(60 * MINUTE_MS);
    await flush();
    assert.equal(olga.events.length, 1);
  });
});

describe("board stream: the end of a stream", () => {
  it("closes by itself at closesAt; the board is pruned afterwards", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    const lesson = mock.store.lessons.get(LIVE);
    assert.ok(lesson);
    const closesAt = whiteboardWindow(lesson)?.closesAt.getTime();
    assert.ok(closesAt);
    mock.clock.set(closesAt - 1);
    await flush();
    assert.equal(artem.states.at(-1)?.status, "open");
    mock.clock.advance(1);
    await flush();
    assert.deepEqual(artem.events.at(-1), { type: "closed", reason: "expired" });
    assert.equal(artem.states.at(-1)?.status, "closed");
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
    // The next call prunes the board of an ended window with its items.
    assert.ok(mock.store.boards.has(LIVE));
    assert.equal((await mock.api.board.getBoard(LIVE)).phase, "closed");
    assert.equal(mock.store.boards.has(LIVE), false);
    assert.equal(mock.store.boardItems.by("lessonId", LIVE).length, 0);
    artem.unsubscribe();
  });

  it("a removed participant loses the stream at the next minute's recheck; the others keep theirs", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.polina);
    const polina = record(mock, LIVE, "c_polina");
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    const participant = mock.ctx.q.participantOf(LIVE, ID.polina);
    assert.ok(participant);
    mock.ctx.cascade.deleteParticipant(participant.id);
    mock.clock.advance(60_000);
    await flush();
    assert.deepEqual(polina.events.at(-1), { type: "closed", reason: "noAccess" });
    assert.equal(anna.states.at(-1)?.status, "open");
    assert.deepEqual(lastPresence(anna), ["c_anna"]);
    anna.unsubscribe();
    polina.unsubscribe();
  });

  it("deleting the lesson closes every stream at once and drops the board", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    artem.clear();
    anna.clear();
    mock.ctx.cascade.deleteLesson(LIVE);
    await flush();
    // Everyone sees `closed`, nobody sees the others leave.
    assert.deepEqual(artem.events, [{ type: "closed", reason: "cancelled" }]);
    assert.deepEqual(anna.events, [{ type: "closed", reason: "cancelled" }]);
    assert.equal(mock.store.boards.has(LIVE), false);
    assert.equal(mock.store.boardItems.by("lessonId", LIVE).length, 0);
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
  });

  it("a co-leader who has left loses the board at once, not within a minute", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.igor);
    const igor = record(mock, LIVE, "c_igor");
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    await as(mock, LOGIN.dev);
    await mock.api.planner.setLessonLeaders(LIVE, [ID.anna]);
    await flush();
    assert.deepEqual(igor.events.at(-1), { type: "closed", reason: "noAccess" });
    assert.equal(igor.states.at(-1)?.status, "closed");
    assert.equal(anna.states.at(-1)?.status, "open");
    assert.deepEqual(lastPresence(anna), ["c_anna"]);
    anna.unsubscribe();
  });

  it("the sign-in the stream was opened with is gone: noAccess at the minute check, another session of the user does not help", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const token = mock.api.getSessionToken();
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    const session = mock.store.sessions.findUnique("token", token ?? "");
    assert.ok(session);
    // The password was changed on another phone, which stays signed in.
    mock.ctx.auth.createSession(ID.artem);
    mock.store.sessions.delete(session.id);
    mock.clock.advance(59_000);
    await flush();
    assert.equal(artem.states.at(-1)?.status, "open");
    mock.clock.advance(1_000);
    await flush();
    assert.deepEqual(artem.events.at(-1), { type: "closed", reason: "noAccess" });
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
  });

  it("the lesson got another time and the board is still open: `moved`, the stream goes on to the new closing time", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    artem.clear();
    const lesson = mock.store.lessons.get(LIVE);
    assert.ok(lesson?.startsAt);
    const before = whiteboardWindow(lesson)?.closesAt.getTime() ?? 0;
    const moved = mock.store.lessons.update(LIVE, { startsAt: new Date(Date.parse(lesson.startsAt) + 20 * MINUTE_MS).toISOString() });
    mock.ctx.board.forget(LIVE, "moved");
    await flush();
    assert.deepEqual(artem.events, [{ type: "moved" }]);
    assert.ok(mock.store.boardItems.by("lessonId", LIVE).length > 0, "the rows stay");
    // Past the old closing time the stream is alive; at the new one it closes.
    mock.clock.set(before + 1);
    await flush();
    assert.deepEqual(artem.events.filter((event) => event.type === "closed"), []);
    mock.clock.set(whiteboardWindow(moved)?.closesAt.getTime() ?? 0);
    await flush();
    assert.deepEqual(artem.events.at(-1), { type: "closed", reason: "expired" });
  });

  it("moved so far ahead that the board is not open: `moved` once, the state closed, no `closed` event; the board goes without a PDF", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    artem.clear();
    mock.store.lessons.update(LIVE, { startsAt: new Date(mock.ctx.now() + 24 * 60 * MINUTE_MS).toISOString() });
    mock.ctx.board.forget(LIVE, "moved");
    await flush();
    assert.deepEqual(artem.events, [{ type: "moved" }]);
    assert.deepEqual(artem.states, [{ status: "closed" }]);
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
    const view = await mock.api.board.getBoard(LIVE);
    assert.equal(view.phase, "upcoming");
    assert.equal(mock.store.boards.has(LIVE), false);
    assert.equal(mock.ctx.board.pdfUntil(LIVE), null);
  });

  it("a reseed closes the streams", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    await mock.api.controls.resetDemoData();
    await flush();
    assert.deepEqual(anna.events.at(-1), { type: "closed", reason: "expired" });
    anna.unsubscribe();
  });
});

describe("board stream: live chunks and cursors", () => {
  it("a live chunk goes to everyone with the author; a student's is refused while locked, a cancel still passes", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    await as(mock, LOGIN.artem);
    await mock.api.board.sendLive(LIVE, chunk("c_artem", 0));
    await flush();
    const live = anna.of("live");
    assert.equal(live.length, 1);
    assert.equal(live[0]?.authorId, ID.artem);
    assert.equal(live[0]?.clientId, "c_artem");
    assert.equal(live[0]?.strokeId, "wb_live_draft1");
    assert.deepEqual(live[0]?.points, [1, 1, 2, 2]);

    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.sendLive(LIVE, chunk("c_artem", 1)), "boardLocked", 403);
    await mock.api.board.sendLive(LIVE, chunk("c_artem", 2, { points: [], cancel: true }));
    await flush();
    assert.equal(anna.of("live").at(-1)?.cancel, true);
    anna.unsubscribe();
  });

  it("a live chunk on a missing page is 400 boardBadPage; a malformed chunk is 400 invalidData", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await rejectsWith(mock.api.board.sendLive(LIVE, chunk("c_anna", 0, { page: 2 })), "boardBadPage", 400);
    await rejectsWith(mock.api.board.sendLive(LIVE, chunk("c_anna", 0, { strokeId: "bad" })), "invalidData", 400);
    await rejectsWith(mock.api.board.sendLive(LIVE, chunk("c_anna", 0, { color: "red" })), "invalidData", 400);
  });

  it("cursors: only from an own joined client id; everyone else gets them with the user id", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    await mock.api.board.sendPresence(LIVE, { ...cursor("c_anna", 1), laser: true, trail: [{ s: 0, p: [1, 2] }], view: { minX: 0, minY: 0, maxX: 800, maxY: 600 } });
    await flush();
    const seen = artem.of("cursor");
    assert.equal(seen.length, 1);
    assert.equal(seen[0]?.userId, ID.anna);
    assert.equal(seen[0]?.page, 1);
    assert.equal(seen[0]?.laser, true);
    // Not joined, joined by someone else, malformed.
    await rejectsWith(mock.api.board.sendPresence(LIVE, cursor("c_nobody")), "invalidData", 400);
    await rejectsWith(mock.api.board.sendPresence(LIVE, cursor("c_artem")), "invalidData");
    await rejectsWith(mock.api.board.sendPresence(LIVE, { ...cursor("c_anna"), page: 30 }), "invalidData");
    anna.unsubscribe();
    // After leaving, the client id is not a member any more.
    await rejectsWith(mock.api.board.sendPresence(LIVE, cursor("c_anna")), "invalidData");
    artem.unsubscribe();
  });
});
