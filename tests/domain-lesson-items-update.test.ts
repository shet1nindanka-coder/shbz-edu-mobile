// Ported from the site (tests/lesson-items-update.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { keepUnseenNumbers, planLessonItemsUpdate } from "@/domain/lesson-plan";

const existing = [
  { id: "item-a", homeworkNumberId: "n-a", hasSubmission: false },
  { id: "item-b", homeworkNumberId: "n-b", hasSubmission: true },
  { id: "item-c", homeworkNumberId: "n-c", hasSubmission: false }
];

test("planLessonItemsUpdate: существующие номера обновляются на месте, новые создаются", () => {
  const plan = planLessonItemsUpdate(existing, ["n-c", "n-a", "n-new"], ["n-b"]);

  assert.deepEqual(plan.toUpdate, [
    { id: "item-c", order: 0, isExtra: false },
    { id: "item-a", order: 1, isExtra: false },
    { id: "item-b", order: 3, isExtra: true }
  ]);
  assert.deepEqual(plan.toCreate, [{ homeworkNumberId: "n-new", order: 2, isExtra: false }]);
  assert.deepEqual(plan.toDelete, []);
  assert.deepEqual(plan.blockedItemIds, []);
});

test("planLessonItemsUpdate: номер без сдач удаляется, номер со сдачей — блокирует правку", () => {
  const plan = planLessonItemsUpdate(existing, ["n-a"], []);

  assert.deepEqual(plan.toUpdate, [{ id: "item-a", order: 0, isExtra: false }]);
  assert.deepEqual(plan.toDelete, ["item-c"]);
  assert.deepEqual(plan.blockedItemIds, ["item-b"]);
});

test("planLessonItemsUpdate: пустой список очищает набор без сдач", () => {
  const plan = planLessonItemsUpdate(
    [
      { id: "item-a", homeworkNumberId: "n-a", hasSubmission: false },
      { id: "item-c", homeworkNumberId: "n-c", hasSubmission: false }
    ],
    [],
    []
  );

  assert.deepEqual(plan.toDelete, ["item-a", "item-c"]);
  assert.deepEqual(plan.toUpdate, []);
  assert.deepEqual(plan.toCreate, []);
  assert.deepEqual(plan.blockedItemIds, []);
});

test("planLessonItemsUpdate: перенос из основной части в дополнительную не пересоздаёт строку", () => {
  const plan = planLessonItemsUpdate([{ id: "item-a", homeworkNumberId: "n-a", hasSubmission: true }], [], ["n-a"]);

  assert.deepEqual(plan.toUpdate, [{ id: "item-a", order: 0, isExtra: true }]);
  assert.deepEqual(plan.toCreate, []);
  assert.deepEqual(plan.toDelete, []);
  assert.deepEqual(plan.blockedItemIds, []);
});

test("keepUnseenNumbers: номер, выданный вторым ведущим секунду назад, из набора не пропадает", () => {
  const set = (main: string[], extra: string[] = []) => [
    ...main.map((homeworkNumberId) => ({ homeworkNumberId, isExtra: false })),
    ...extra.map((homeworkNumberId) => ({ homeworkNumberId, isExtra: true }))
  ];

  // В наборе уже a, b и чужие x, y (y — в доп. части); доска видела только a, b и добавляет c.
  assert.deepEqual(keepUnseenNumbers({ mainIds: ["a", "b", "c"], extraIds: [] }, set(["a", "b", "x"], ["y"]), ["a", "b"]), {
    mainIds: ["a", "b", "x", "c"],
    extraIds: ["y"]
  });
  // Убирает b — чужой x остаётся, b уходит: его доска видела.
  assert.deepEqual(keepUnseenNumbers({ mainIds: ["a"], extraIds: [] }, set(["a", "b", "x"]), ["a", "b"]), { mainIds: ["a", "x"], extraIds: [] });
  // Набор был пуст: оба добавляют первыми.
  assert.deepEqual(keepUnseenNumbers({ mainIds: ["c"], extraIds: [] }, set(["x"]), []), { mainIds: ["x", "c"], extraIds: [] });
  // Чужой номер, который доска добавляет и сама, не задваивается, а переезжает, куда она просит.
  assert.deepEqual(keepUnseenNumbers({ mainIds: ["a"], extraIds: ["x"] }, set(["a", "x"]), ["a"]), { mainIds: ["a"], extraIds: ["x"] });
  // Доска видела всё — список как есть.
  assert.deepEqual(keepUnseenNumbers({ mainIds: ["b"], extraIds: ["y"] }, set(["a", "b"], ["y"]), ["a", "b", "y"]), { mainIds: ["b"], extraIds: ["y"] });
});
