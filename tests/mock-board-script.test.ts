// The board mock: the scripted participant (`rules/board-script.ts`, 93-sync-whiteboard §3.6.6). One other person
// of the lesson joins the board with the first real viewer, moves a cursor, writes lines chunk by chunk, points with
// the laser, a leader puts one condition card, the oldest lines go — through the same rules as a real caller — and it
// leaves with the last viewer (95-sync-whiteboard §3.6). Everything runs on the manual clock and is deterministic.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { BoardStreamEvent, TextData } from "../src/api/types";
import { itemBounds, unionBounds } from "../src/domain/whiteboard";
import { BOARD_SCRIPT_TIMINGS, boardScriptClientId } from "../src/mock/rules/board-script";
import type { TestMock } from "../src/mock/testing";
import { ID, LIVE, LOGIN, as, boardMock, flush, lastPresence, record, type Recorder } from "./mock-board-support";

/** Moves the mock clock in 1-second slices and lets the deliveries run after each. */
async function run(mock: TestMock, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) {
    mock.clock.advance(Math.min(1000, left));
    await flush();
  }
}

/** Events sent by the fake `userId` (by actor / author / user id). */
function fromFake(recorder: Recorder, userId: string): BoardStreamEvent[] {
  return recorder.events.filter((event) => {
    switch (event.type) {
      case "items":
      case "state":
        return event.actorId === userId;
      case "live":
        return event.authorId === userId;
      case "cursor":
        return event.userId === userId;
      default:
        return false;
    }
  });
}

/** Ids of the items the fake wrote (not fixtures). */
function scriptedRows(mock: TestMock, authorId: string) {
  return mock.store.boardItems.by("lessonId", LIVE).filter((row) => row.authorId === authorId && !row.id.startsWith("wb_live_"));
}

describe("the scripted participant: who", () => {
  it("a student sees the primary teacher join with him", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await flush();
    assert.deepEqual(lastPresence(artem), ["c_artem", boardScriptClientId(ID.anna)]);
    const fake = artem.of("presence").at(-1)?.members[1];
    assert.deepEqual(fake, { clientId: "fake_usr_anna", userId: ID.anna, name: mock.store.users.get(ID.anna)?.name, role: "leader" });
    assert.deepEqual(mock.ctx.board.members(LIVE).map((member) => member.clientId), ["c_artem", "fake_usr_anna"]);
    artem.unsubscribe();
  });

  it("a leader sees the first participant by name; never himself", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    const fake = anna.of("presence").at(-1)?.members[1];
    assert.equal(fake?.clientId, "fake_usr_artem");
    assert.equal(fake?.role, "student");
    anna.unsubscribe();

    // The developer gets the same participant.
    const other = boardMock({ script: true });
    await as(other, LOGIN.dev);
    const dev = record(other, LIVE, "c_dev");
    await flush();
    assert.equal(lastPresence(dev)[1], "fake_usr_artem");
    dev.unsubscribe();
  });

  // Игорь, rounds 3 and 10: Захар was marked «отсутствует» and drew on the board, while three others sat in the class.
  it("a leader sees somebody who has come, else somebody nobody has marked as absent, never one who is", async () => {
    const drawnBy = async (rows: readonly { joinedAt: string | null; attendance: "UNKNOWN" | "PRESENT" | "LATE" | "ABSENT" | "EXCUSED" }[]) => {
      const mock = boardMock({ script: true });
      const participants = mock.ctx.q.participants(LIVE);
      participants.forEach((participant, index) => mock.store.participants.update(participant.id, rows[index] ?? { joinedAt: null, attendance: "ABSENT" }));
      await as(mock, LOGIN.anna);
      const anna = record(mock, LIVE, "c_anna");
      await flush();
      const fake = anna.of("presence").at(-1)?.members[1]?.userId;
      anna.unsubscribe();
      const index = participants.findIndex((participant) => participant.studentId === fake);
      return fake === undefined ? null : index === -1 ? "another" : index;
    };
    const joinedAt = new Date().toISOString();
    assert.equal(await drawnBy([{ joinedAt: null, attendance: "ABSENT" }, { joinedAt: null, attendance: "UNKNOWN" }, { joinedAt, attendance: "UNKNOWN" }]), 2);
    assert.equal(await drawnBy([{ joinedAt: null, attendance: "EXCUSED" }, { joinedAt: null, attendance: "UNKNOWN" }]), 1);
    // He had come and was marked as absent after all.
    assert.equal(await drawnBy([{ joinedAt, attendance: "ABSENT" }, { joinedAt: null, attendance: "LATE" }]), 1);
    const nobody = await drawnBy([]);
    assert.ok(nobody === null || nobody === "another");
  });

  it("one fake per lesson, however many viewers", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await as(mock, LOGIN.polina);
    const polina = record(mock, LIVE, "c_polina");
    await flush();
    assert.deepEqual(lastPresence(polina), ["c_anna", "fake_usr_artem", "c_polina"]);
    anna.unsubscribe();
    polina.unsubscribe();
  });

  it("with the Demo data switch off nobody joins; turning it off sends the fake away", async () => {
    const off = boardMock();
    await as(off, LOGIN.artem);
    const alone = record(off, LIVE, "c_artem");
    await run(off, 20_000);
    assert.deepEqual(lastPresence(alone), ["c_artem"]);
    assert.equal(alone.events.filter((event) => event.type === "cursor").length, 0);
    alone.unsubscribe();

    const mock = boardMock({ script: true });
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await run(mock, 5_000);
    assert.ok(lastPresence(artem).includes("fake_usr_anna"));
    mock.api.controls.set("boardScript", false);
    // It leaves at the end of the current scene.
    await run(mock, 20_000);
    assert.deepEqual(lastPresence(artem), ["c_artem"]);
    artem.clear();
    await run(mock, 20_000);
    assert.deepEqual(fromFake(artem, ID.anna), []);
    artem.unsubscribe();
  });
});

