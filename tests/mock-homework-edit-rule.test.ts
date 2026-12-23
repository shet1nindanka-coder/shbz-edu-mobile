// What a request of «Изменить с ИИ» means to the mock (docs/spec/98-sync-contract.md R21): codes, «добавь две» and — since
// the model reads the statements — the words of a statement. One interpreter for a homework, a draft and a lesson.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isCountedAsSolved } from "../src/domain/homework-solved";
import { interpretSetEdit } from "../src/mock/rules/homework-edit";
import { createTestMock } from "../src/mock/testing";

const num = (label: string) => `num_${label}`;
const mock = createTestMock();

/** The labels a request removes and adds; Даша's marks are the fixtures'. */
function ask(instruction: string, current: string[], mainTopicId: string | null = "top_linear", studentId = "usr_dasha") {
  const plan = interpretSetEdit(mock.ctx.q, { instruction, current: current.map(num), studentId, mainTopicId });
  const labels = (ids: string[]) => ids.map((id) => mock.store.numbers.get(id)!.number);
  return { remove: labels(plan.remove), add: labels(plan.add) };
}

describe("interpretSetEdit: codes", () => {
  it("removes and adds the numbers the teacher names, in both languages", () => {
    assert.deepEqual(ask("убери 121, добавь 127 и 130", ["112", "121"]), { remove: ["121"], add: ["127", "130"] });
    assert.deepEqual(ask("Remove 112 and 113. Add 118", ["112", "113"]), { remove: ["112", "113"], add: ["118"] });
  });

  it("a code that no number has is not understood", () => {
    assert.deepEqual(ask("убери 999999", ["112"]), { remove: [], add: [] });
    assert.deepEqual(ask("сделай поинтереснее", ["112"]), { remove: [], add: [] });
  });
});

describe("interpretSetEdit: «добавь две»", () => {
  it("takes the first numbers of the main topic that are neither in the set nor counted", () => {
    const statuses = mock.ctx.q.statusMap("usr_ilya");
    const { add } = ask("добавь две задачи", ["112"], "top_linear", "usr_ilya");
    assert.equal(add.length, 2);
    for (const label of add) {
      assert.notEqual(label, "112");
      assert.equal(isCountedAsSolved(statuses.get(num(label))), false, label);
    }
  });

  it("a topic named in the request wins over the main one; without a topic nothing is added", () => {
    const { add } = ask("добавь 2 номера из темы «Системы уравнений»", ["112"]);
    assert.deepEqual([add.length, add.every((label) => label.startsWith("4"))], [2, true]);
    assert.deepEqual(ask("добавь две", [], null), { remove: [], add: [] });
    // In the teacher's own words, as the example of the field says it.
    const logarithms = ask("убери 121, добавь два номера по логарифмам", ["112", "121"]);
    assert.deepEqual([logarithms.remove, logarithms.add.length], [["121"], 2]);
    assert.ok(logarithms.add.every((label) => label.startsWith("0102")));
  });
});

describe("interpretSetEdit: words of a statement (site theme 7)", () => {
  it("removes the numbers of the current set whose statement has the words, by their stems", () => {
    // 120 «Ученик задумал число…», 130 «Упростите выражение…», 121 «Найдите корень уравнения».
    assert.deepEqual(ask("убери задачу про задуманное число", ["112", "120", "130"]), { remove: ["120"], add: [] });
    assert.deepEqual(ask("убери «Упростите выражение»", ["112", "120", "130"]), { remove: ["130"], add: [] });
    // Every word has to be there; a number outside the set is not touched.
    assert.deepEqual(ask("убери корень выражения", ["121", "130"]), { remove: [], add: [] });
    assert.deepEqual(ask("убери задачу про задуманное число", ["112", "130"]), { remove: [], add: [] });
  });

  it("the clause ends at the next verb, and a code after «убери» means the code", () => {
    assert.deepEqual(ask("убери упростить и добавь 118", ["112", "130"]), { remove: ["130"], add: ["118"] });
    assert.deepEqual(ask("убери 112, там упростить нечего", ["112", "130"]), { remove: ["112"], add: [] });
  });

  it("words that name no statement remove nothing", () => {
    assert.deepEqual(ask("убери лишние задачи", ["112", "120"]), { remove: [], add: [] });
    assert.deepEqual(ask("убери задачу, которая сложнее", ["112", "120"]), { remove: [], add: [] });
  });
});
