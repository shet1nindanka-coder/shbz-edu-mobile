// The volume budget of a lesson board and the write plan of a batch (95-sync-whiteboard C5): the site's
// `tests/whiteboard-budget.test.ts`, verbatim.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { parseWhiteboardOps, WHITEBOARD_MAX_IDS_PER_REQUEST, type StrokeData, type WhiteboardOp } from "../src/domain/whiteboard";
import {
  EMPTY_WHITEBOARD_USAGE,
  fitsWhiteboardBudget,
  growsWhiteboard,
  planWhiteboardOps,
  whiteboardItemWeight,
  whiteboardOpIds,
  WHITEBOARD_LEADER_WEIGHT_RESERVE,
  WHITEBOARD_MAX_CARDS,
  WHITEBOARD_MAX_WEIGHT,
  WHITEBOARD_MAX_WEIGHT_PER_STUDENT,
  type WhiteboardRow
} from "../src/domain/whiteboard-budget";

const usage = (part: Partial<typeof EMPTY_WHITEBOARD_USAGE>) => ({ ...EMPTY_WHITEBOARD_USAGE, ...part });
const stroke = (pairs: number): StrokeData => ({ tool: "pen", color: "#000000", width: 2, points: new Array(pairs * 2).fill(1) });
const row = (id: string, part: Partial<WhiteboardRow> = {}): WhiteboardRow => ({
  id,
  lessonId: "l1",
  page: 0,
  kind: "STROKE",
  authorId: "s1",
  weight: 10,
  deleted: false,
  createdAt: new Date("2026-12-23T10:00:00Z"),
  ...part
});
const plan = (ops: WhiteboardOp[], rows: WhiteboardRow[] = [], part: Partial<Parameters<typeof planWhiteboardOps>[0]> = {}) =>
  planWhiteboardOps({
    ops,
    rows,
    lessonId: "l1",
    role: "student",
    userId: "s1",
    state: { pageCount: 1, studentsLocked: false, teacherPage: 0, owners: [] },
    ...part
  });
const create = (id: string, pairs = 5, page = 0): WhiteboardOp => ({ type: "create", items: [{ id, page, kind: "STROKE", data: stroke(pairs) }] });

test("бюджет: 90 минут непрерывного письма пером помещаются, забить доску целиком ученик не может", () => {
  const heavyLesson = 90 * 60 * 0.5 * 0.4 * 240;
  assert.ok(heavyLesson * 2 < WHITEBOARD_MAX_WEIGHT_PER_STUDENT);

  const none = usage({});
  assert.equal(fitsWhiteboardBudget("student", none, none, usage({ items: 1, weight: 3000 })), true);
  const full = usage({ weight: WHITEBOARD_MAX_WEIGHT_PER_STUDENT });
  assert.equal(fitsWhiteboardBudget("student", full, full, usage({ items: 1, weight: 1 })), false);
  // Другому ученику и ведущему место остаётся.
  assert.equal(fitsWhiteboardBudget("student", full, none, usage({ items: 1, weight: 3000 })), true);
  assert.equal(fitsWhiteboardBudget("leader", full, none, usage({ items: 1, weight: 3000 })), true);
});

test("бюджет: ученики не доходят до запаса ведущего; переполненная доска правится, но не растёт", () => {
  const studentsFull = usage({ weight: WHITEBOARD_MAX_WEIGHT - WHITEBOARD_LEADER_WEIGHT_RESERVE });
  assert.equal(fitsWhiteboardBudget("student", studentsFull, usage({}), usage({ weight: 1 })), false);
  assert.equal(fitsWhiteboardBudget("leader", studentsFull, usage({}), usage({ weight: 1 })), true);

  const legacy = usage({ items: 8000, weight: WHITEBOARD_MAX_WEIGHT * 3 });
  assert.equal(growsWhiteboard(usage({})), false);
  assert.equal(growsWhiteboard(usage({ weight: -5 })), false);
  assert.equal(fitsWhiteboardBudget("leader", legacy, legacy, usage({ weight: -5 })), true);
  assert.equal(fitsWhiteboardBudget("leader", legacy, legacy, usage({ items: 1 })), false);
  assert.equal(fitsWhiteboardBudget("leader", usage({ cards: WHITEBOARD_MAX_CARDS }), usage({}), usage({ cards: 1 })), false);
});

test("вес: точки линии и знаки карточки", () => {
  assert.equal(whiteboardItemWeight("STROKE", stroke(7)), 7);
  assert.equal(whiteboardItemWeight("TEXT", { x: 0, y: 0, text: "абв", color: "#000000", size: 16, card: true }), 3);
  assert.equal(whiteboardItemWeight("IMAGE", { x: 0, y: 0, w: 10, h: 10 }), 0);
});