describe("the scripted participant: what it does", () => {
  it("writes lines chunk by chunk (every seq once), then stores the same id; moves a cursor with a visible box", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await run(mock, 60_000);
    const events = fromFake(artem, ID.anna);
    const live = events.filter((event): event is Extract<BoardStreamEvent, { type: "live" }> => event.type === "live");
    const stored = events.filter((event): event is Extract<BoardStreamEvent, { type: "items" }> => event.type === "items");
    assert.ok(stored.length >= 2, "at least two lines in a minute");
    for (const event of stored) {
      assert.equal(event.clientId, "fake_usr_anna");
      for (const item of event.items) {
        if (item.kind !== "STROKE") continue;
        const chunks = live.filter((chunk) => chunk.strokeId === item.id);
        assert.ok(chunks.length > 0, `live chunks of ${item.id}`);
        const seqs = chunks.map((chunk) => chunk.seq).sort((left, right) => left - right);
        assert.deepEqual(
          seqs,
          seqs.map((_, index) => index),
        );
        // Every chunk came before the stored line.
        assert.ok(events.indexOf(chunks[chunks.length - 1]!) < events.indexOf(event));
        assert.equal(mock.store.boardItems.get(item.id)?.authorId, ID.anna);
      }
    }
    const cursors = events.filter((event): event is Extract<BoardStreamEvent, { type: "cursor" }> => event.type === "cursor");
    assert.ok(cursors.length > 100);
    assert.ok(cursors.some((event) => event.view !== null));
    assert.ok(cursors.some((event) => event.laser && event.trail.length > 0));
    // The fake never changes the board's state.
    assert.equal(events.filter((event) => event.type === "state").length, 0);
    artem.unsubscribe();
  });

  it("a leader fake puts one condition card below the page and erases its oldest lines", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.artem);
    const before = unionBounds(mock.store.boardItems.by("lessonId", LIVE).filter((row) => row.page === 0).map((row) => itemBounds(row)));
    const artem = record(mock, LIVE, "c_artem");
    await run(mock, 5 * 60_000);
    const cards = scriptedRows(mock, ID.anna).filter((row) => row.kind === "TEXT");
    assert.equal(cards.length, 1);
    const card = cards[0]?.data as TextData;
    // № 010203 and № 010205 have their cards in the fixtures: the next number of the set that has a condition.
    assert.equal(card.card, true);
    assert.equal(card.w, 560);
    assert.equal(card.size, 16);
    assert.match(card.text, /^№ \d{6}\n\n\S/);
    assert.ok(!["№ 010203", "№ 010205"].includes(card.text.split("\n")[0] ?? ""));
    assert.ok(before && card.y >= before.maxY + 48, "it covers nothing");
    const strokes = scriptedRows(mock, ID.anna).filter((row) => row.kind === "STROKE");
    const alive = strokes.filter((row) => row.deletedAt === null);
    assert.ok(strokes.length > alive.length, "some lines were erased");
    assert.ok(alive.length <= BOARD_SCRIPT_TIMINGS.keepStrokes + 1);
    const removed = fromFake(artem, ID.anna).filter((event) => event.type === "items" && event.removed.length > 0);
    assert.ok(removed.length > 0);
    artem.unsubscribe();
  });

  it("puts the card once per board: neither the next visits nor its removal bring another one", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.artem);
    const cards = () => scriptedRows(mock, ID.anna).filter((row) => row.kind === "TEXT");
    const visit = async (index: number, ms: number) => {
      const artem = record(mock, LIVE, `c_artem_${index}`);
      await run(mock, ms);
      artem.unsubscribe();
      await flush();
    };
    // A visit that ends before the card has been put does not use it up.
    await visit(1, 3_000);
    assert.equal(cards().length, 0);
    await visit(2, 60_000);
    assert.equal(cards().length, 1);
    for (let index = 3; index < 7; index += 1) await visit(index, 60_000);
    assert.equal(cards().length, 1);

    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "remove", ids: cards().map((row) => row.id) }] });
    await as(mock, LOGIN.artem);
    await visit(7, 60_000);
    assert.equal(cards().length, 1);
    assert.notEqual(cards()[0]?.deletedAt, null);
  });

  it("a student fake never puts a card", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await run(mock, 5 * 60_000);
    assert.ok(scriptedRows(mock, ID.artem).length > 0);
    assert.deepEqual(scriptedRows(mock, ID.artem).filter((row) => row.kind === "TEXT"), []);
    anna.unsubscribe();
  });

  it("every laser touch is released: a pointer without the laser follows, so no trail hangs", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.artem);
    const artem = record(mock, LIVE, "c_artem");
    await run(mock, 90_000);
    const cursors = fromFake(artem, ID.anna).filter((event): event is Extract<BoardStreamEvent, { type: "cursor" }> => event.type === "cursor");
    let touches = 0;
    cursors.forEach((event, index) => {
      const next = cursors[index + 1];
      if (!event.laser || !next || (next.laser && next.trail[0]?.s === event.trail[0]?.s)) return;
      touches += 1;
      assert.equal(next.laser, false);
    });
    assert.ok(touches >= 2);
    assert.equal(cursors.at(-1)?.laser, false);
    artem.unsubscribe();
  });

  it("marks nobody present: a fake on the board is not a student at the lesson", async () => {
    const mock = boardMock({ script: true });
    const participant = mock.ctx.q.participantOf(LIVE, ID.artem);
    assert.ok(participant);
    // Nobody has come yet: one who has would be on the board in his place.
    for (const row of mock.ctx.q.participants(LIVE)) mock.store.participants.update(row.id, { joinedAt: null, attendance: "UNKNOWN" });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await run(mock, 60_000);
    assert.ok(lastPresence(anna).includes("fake_usr_artem"));
    const after = mock.store.participants.get(participant.id);
    assert.equal(after?.joinedAt, null);
    assert.equal(after?.attendance, "UNKNOWN");
    anna.unsubscribe();
  });

  it("a student fake does not draw while the students are locked, but its cursor keeps moving", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    const anna = record(mock, LIVE, "c_anna");
    await run(mock, 60_000);
    const events = fromFake(anna, ID.artem);
    assert.ok(events.some((event) => event.type === "cursor"));
    assert.equal(events.filter((event) => event.type === "items").length, 0);
    assert.equal(events.filter((event) => event.type === "live" && !event.cancel).length, 0);
    assert.equal(scriptedRows(mock, ID.artem).length, 0);

    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: false }] });
    await run(mock, 60_000);
    assert.ok(scriptedRows(mock, ID.artem).length > 0);
    anna.unsubscribe();
  });

  it("follows the leader's page", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await run(mock, 10_000);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", teacherPage: 1 }] });
    // A line already being written finishes on its page.
    await run(mock, 3_000);
    anna.clear();
    const before = new Set(scriptedRows(mock, ID.artem).map((row) => row.id));
    await run(mock, 40_000);
    const cursors = fromFake(anna, ID.artem).filter((event): event is Extract<BoardStreamEvent, { type: "cursor" }> => event.type === "cursor");
    assert.ok(cursors.length > 0);
    assert.ok(cursors.every((event) => event.page === 1));
    const fresh = scriptedRows(mock, ID.artem).filter((row) => !before.has(row.id));
    assert.ok(fresh.every((row) => row.page === 1));
    anna.unsubscribe();
  });

  it("leaves with the last real viewer and does nothing more", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    await as(mock, LOGIN.igor);
    const igor = record(mock, LIVE, "c_igor");
    await run(mock, 5_000);
    anna.unsubscribe();
    await run(mock, 5_000);
    assert.ok(lastPresence(igor).includes("fake_usr_artem"));
    igor.unsubscribe();
    await flush();
    assert.deepEqual(mock.ctx.board.members(LIVE), []);
    const rows = JSON.stringify(mock.store.boardItems.by("lessonId", LIVE));
    await run(mock, 60_000);
    assert.equal(JSON.stringify(mock.store.boardItems.by("lessonId", LIVE)), rows);
  });

  it("a line cut by the lock is cancelled on the others' screens and never stored", async () => {
    const mock = boardMock({ script: true });
    await as(mock, LOGIN.anna);
    const anna = record(mock, LIVE, "c_anna");
    // Wait for the student fake to be in the middle of a line.
    let draft: string | null = null;
    for (let step = 0; step < 4_000 && draft === null; step += 1) {
      mock.clock.advance(30);
      await flush();
      const last = fromFake(anna, ID.artem).filter((event): event is Extract<BoardStreamEvent, { type: "live" }> => event.type === "live").at(-1);
      if (last && !last.cancel && !mock.store.boardItems.has(last.strokeId)) draft = last.strokeId;
    }
    assert.ok(draft);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    await run(mock, 2_000);
    const chunks = fromFake(anna, ID.artem).filter((event): event is Extract<BoardStreamEvent, { type: "live" }> => event.type === "live" && event.strokeId === draft);
    assert.equal(chunks.at(-1)?.cancel, true);
    assert.equal(mock.store.boardItems.has(draft), false);
    anna.unsubscribe();
  });
});

describe("the scripted participant: determinism", () => {
  it("the same lesson on the same clock replays the same events", async () => {
    const replay = async () => {
      const mock = boardMock({ script: true });
      await as(mock, LOGIN.artem);
      const artem = record(mock, LIVE, "c_artem");
      await run(mock, 45_000);
      artem.unsubscribe();
      return JSON.stringify(fromFake(artem, ID.anna));
    };
    const first = await replay();
    const second = await replay();
    assert.ok(first.length > 1000);
    assert.equal(first, second);
  });
});
