// Ported from the site (tests/whiteboard-owners.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { canDrawOnSheet, whiteboardPagesFor, WHITEBOARD_PAGE_CEILING } from "@/domain/whiteboard";
import { isForeignSheet, ownSheets, parseSheetOwners, sheetNames, shortSheetOwners, startingSheets, studentsWithoutSheet, withSheets } from "@/domain/whiteboard-owners";

const polina = { id: "s1", name: "Полина Зайцева" };
const artem = { id: "s2", name: "Артём Никитин" };
const owners = [null, artem, polina];

test("новая доска: общий лист и по листу ученику; один на один — только общий", () => {
  assert.deepEqual(startingSheets([artem, polina]), owners);
  assert.deepEqual(startingSheets([]), [null]);
});

test("опоздавший получает лист, у кого есть — второго не заводят", () => {
  const late = { id: "s3", name: "Максим Орлов" };
  assert.deepEqual(studentsWithoutSheet(owners, [artem, polina, late]), [late]);
  assert.deepEqual(withSheets(owners, 3, [late]), [null, artem, polina, late]);
  // Доска из прежней версии: хозяев не записано, её листы остаются общими.
  assert.deepEqual(withSheets([], 2, [late]), [null, null, late]);
});

test("на чужом листе ученик только смотрит, на общем и своём пишет; замок закрывает все", () => {
  const state = { owners, studentsLocked: false };
  assert.deepEqual([0, 1, 2].map((page) => canDrawOnSheet("student", "s1", state, page)), [true, false, true]);
  assert.deepEqual([0, 1, 2].map((page) => canDrawOnSheet("leader", "t1", state, page)), [true, true, true]);
  assert.equal(canDrawOnSheet("student", "s1", { owners, studentsLocked: true }, 2), false);
  assert.equal(isForeignSheet("student", "s1", state, 9), false);
  assert.deepEqual(ownSheets([...owners, polina], "s1"), [2, 3]);
});

test("имена листов: коротко, второй лист — с номером, похожие имена различаются", () => {
  const names = (list: Parameters<typeof shortSheetOwners>[0], pageCount: number) => sheetNames(shortSheetOwners(list), pageCount, "Общий лист");
  assert.deepEqual(names([...owners, polina, null], 6), ["Общий лист", "Артём Н.", "Полина З.", "Полина З. · 2", "Общий лист · 2", "Общий лист · 3"]);
  assert.deepEqual(names([null, polina, { id: "s4", name: "Полина Зуева" }], 3), ["Общий лист", "Полина За.", "Полина Зу."]);
  assert.equal(sheetNames([], 3, "Общий лист"), null);
  assert.equal(sheetNames([null, null], 2, "Общий лист"), null);
  // Сменил имя посреди занятия и добавил лист — подписан всё равно первым: под соседа не подделаться.
  assert.deepEqual(names([...owners, { id: "s1", name: "Артём Никитин" }], 4), ["Общий лист", "Артём Н.", "Полина З.", "Полина З. · 2"]);
});

test("именной лист хватает каждому из тридцати, и ещё остаётся", () => {
  const crowd = startingSheets(Array.from({ length: 30 }, (_, index) => ({ id: `s${index}`, name: `Ученик ${index}` })));
  assert.equal(whiteboardPagesFor("leader", owners), 30);
  assert.equal(whiteboardPagesFor("student", owners), 25);
  assert.ok(whiteboardPagesFor("student", crowd) > crowd.length);
  assert.ok(whiteboardPagesFor("leader", crowd) <= WHITEBOARD_PAGE_CEILING);
});

test("испорченная запись о хозяевах — листы просто общие", () => {
  assert.deepEqual(parseSheetOwners(null), []);
  assert.deepEqual(parseSheetOwners([null, { id: 5 }, "x", { id: "s1", name: "Полина", extra: 1 }]), [null, null, null, { id: "s1", name: "Полина" }]);
});