test("план: двести правок одной линии — одна запись, считается последняя", () => {
  const ops: WhiteboardOp[] = Array.from({ length: 200 }, (_, index) => ({ type: "update", id: "line0001", data: stroke(index + 1) }));
  const result = plan(ops, [row("line0001")]);
  assert.equal(result.updates.length, 1);
  assert.equal(result.updates[0].weight, 200);
  assert.equal(result.added.weight, 190);
  assert.equal(result.added.items, 0);
  assert.equal(result.skipped, 0);
  assert.deepEqual(whiteboardOpIds(ops), ["line0001"]);
});

test("план: порядок операций сохраняется", () => {
  const drawnAndErased = plan([create("line0001"), { type: "remove", ids: ["line0001"] }]);
  assert.equal(drawnAndErased.creates[0].deleted, true);
  assert.deepEqual(drawnAndErased.removedIds, ["line0001"]);

  const undone = plan([create("line0001"), { type: "remove", ids: ["line0001"] }, { type: "restore", ids: ["line0001"] }]);
  assert.equal(undone.creates[0].deleted, false);
  assert.deepEqual(undone.removedIds, []);

  const erased = plan([{ type: "remove", ids: ["line0001"] }, { type: "update", id: "line0001", data: stroke(3) }], [row("line0001")]);
  assert.deepEqual(erased.removed.map((entry) => entry.id), ["line0001"]);
  assert.equal(erased.updates.length, 0);
  assert.equal(erased.skipped, 1);

  // Возврат места не требует: стёртое в счёте и так было.
  const restored = plan([{ type: "restore", ids: ["line0001"] }], [row("line0001", { deleted: true })]);
  assert.deepEqual(restored.restored.map((entry) => entry.id), ["line0001"]);
  assert.equal(growsWhiteboard(restored.added), false);
});

test("план: чужое ученик не трогает, занятый id возвращается, повтор своей пачки безвреден", () => {
  const foreign = row("line0001", { authorId: "t1" });
  const denied = plan([{ type: "remove", ids: ["line0001"] }, { type: "update", id: "line0001", data: stroke(3) }, create("line0001")], [foreign]);
  assert.equal(denied.skipped, 3);
  assert.deepEqual(denied.taken, ["line0001"]);
  assert.equal(denied.removed.length + denied.updates.length + denied.creates.length, 0);

  const otherBoard = plan([create("line0002"), { type: "remove", ids: ["line0002"] }], [row("line0002", { lessonId: "l2" })], { role: "leader", userId: "t1" });
  assert.deepEqual(otherBoard.taken, ["line0002"]);
  assert.equal(otherBoard.removed.length, 0);

  const repeated = plan([create("line0003")], [row("line0003")]);
  assert.equal(repeated.skipped, 1);
  assert.deepEqual(repeated.taken, []);
  assert.equal(repeated.creates.length, 0);
});

test("план: на лист, которого нет, не пишется, и ведущий на него не переходит; листы правками не добавить", () => {
  const leader = { role: "leader" as const, userId: "t1", state: { pageCount: 2, studentsLocked: false, teacherPage: 0, owners: [] } };
  const moved = plan([{ type: "state", teacherPage: 7 }, create("line0001", 5, 1), create("line0002", 5, 2)], [], leader);
  assert.deepEqual(moved.state, { pageCount: 2, studentsLocked: false, teacherPage: 1, owners: [] });
  assert.deepEqual(moved.creates.map((item) => item.id), ["line0001"]);
  assert.equal(moved.skipped, 1);
  assert.deepEqual(parseWhiteboardOps([{ type: "state", pageCount: 30, studentsLocked: true }], 30), [{ type: "state", studentsLocked: true }]);
});

test("план: на листе другого ученика не пишут, на своём и общем — пишут; ведущему можно всюду", () => {
  const state = { pageCount: 3, studentsLocked: false, teacherPage: 0, owners: [null, { id: "s1", name: "Полина Зайцева" }, { id: "s2", name: "Артём Никитин" }] };
  const ops = [create("common01", 5, 0), create("mine0001", 5, 1), create("foreign1", 5, 2)];

  const student = plan(ops, [], { state });
  assert.deepEqual(student.creates.map((item) => item.id), ["common01", "mine0001"]);
  assert.equal(student.skipped, 1);
  // Это отказ, а не занятый id: браузер не должен пересоздавать линию.
  assert.deepEqual(student.taken, []);
  assert.equal(plan(ops, [], { state, role: "leader", userId: "t1" }).creates.length, 3);
});

test("запрос: очистить полную доску можно, гонять по ней стереть-вернуть — нет", () => {
  const ids = Array.from({ length: 8000 }, (_, index) => `line${String(index).padStart(6, "0")}`);
  assert.ok(parseWhiteboardOps([{ type: "remove", ids }], 30));
  assert.ok(ids.length * 2 <= WHITEBOARD_MAX_IDS_PER_REQUEST);
  assert.equal(parseWhiteboardOps([{ type: "remove", ids }, { type: "restore", ids }, { type: "remove", ids }], 30), null);
});
